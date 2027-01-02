import jwt from 'jsonwebtoken';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, Modality } from '@google/genai';
import prisma from '../config/prisma.js';
import { getGlobalDailyAiLimit } from '../controllers/aiCredits.controller.js';
import {
  GEMINI_TOOLS,
  buildAdminAiSystemInstruction,
  executeAdminAiTool,
  getColomboDateInfo,
} from '../controllers/aiAdmin.controller.js';

const DEFAULT_LIVE_MODEL = process.env.GEMINI_LIVE_MODEL || 'gemini-live-1';
const DEFAULT_LIVE_VOICE = process.env.GEMINI_LIVE_VOICE || 'Fola';

function sendJson(ws, payload) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // ignore closed socket write
    }
  }
}

function parseCookieToken(cookieHeader = '') {
  if (!cookieHeader || typeof cookieHeader !== 'string') return '';
  const match = cookieHeader.match(/(?:^|;\s*)token=([^;]+)/);
  return match ? decodeURIComponent(match[1].trim()) : '';
}

/**
 * Authenticates a WebSocket upgrade request using the exact same JWT, user active,
 * role (ADMIN | SUPER_ADMIN), and institute active checks as REST /api/ai/admin/*.
 */
async function authenticateLiveUpgrade(req) {
  let token = null;
  const authHeader = req.headers?.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  }
  if (!token) {
    try {
      const url = new URL(req.url || '/', 'http://localhost');
      token = url.searchParams.get('token') || '';
    } catch {
      token = '';
    }
  }
  if (!token && req.headers?.cookie) {
    token = parseCookieToken(req.headers.cookie);
  }

  if (!token) {
    return { ok: false, status: 401, message: 'Authentication required (missing token).' };
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET || 'edunexa_secret');
  } catch {
    return { ok: false, status: 401, message: 'Invalid or expired session token.' };
  }

  const user = await prisma.user.findUnique({
    where: { id: decoded.userId },
    include: {
      institute: true,
      teacher: true,
    },
  });

  if (!user) {
    return { ok: false, status: 401, message: 'User account no longer exists.' };
  }
  if (!user.isActive) {
    return { ok: false, status: 403, message: 'Account is deactivated.' };
  }
  if (user.role !== 'ADMIN' && user.role !== 'SUPER_ADMIN') {
    return { ok: false, status: 403, message: 'Admin role required for Live Voice Mode.' };
  }

  let institute = user.institute;
  if (!institute && user.role !== 'SUPER_ADMIN' && user.teacher?.instituteId) {
    institute = await prisma.institute.findUnique({ where: { id: user.teacher.instituteId } });
  }

  if (user.role !== 'SUPER_ADMIN') {
    if (!institute) {
      return { ok: false, status: 403, message: 'User is not assigned to a valid institute.' };
    }
    if (!institute.isActive) {
      return { ok: false, status: 403, message: 'Institute account is currently inactive.' };
    }
  }

  const instituteId = institute?.id || user.instituteId;
  if (!instituteId) {
    return { ok: false, status: 403, message: 'Institute context is required.' };
  }

  return {
    ok: true,
    user: {
      id: user.id,
      role: user.role,
      instituteId,
      instituteName: institute?.name || 'EduNexa Institute',
    },
  };
}

/**
 * Attaches the tenant-isolated Gemini Live API WebSocket proxy to an HTTP server at `/ws/ai/live`.
 * Supports optional `authVerifier` and `toolExecutor` overrides for isolated unit/dummy-data testing.
 */
