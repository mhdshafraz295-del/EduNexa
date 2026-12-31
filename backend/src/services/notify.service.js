/**
 * Shared Notify.lk SMS Service for EduNexa Connect.
 * - Reads NOTIFY_USER_ID, NOTIFY_API_KEY, NOTIFY_SENDER_ID from process.env.
 * - Normalizes Sri Lankan mobile numbers to 94XXXXXXXXX format.
 * - Non-throwing: always resolves to a structured result so core flows never fail.
 */

const NOTIFY_ENDPOINT = 'https://app.notify.lk/api/v1/send';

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
