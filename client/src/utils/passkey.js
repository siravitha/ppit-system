import 'webauthn-polyfills';
import { apiRequest } from '../api';

export function isValidBase64Url(value) {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length % 4 !== 1 &&
    /^[A-Za-z0-9_-]+$/.test(value)
  );
}

export async function detectPasskeyCapabilities() {
  if (typeof window === 'undefined' || !window.PublicKeyCredential || !window.isSecureContext) {
    return { supported: false, platformAuthenticator: false, conditionalGet: false };
  }
  try {
    if (typeof window.PublicKeyCredential.getClientCapabilities === 'function') {
      const caps = await window.PublicKeyCredential.getClientCapabilities();
      return {
        supported: Boolean(caps.passkeyPlatformAuthenticator || caps.conditionalGet),
        platformAuthenticator: Boolean(caps.passkeyPlatformAuthenticator),
        conditionalGet: Boolean(caps.conditionalGet)
      };
    }
    const platform =
      typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function'
        ? await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
        : false;
    const conditional =
      typeof window.PublicKeyCredential.isConditionalMediationAvailable === 'function'
        ? await window.PublicKeyCredential.isConditionalMediationAvailable()
        : false;
    return {
      supported: Boolean(platform || conditional),
      platformAuthenticator: Boolean(platform),
      conditionalGet: Boolean(conditional)
    };
  } catch {
    return { supported: false, platformAuthenticator: false, conditionalGet: false };
  }
}

export async function signalUnknown(rpId, credentialId) {
  if (!window.PublicKeyCredential || !window.PublicKeyCredential.signalUnknownCredential) return;
  if (!rpId || !isValidBase64Url(credentialId)) return;
  try {
    await window.PublicKeyCredential.signalUnknownCredential({
      rpId,
      credentialId
    });
  } catch (err) {
    console.warn('signalUnknownCredential warning:', err);
  }
}

export async function syncAcceptedCredentials(rpId, userId, credentials = []) {
  if (!window.PublicKeyCredential || !window.PublicKeyCredential.signalAllAcceptedCredentials) return;
  const credentialIds = credentials.map((c) => c.id);
  if (!rpId || !isValidBase64Url(userId) || !credentialIds.every(isValidBase64Url)) {
    return;
  }
  try {
    await window.PublicKeyCredential.signalAllAcceptedCredentials({
      rpId,
      userId,
      allAcceptedCredentialIds: credentialIds
    });
  } catch (err) {
    console.warn('signalAllAcceptedCredentials warning:', err);
  }
}

export async function syncCurrentUserDetails(rpId, userId, name, displayName) {
  if (!window.PublicKeyCredential || !window.PublicKeyCredential.signalCurrentUserDetails) return;
  if (!rpId || !isValidBase64Url(userId)) return;
  try {
    await window.PublicKeyCredential.signalCurrentUserDetails({
      rpId,
      userId,
      name,
      displayName
    });
  } catch (err) {
    console.warn('signalCurrentUserDetails warning:', err);
  }
}

export function startConditionalPasskeyLogin({ getRememberMe, onSuccess, onError }) {
  let active = true;
  let controller = new AbortController();

  async function arm() {
    const caps = await detectPasskeyCapabilities();
    if (!active || !caps.conditionalGet) return;

    let options;
    let challengeToken;
    try {
      const res = await fetch('/api/auth/passkeys/login/options', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      if (!res.ok) return;
      const data = await res.json();
      options = data.options;
      challengeToken = data.challengeToken;
    } catch {
      return;
    }
    if (!active || !options) return;

    const publicKey = window.PublicKeyCredential.parseRequestOptionsFromJSON(options);
    let credential;
    try {
      credential = await navigator.credentials.get({
        publicKey,
        signal: controller.signal,
        mediation: 'conditional'
      });
    } catch (err) {
      if (err?.name === 'NotAllowedError' || err?.name === 'AbortError') return;
      return;
    }
    if (!active || !credential) return;

    const encoded = credential.toJSON();
    try {
      const verifyRes = await fetch('/api/auth/passkeys/login/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          response: encoded,
          challengeToken,
          remember_me: typeof getRememberMe === 'function' ? Boolean(getRememberMe()) : true
        })
      });
      const payload = await verifyRes.json().catch(() => ({}));
      if (!verifyRes.ok) {
        if (verifyRes.status === 404) {
          await signalUnknown(publicKey.rpId, encoded.id);
        }
        onError?.(payload.error || 'การเข้าสู่ระบบด้วย Passkey ไม่สำเร็จ');
        return;
      }
      onSuccess?.(payload);
    } catch {
      onError?.('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์เพื่อตรวจสอบ Passkey ได้');
    }
  }

  arm();

  return () => {
    active = false;
    try {
      controller.abort();
    } catch {}
  };
}