export function attachAiLiveVoiceServer(httpServer, options = {}) {
  const {
    path = '/ws/ai/live',
    authVerifier = authenticateLiveUpgrade,
    toolExecutor = executeAdminAiTool,
    skipUsageQuota = false,
  } = options;

  const wss = new WebSocketServer({ noServer: true });

  const handleUpgrade = async (req, socket, head) => {
    let pathname = '';
    try {
      pathname = new URL(req.url || '/', 'http://localhost').pathname;
    } catch {
      return;
    }
    if (pathname !== path && pathname !== `/api${path}`) return;

    try {
      const auth = await authVerifier(req);
      if (!auth?.ok) {
        const status = auth?.status || 401;
        const msg = auth?.message || 'Unauthorized';
        console.warn(`[AI Live WS] Upgrade rejected (${status}) on ${pathname}: ${msg}`);
        socket.write(`HTTP/1.1 ${status} ${status === 403 ? 'Forbidden' : 'Unauthorized'}\r\nContent-Type: text/plain\r\nConnection: close\r\n\r\n${msg}`);
        socket.destroy();
        return;
      }

      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req, auth.user);
      });
    } catch (err) {
      console.error('[AI Live WS] Upgrade error:', err?.message || err);
      socket.write('HTTP/1.1 500 Internal Server Error\r\nConnection: close\r\n\r\nUpgrade failed');
      socket.destroy();
    }
  };

  httpServer.on('upgrade', handleUpgrade);

  wss.on('connection', async (clientWs, _req, authUser) => {
    const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      sendJson(clientWs, {
        type: 'error',
        message: 'Server GEMINI_API_KEY is not configured.',
      });
      clientWs.close(1011, 'Missing API key');
      return;
    }

    const { instituteId, instituteName } = authUser;
    const { dateStr } = getColomboDateInfo();

    // Enforce daily AI usage quota + bonus credits (unless explicitly skipped in local dummy tests)
    if (!skipUsageQuota) {
      try {
        const [limit, existingUsage, inst] = await Promise.all([
          getGlobalDailyAiLimit(),
          prisma.aiUsageLog.findUnique({
            where: { instituteId_date: { instituteId, date: dateStr } },
            select: { count: true },
          }),
          prisma.institute.findUnique({
            where: { id: instituteId },
            select: { aiBonusCredits: true },
          }),
        ]);
        const usedBefore = existingUsage?.count || 0;
        const bonusBefore = Math.max(0, Number(inst?.aiBonusCredits || 0));
        if (usedBefore >= limit && bonusBefore <= 0) {
          sendJson(clientWs, {
            type: 'error',
            code: 'LIMIT_REACHED',
            message: 'Daily free AI limit reached and no bonus AI credits remaining.',
          });
          clientWs.close(4029, 'Limit reached');
          return;
        }

        const shouldDeductBonus = usedBefore >= limit && bonusBefore > 0;
        await prisma.aiUsageLog.upsert({
          where: { instituteId_date: { instituteId, date: dateStr } },
          create: { instituteId, date: dateStr, count: 1 },
          update: { count: { increment: 1 } },
        });
        if (shouldDeductBonus) {
          await prisma.institute.update({
            where: { id: instituteId },
            data: { aiBonusCredits: { decrement: 1 } },
          });
        }
      } catch (quotaErr) {
        console.warn('[AI Live WS] Quota check warning:', quotaErr?.message || quotaErr);
      }
    }

    let geminiSession = null;
    let isClosed = false;
    let setupCompleted = false;
    let setupTimer = null;

    const cleanup = () => {
      if (isClosed) return;
      isClosed = true;
      if (setupTimer) {
        clearTimeout(setupTimer);
        setupTimer = null;
      }
      try {
        geminiSession?.close?.();
      } catch {}
      geminiSession = null;
    };

    try {
      const ai = new GoogleGenAI({ apiKey, apiVersion: 'v1beta' });
      const systemInstruction = buildAdminAiSystemInstruction(instituteName, dateStr, {
        isLiveVoice: true,
      });

      setupTimer = setTimeout(() => {
        if (!setupCompleted && !isClosed) {
          console.error(
            `[AI Live WS] Gemini Live setupComplete timeout (model=${DEFAULT_LIVE_MODEL}, instituteId=${instituteId})`
          );
          sendJson(clientWs, {
            type: 'error',
            message: 'Gemini Live took too long to initialize. Please retry.',
          });
          cleanup();
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.close(1011, 'Gemini setup timeout');
          }
        }
      }, 12000);

      geminiSession = await ai.live.connect({
        model: DEFAULT_LIVE_MODEL,
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: DEFAULT_LIVE_VOICE,
              },
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction: {
            parts: [{ text: systemInstruction }],
          },
          tools: GEMINI_TOOLS,
        },
        callbacks: {
          onopen: () => {
            // Wait for setupComplete before emitting ready
          },
          onmessage: async (msg) => {
            if (isClosed) return;

            if (msg?.setupComplete) {
              setupCompleted = true;
              if (setupTimer) {
                clearTimeout(setupTimer);
                setupTimer = null;
              }
              console.log(
                `[AI Live WS] Session ready (model=${DEFAULT_LIVE_MODEL}, voice=${DEFAULT_LIVE_VOICE}, instituteId=${instituteId})`
              );
              sendJson(clientWs, {
                type: 'ready',
                model: DEFAULT_LIVE_MODEL,
                voice: DEFAULT_LIVE_VOICE,
                instituteName,
              });
              return;
            }

            // 1. Server Content (Audio chunks, Transcriptions, Barge-in Interruption, Turn Complete)
            const sc = msg?.serverContent;
            if (sc) {
              if (sc.interrupted) {
                sendJson(clientWs, { type: 'interrupted' });
              }

              if (sc.inputTranscription?.text) {
                sendJson(clientWs, {
                  type: 'input_transcript',
                  text: sc.inputTranscription.text,
                });
              }

              if (sc.outputTranscription?.text) {
                sendJson(clientWs, {
                  type: 'output_transcript',
                  text: sc.outputTranscription.text,
                });
              }

              const parts = sc.modelTurn?.parts || [];
              for (const part of parts) {
                if (part?.inlineData?.data) {
                  sendJson(clientWs, {
                    type: 'audio',
                    data: part.inlineData.data,
                    mimeType: part.inlineData.mimeType || 'audio/pcm;rate=24000',
                  });
                } else if (part?.text && !sc.outputTranscription?.text) {
                  sendJson(clientWs, {
                    type: 'output_transcript',
                    text: part.text,
                  });
                }
              }

              if (sc.turnComplete) {
                sendJson(clientWs, { type: 'turn_complete' });
              }
            }

            // 2. Tenant-Isolated Tool / Function Calls (NEVER mutates DB or sends SMS without admin approval)
            const fnCalls = msg?.toolCall?.functionCalls;
            if (Array.isArray(fnCalls) && fnCalls.length > 0) {
              const functionResponses = [];
              for (const fc of fnCalls) {
                let result;
                try {
                  result = await toolExecutor(fc.name, fc.args || {}, instituteId);
                } catch (toolErr) {
                  result = { error: toolErr?.message || 'Tool execution failed.' };
                }

                // Forward structured tool output (e.g., smsDraft approval card, pendingFees, todayClasses) to UI
                sendJson(clientWs, {
                  type: 'tool_result',
                  name: fc.name,
                  data: result,
                });

                functionResponses.push({
                  id: fc.id,
                  name: fc.name,
                  response: result,
                });
              }

              try {
                geminiSession?.sendToolResponse({ functionResponses });
              } catch (respErr) {
                console.error('[AI Live WS] sendToolResponse error:', respErr?.message || respErr);
              }
            }
          },
          onerror: (err) => {
            console.error('[AI Live WS] Gemini error:', err?.message || err);
            sendJson(clientWs, {
              type: 'error',
              message: err?.message || 'Gemini Live connection error.',
            });
          },
          onclose: (evt) => {
            if (!isClosed) {
              const reason = evt?.reason || '';
              if (!setupCompleted) {
                console.error(
                  `[AI Live WS] Gemini closed before setupComplete (code=${evt?.code}, reason=${reason})`
                );
                sendJson(clientWs, {
                  type: 'error',
                  message: reason || `Gemini Live closed unexpectedly (code ${evt?.code || 1006}).`,
                });
              } else {
                sendJson(clientWs, {
                  type: 'closed',
                  code: evt?.code || 1000,
                  reason,
                });
              }
              cleanup();
              if (clientWs.readyState === WebSocket.OPEN) {
                clientWs.close(1000, 'Gemini session closed');
              }
            }
          },
        },
      });
    } catch (connectErr) {
      console.error('[AI Live WS] Failed to connect to Gemini Live:', connectErr?.message || connectErr);
      sendJson(clientWs, {
        type: 'error',
        message: connectErr?.message || 'Could not start Gemini Live session.',
      });
      clientWs.close(1011, 'Gemini connect failed');
      return;
    }

    // Handle Browser -> Server -> Gemini messages
    clientWs.on('message', (raw) => {
      if (isClosed || !geminiSession) return;
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'audio' && typeof msg.data === 'string' && msg.data.length > 0) {
          geminiSession.sendRealtimeInput({
            audio: {
              data: msg.data,
              mimeType: msg.mimeType || 'audio/pcm;rate=16000',
            },
          });
        } else if (msg.type === 'audio_stream_end') {
          geminiSession.sendRealtimeInput({ audioStreamEnd: true });
        } else if (msg.type === 'text' && typeof msg.text === 'string' && msg.text.trim()) {
          geminiSession.sendClientContent({
            turns: [{ role: 'user', parts: [{ text: msg.text.trim().slice(0, 1500) }] }],
            turnComplete: true,
          });
        } else if (msg.type === 'end') {
          cleanup();
          clientWs.close(1000, 'Ended by client');
        }
      } catch {
        // ignore malformed client frame
      }
    });

    clientWs.on('close', cleanup);
    clientWs.on('error', cleanup);
  });

  return {
    wss,
    close: () => {
      httpServer.off('upgrade', handleUpgrade);
      for (const client of wss.clients) {
        try {
          client.close(1001, 'Server shutting down');
        } catch {}
      }
      wss.close();
    },
  };
}
