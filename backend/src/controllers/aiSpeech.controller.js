import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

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
