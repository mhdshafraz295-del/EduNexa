import prisma from '../config/prisma.js';

/**
 * Shared Notify.lk SMS Service for EduNexa SaaS & EduNexa Connect.
 * - Reads NOTIFY_USER_ID, NOTIFY_API_KEY, NOTIFY_SENDER_ID from process.env.
 * - Normalizes Sri Lankan mobile numbers to 94XXXXXXXXX format.
 * - Non-throwing: always resolves to a structured result so core flows never fail.
 */

const NOTIFY_ENDPOINT = 'https://app.notify.lk/api/v1/send';

export function toUnicodeBold(text) {
  return String(text || '')
    .split('')
    .map((ch) => {
      const code = ch.charCodeAt(0);
      if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d400 + (code - 65)); // A-Z
      if (code >= 97 && code <= 122) return String.fromCodePoint(0x1d41a + (code - 97)); // a-z
      if (code >= 48 && code <= 57) return String.fromCodePoint(0x1d7ce + (code - 48)); // 0-9
      return ch;
    })
    .join('');
}

export function formatInstituteSms(instituteName, body) {
  const cleanName = String(instituteName || 'EduNexa').trim() || 'EduNexa';
  const boldName = toUnicodeBold(cleanName);
  return `${boldName}\n${String(body || '').trim()}\n\nSent by ${cleanName}`;
}

export function renderSmsVariables(template, vars = {}) {
  let out = String(template || '');
  const map = {
    '{name}': vars.name ?? '',
    '{email}': vars.email ?? '',
    '{password}': vars.password ?? '',
    '{course}': vars.course ?? '',
    '{link}': vars.link ?? '',
    '{date}': vars.date ?? '',
    '{nextDate}': vars.nextDate ?? '',
    '{fee}': vars.fee ?? '',
  };
  for (const [token, val] of Object.entries(map)) {
    out = out.split(token).join(String(val));
  }
  return out.trim();
}

/**
 * Non-blocking helper for SaaS auto/manual SMS:
 * Formats with formatInstituteSms, sends via Notify.lk, and records to sms_log.
 */
export async function sendAndLogInstituteSms({
  instituteId = null,
  instituteName = 'EduNexa',
  phone,
  recipientName = null,
  triggerType = 'MANUAL',
  body,
  alreadyFormatted = false,
}) {
  const formatted = alreadyFormatted ? String(body || '').trim() : formatInstituteSms(instituteName, body);
  const clipped = formatted.slice(0, 500);
  const result = await sendSms({ to: phone, message: clipped });
  const status = result.ok ? 'SENT' : result.skipped ? 'SKIPPED' : 'FAILED';

  try {
    await prisma.smsLog.create({
      data: {
        instituteId: instituteId ?? null,
        recipientPhone: String(result.normalizedPhone || phone || '').slice(0, 20),
        recipientName: recipientName ? String(recipientName).slice(0, 120) : null,
        triggerType: String(triggerType || 'MANUAL').slice(0, 40),
        message: clipped,
        status,
        errorMessage: result.ok ? null : String(result.reason || 'Unknown error').slice(0, 255),
      },
    });
  } catch {
    // never crash core flow on log error
  }

  return { status, result };
}

export function triggerInstituteSmsAsync(params) {
  if (!params?.phone || !params?.body) return;
  Promise.resolve()
    .then(() => sendAndLogInstituteSms(params))
    .catch(() => {});
}

export function normalizeSriLankaPhone(raw) {
  if (!raw) return '';
  let digits = String(raw).replace(/[^\d]/g, '');
  if (!digits) return '';

  // +94 7X XXX XXXX -> 947XXXXXXXX
  if (digits.startsWith('94') && digits.length === 11) {
    return digits;
  }
  // 0094 7X XXX XXXX -> 947XXXXXXXX
  if (digits.startsWith('0094') && digits.length === 13) {
    return digits.slice(2);
  }
  // 07X XXX XXXX -> 947XXXXXXXX
  if (digits.startsWith('0') && digits.length === 10) {
    return `94${digits.slice(1)}`;
  }
  // 7X XXX XXXX (9 digits) -> 947XXXXXXXX
  if (digits.length === 9 && digits.startsWith('7')) {
    return `94${digits}`;
  }

  return '';
}

export async function sendSms({ to, message }) {
  try {
    const normalizedPhone = normalizeSriLankaPhone(to);
    const cleanMessage = String(message || '').trim().slice(0, 480);

    if (!normalizedPhone) {
      return {
        ok: false,
        skipped: true,
        normalizedPhone: String(to || '').trim().slice(0, 20),
        reason: 'Invalid Sri Lankan phone number',
      };
    }

    if (!cleanMessage) {
      return {
        ok: false,
        skipped: true,
        normalizedPhone,
        reason: 'Empty SMS message',
      };
    }

    const userId = String(process.env.NOTIFY_USER_ID || '').trim();
    const apiKey = String(process.env.NOTIFY_API_KEY || '').trim();
    const senderId = String(process.env.NOTIFY_SENDER_ID || '').trim();

    if (!userId || !apiKey || !senderId) {
      return {
        ok: false,
        skipped: true,
        normalizedPhone,
        reason: 'Notify.lk not configured',
      };
    }

    const params = new URLSearchParams({
      user_id: userId,
      api_key: apiKey,
      sender_id: senderId,
      to: normalizedPhone,
      message: cleanMessage,
    });

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    try {
      const response = await fetch(NOTIFY_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
        signal: controller.signal,
      });

      const payload = await response.json().catch(() => ({}));
      const isSuccess =
        response.ok &&
        (payload?.status === 'success' || payload?.status === 'Success' || response.status === 200);

      if (isSuccess && payload?.status !== 'error') {
        return {
          ok: true,
          skipped: false,
          normalizedPhone,
          providerResponse: payload,
        };
      }

      return {
        ok: false,
        skipped: false,
        normalizedPhone,
        reason: String(payload?.message || payload?.data || `HTTP ${response.status}`).slice(0, 240),
      };
    } finally {
      clearTimeout(timeoutId);
    }
  } catch (err) {
    return {
      ok: false,
      skipped: false,
      normalizedPhone: normalizeSriLankaPhone(to) || String(to || '').trim().slice(0, 20),
      reason: String(err?.message || 'SMS request failed').slice(0, 240),
    };
  }
}