export async function loginWithPasskey({ rememberMe = true } = {}) {
  const optRes = await fetch('/api/auth/passkeys/login/options', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  });
  const optData = await optRes.json().catch(() => ({}));
  if (!optRes.ok) {
    throw new Error(optData.error || 'ไม่สามารถเริ่มต้นการสแกนลายนิ้วมือ/Passkey ได้');
  }

  const publicKey = window.PublicKeyCredential.parseRequestOptionsFromJSON(optData.options);
  let credential;
  try {
    credential = await navigator.credentials.get({ publicKey });
  } catch (err) {
    if (err?.name === 'NotAllowedError' || err?.name === 'AbortError') {
      const cancelled = new Error('ยกเลิกการสแกนลายนิ้วมือ / Passkey');
      cancelled.cancelled = true;
      throw cancelled;
    }
    throw new Error(err?.message || 'เบราว์เซอร์ไม่สามารถเปิดหน้าต่างสแกน Passkey ได้');
  }

  const encoded = credential.toJSON();
  const verifyRes = await fetch('/api/auth/passkeys/login/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      response: encoded,
      challengeToken: optData.challengeToken,
      remember_me: Boolean(rememberMe)
    })
  });
  const verifyData = await verifyRes.json().catch(() => ({}));
  if (!verifyRes.ok) {
    if (verifyRes.status === 404) {
      await signalUnknown(publicKey.rpId, encoded.id);
    }
    throw new Error(verifyData.error || 'การยืนยันตัวตนด้วย Passkey ไม่สำเร็จ');
  }
  return verifyData;
}

export async function registerPasskey({ name = '', promotion = false } = {}) {
  const optData = await apiRequest('/api/auth/passkeys/register/options', {
    method: 'POST',
    body: { promotion: Boolean(promotion) }
  });

  const publicKey = window.PublicKeyCredential.parseCreationOptionsFromJSON(optData.options);
  let credential;
  try {
    credential = await navigator.credentials.create({ publicKey });
  } catch (err) {
    if (err?.name === 'InvalidStateError') {
      throw new Error('อุปกรณ์หรือบัญชี Passkey นี้ถูกลงทะเบียนไว้แล้ว');
    }
    if (err?.name === 'SecurityError') {
      throw new Error('โดเมนหรือ HTTPS ไม่ถูกต้องสำหรับ Passkey (ตรวจสอบชื่อโดเมนและ RP ID)');
    }
    if (err?.name === 'NotAllowedError' || err?.name === 'AbortError') {
      const cancelled = new Error('ยกเลิกการลงทะเบียนลายนิ้วมือ / Passkey');
      cancelled.cancelled = true;
      throw cancelled;
    }
    throw new Error(err?.message || 'ไม่สามารถสร้าง Passkey บนอุปกรณ์นี้ได้');
  }

  const encoded = credential.toJSON();
  try {
    return await apiRequest('/api/auth/passkeys/register/verify', {
      method: 'POST',
      body: {
        response: encoded,
        challengeToken: optData.challengeToken,
        name
      }
    });
  } catch (err) {
    await signalUnknown(publicKey.rp?.id, encoded.id);
    throw err;
  }
}

export async function verifyPasskeyStepUp() {
  const optData = await apiRequest('/api/auth/passkeys/stepup/options', {
    method: 'POST',
    body: {}
  });
  const publicKey = window.PublicKeyCredential.parseRequestOptionsFromJSON(optData.options);
  let credential;
  try {
    credential = await navigator.credentials.get({ publicKey });
  } catch (err) {
    if (err?.name === 'NotAllowedError' || err?.name === 'AbortError') {
      const cancelled = new Error('ยกเลิกการสแกน Passkey');
      cancelled.cancelled = true;
      throw cancelled;
    }
    throw new Error(err?.message || 'ไม่สามารถเรียกใช้งานการยืนยัน Passkey ได้');
  }
  const encoded = credential.toJSON();
  return apiRequest('/api/auth/passkeys/stepup/verify', {
    method: 'POST',
    body: {
      response: encoded,
      challengeToken: optData.challengeToken
    }
  });
}
