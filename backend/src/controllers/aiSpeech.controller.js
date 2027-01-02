import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { GoogleGenAI, Modality } from '@google/genai';

const DEFAULT_LIVE_MODEL = process.env.GEMINI_LIVE_MODEL || 'gemini-live-1';
const DEFAULT_LIVE_VOICE = process.env.GEMINI_LIVE_VOICE || 'Fola';

function wrapPcm24kToWav(pcmBuffer) {
  const sampleRate = 24000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const dataSize = pcmBuffer.length;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20);  // Audio format: PCM
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataSize, 40);
  return Buffer.concat([header, pcmBuffer]);
}

async function synthesizeWithGeminiFola(cleanedText) {
  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) throw new Error('GEMINI_API_KEY is not configured.');

  const ai = new GoogleGenAI({ apiKey, apiVersion: 'v1beta' });
  const pcmChunks = [];

  await new Promise((resolve, reject) => {
    let settled = false;
    let session = null;
    let setupReady = false;
    let promptSent = false;

    const finish = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        session?.close?.();
      } catch {}
      if (err) reject(err);
      else resolve();
    };

    const sendPromptIfReady = () => {
      if (promptSent || !session || !setupReady || settled) return;
      promptSent = true;
      try {
        session.sendClientContent({
          turns: [{ role: 'user', parts: [{ text: cleanedText }] }],
          turnComplete: true,
        });
      } catch (e) {
        finish(e);
      }
    };

    const timer = setTimeout(() => finish(new Error('Fola synthesis timeout')), 18000);

    ai.live
      .connect({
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
          systemInstruction: {
            parts: [
              {
                text: 'You are a warm, natural text-to-speech narrator. Read the user provided text aloud verbatim in the same language (Tamil, Sinhala, or English) with clear, cheerful pronunciation. Do not add any extra commentary or greetings.',
              },
            ],
          },
        },
        callbacks: {
          onopen: () => {},
          onmessage: (msg) => {
            if (msg?.setupComplete) {
              setupReady = true;
              sendPromptIfReady();
              return;
            }
            const parts = msg?.serverContent?.modelTurn?.parts || [];
            for (const part of parts) {
              if (part?.inlineData?.data) {
                pcmChunks.push(Buffer.from(part.inlineData.data, 'base64'));
              }
            }
            if (msg?.serverContent?.turnComplete) {
              finish(null);
            }
          },
          onerror: (err) => finish(new Error(err?.message || 'Gemini Fola TTS error')),
          onclose: () => {
            if (pcmChunks.length > 0) finish(null);
            else finish(new Error('Gemini Fola session closed before audio'));
          },
        },
      })
      .then((s) => {
        session = s;
        sendPromptIfReady();
      })
      .catch(finish);
  });

  if (pcmChunks.length === 0) {
    throw new Error('No PCM audio received from Fola');
  }
  return wrapPcm24kToWav(Buffer.concat(pcmChunks));
}

/**
 * Cleans text for Neural TTS while preserving ALL Tamil Unicode (\u0B80-\u0BFF).
 * - Strips markdown, bullets, URLs, and emojis
 * - Expands LKR / Rs. -> "rupees", % -> "percent", & -> "and"
 * - Spaces out Sri Lankan mobile digits (07XXXXXXXX / +947XXXXXXXX) for clear reading
 */
