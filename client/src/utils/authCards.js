import { apiRequest } from '../api';

export const CARD_AGENT_URL = 'http://127.0.0.1:47891';

export function validateThaiCidClient(raw = '') {
  const s = String(raw || '').replace(/\D/g, '');
  if (!/^\d{13}$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(s[i]) * (13 - i);
  }
  return (11 - (sum % 11)) % 10 === Number(s[12]);
}

export async function checkCardAgentStatus(timeoutMs = 1500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${CARD_AGENT_URL}/health`, {
      method: 'GET',
      signal: controller.signal
    });
    if (!res.ok) return { running: false, readers: [] };
    const data = await res.json().catch(() => ({}));
    return {
      running: Boolean(data?.ok),
      readers: Array.isArray(data?.readers) ? data.readers : []
    };
  } catch {
    return { running: false, readers: [] };
  } finally {
    clearTimeout(timer);
  }
}

export async function readThaiIdFromAgent(timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${CARD_AGENT_URL}/read-cid`, {
      method: 'GET',
      signal: controller.signal
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok || !data?.cid) {
      throw new Error(data?.error || 'ไม่สามารถอ่านบัตรประชาชนจากเครื่องอ่าน Smart Card ได้');
    }
    return {
      cid: String(data.cid),
      last4: String(data.last4 || String(data.cid).slice(-4)),
      reader: String(data.reader || '')
    };
  } catch (err) {
    if (err?.name === 'AbortError' || err?.name === 'TypeError') {
      throw new Error(
        'ไม่พบโปรแกรม PPIT Card Agent บนเครื่องนี้ (กรุณาเปิด start-card-agent.bat ก่อนเสียบบัตรประชาชน)'
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function loginWithAuthCard({ cardType, cardUid, pin, rememberMe = true }) {
  return apiRequest('/api/auth/login-card', {
    method: 'POST',
    body: {
      card_type: cardType,
      card_uid: cardUid,
      pin,
      remember_me: Boolean(rememberMe)
    }
  });
}

export async function verifyCardStepUp({ cardType, cardUid, pin }) {
  return apiRequest('/api/auth/cards/verify-stepup', {
    method: 'POST',
    body: {
      card_type: cardType,
      card_uid: cardUid,
      pin
    }
  });
}