function cleanTextForNeuralTts(raw) {
  let text = String(raw || '');

  // Strip URLs
  text = text.replace(/https?:\/\/\S+/gi, ' ');

  // Strip markdown formatting while keeping inner text
  text = text
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/[`#*~]/g, ' ')
    .replace(/^\s*[-•]\s+/gm, ' ');

  // Strip emojis / pictographs (never touches Tamil \u0B80-\u0BFF)
  text = text.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, ' ');

  // Expand common symbols & currency
  text = text
    .replace(/\bLKR\b/gi, ' rupees ')
    .replace(/\bRs\.?\s*/gi, ' rupees ')
    .replace(/%/g, ' percent ')
    .replace(/&/g, ' and ');

  // Space out Sri Lankan phone numbers (07XXXXXXXX or +947XXXXXXXX / 947XXXXXXXX) so every digit is read clearly
  text = text.replace(/(?:\+?94|0)(?:[\s-]?7)(?:[\s-]?\d){8}\b/g, (match) => {
    const digits = match.replace(/[^\d]/g, '');
    return ` ${digits.split('').join(' ')} `;
  });

  // Escape XML reserved characters for Edge SSML safety
  text = text
    .replace(/</g, ' ')
    .replace(/>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return text.slice(0, 1500);
}

async function synthesizeWithEdgeVoice(text, voiceName, prosody = {}) {
  const tts = new MsEdgeTTS({
    connectionTimeoutMs: 8000,
    synthesisTimeoutMs: 18000,
  });

  try {
    await tts.setMetadata(voiceName, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(text, prosody);

    const chunks = [];
    await new Promise((resolve, reject) => {
      audioStream.on('data', (chunk) => {
        if (Buffer.isBuffer(chunk)) chunks.push(chunk);
        else chunks.push(Buffer.from(chunk));
      });
      audioStream.on('end', resolve);
      audioStream.on('error', reject);
    });

    const buffer = Buffer.concat(chunks);
    if (!buffer.length) {
      throw new Error(`Empty audio buffer returned by ${voiceName}`);
    }
    return buffer;
  } finally {
    try {
      tts.close();
    } catch {
      // ignore close errors
    }
  }
}

// POST /api/ai/speak-fola (Gemini Live Fola voice with graceful Edge Neural fallback)
export const speakAdminAiTextFola = async (req, res) => {
  try {
    const rawText = String(req.body?.text || '').trim();
    if (!rawText) {
      return res.status(400).json({ success: false, message: 'Text is required.' });
    }
    const cleaned = cleanTextForNeuralTts(rawText);
    if (!cleaned) {
      return res.status(400).json({ success: false, message: 'No speakable text provided.' });
    }

    try {
      const wavBuffer = await synthesizeWithGeminiFola(cleaned);
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Content-Length', wavBuffer.length);
      res.setHeader('Cache-Control', 'no-store');
      return res.send(wavBuffer);
    } catch (folaErr) {
      console.warn('[AI Speak Fola] Falling back to Edge Neural TTS:', folaErr?.message || folaErr);
      return speakAdminAiText(req, res);
    }
  } catch (error) {
    console.error('[AI Speak Fola] Error:', error?.message || error);
    return res.status(500).json({
      success: false,
      message: error?.message || 'Failed to synthesize Fola speech.',
    });
  }
};

// POST /api/ai/speak
export const speakAdminAiText = async (req, res) => {
  try {
    const rawText = String(req.body?.text || '').trim();
    const langHint = String(req.body?.lang || '').trim().toLowerCase();

    if (!rawText) {
      return res.status(400).json({ success: false, message: 'Text is required.' });
    }

    const cleaned = cleanTextForNeuralTts(rawText);
    if (!cleaned) {
      return res.status(400).json({ success: false, message: 'No speakable text provided.' });
    }

    const isTamil = /[\u0B80-\u0BFF]/.test(cleaned) || langHint.startsWith('ta');
    const voiceChain = isTamil
      ? ['ta-LK-SaranyaNeural', 'ta-IN-PallaviNeural']
      : ['en-IN-NeerjaNeural', 'en-GB-SoniaNeural'];

    const prosody = isTamil
      ? { rate: '-6%', pitch: '+6%' }
      : { rate: '-4%', pitch: '+6%' };

    let audioBuffer = null;
    let lastError = null;

    for (const voiceName of voiceChain) {
      try {
        audioBuffer = await synthesizeWithEdgeVoice(cleaned, voiceName, prosody);
        break;
      } catch (err) {
        lastError = err;
        console.warn(`[AI Speak] Voice ${voiceName} failed:`, err?.message || err);
      }
    }

    if (!audioBuffer) {
      return res.status(502).json({
        success: false,
        message: lastError?.message || 'Neural TTS synthesis failed.',
      });
    }

    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Content-Length', audioBuffer.length);
    res.setHeader('Cache-Control', 'no-store');
    return res.send(audioBuffer);
  } catch (error) {
    console.error('[AI Speak] Error:', error?.message || error);
    return res.status(500).json({
      success: false,
      message: error?.message || 'Failed to synthesize speech.',
    });
  }
};
