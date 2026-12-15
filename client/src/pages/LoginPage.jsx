import React, { useEffect, useRef, useState } from 'react';
import {
  FileStack,
  Landmark,
  ShoppingBag,
  Lock,
  User,
  ArrowRight,
  ShieldCheck,
  Fingerprint,
  Eye,
  EyeOff,
  CreditCard,
  Wifi,
  RefreshCw,
  CheckCircle2
} from 'lucide-react';
import { apiRequest, setToken } from '../api';
import { APP_VERSION, APP_COPYRIGHT } from '../utils/centralData';
import { detectPasskeyCapabilities, loginWithPasskey, startConditionalPasskeyLogin } from '../utils/passkey';
import { checkCardAgentStatus, loginWithAuthCard, readThaiIdFromAgent } from '../utils/authCards';

const PORTALS = {
  sale: {
    name: 'PPIT Sale',
    summary: 'งานขาย ใบเสนอราคา และการติดตามยอดขาย',
    icon: ShoppingBag,
    background: 'from-[#08251f] via-[#123d33] to-emerald-800',
    badge: 'bg-emerald-100 text-emerald-900'
  },
  doc: {
    name: 'PPIT Doc',
    summary: 'หนังสือรับ–ส่ง แฟ้มสัญญา และงวดงาน',
    icon: FileStack,
    background: 'from-[#0b132b] via-[#172554] to-indigo-800',
    badge: 'bg-indigo-100 text-indigo-900'
  },
  egp: {
    name: 'PPIT e-GP',
    summary: 'ประกาศจัดซื้อจัดจ้างภาครัฐและรายการติดตาม',
    icon: Landmark,
    background: 'from-[#07273e] via-[#0c4762] to-sky-800',
    badge: 'bg-sky-100 text-sky-900'
  },
  system: {
    name: 'PPIT-System',
    summary: 'บัญชีผู้ใช้และสิทธิ์เข้าถึงระบบ',
    icon: ShieldCheck,
    background: 'from-[#0b132b] via-[#111c3a] to-slate-700',
    badge: 'bg-slate-100 text-slate-900'
  }
};

export default function LoginPage({ workspace = 'doc', onLoginSuccess }) {
  const { name, summary, icon: PortalIcon, background, badge } = PORTALS[workspace] || PORTALS.doc;
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const rememberMeRef = useRef(true);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [passkeyStatus, setPasskeyStatus] = useState({ checked: false, supported: false, reason: '', message: '' });
  const [caps, setCaps] = useState({ supported: false, platformAuthenticator: false, conditionalGet: false });
  const [brand, setBrand] = useState({ company_name: '', company_logo: '' });
  const abortConditionalRef = useRef(null);

  const [loginMode, setLoginMode] = useState('password'); // 'password' | 'card'
  const [cardType, setCardType] = useState('nfc'); // 'nfc' | 'thai_id'
  const [cardUid, setCardUid] = useState('');
  const [cardMasked, setCardMasked] = useState('');
  const [cardPin, setCardPin] = useState('');
  const [agentStatus, setAgentStatus] = useState({ checked: false, running: false, readers: [] });
  const [readingCard, setReadingCard] = useState(false);
  const nfcInputRef = useRef(null);
  const cardPinRef = useRef(null);

  useEffect(() => {
    rememberMeRef.current = rememberMe;
  }, [rememberMe]);

  useEffect(() => {
    fetch('/api/public/brand')
      .then((r) => r.json())
      .then((d) => {
        if (d) setBrand((prev) => ({ ...prev, ...d }));
      })
      .catch(() => {});

    let cancelled = false;
    Promise.all([
      fetch('/api/auth/passkeys/status').then((r) => r.json()).catch(() => ({ supported: false })),
      detectPasskeyCapabilities()
    ]).then(([serverStatus, clientCaps]) => {
      if (cancelled) return;
      setCaps(clientCaps);
      setPasskeyStatus({
        checked: true,
        supported: Boolean(serverStatus?.supported),
        reason: serverStatus?.reason || '',
        message: serverStatus?.message || ''
      });

      if (serverStatus?.supported && clientCaps.conditionalGet) {
        abortConditionalRef.current = startConditionalPasskeyLogin({
          getRememberMe: () => rememberMeRef.current,
          onSuccess: (data) => {
            setToken(data.token, { remember: rememberMeRef.current });
            onLoginSuccess(data.user);
          },
          onError: (msg) => setError(msg)
        });
      }
    });

    return () => {
      cancelled = true;
      abortConditionalRef.current?.();
      abortConditionalRef.current = null;
    };
  }, [onLoginSuccess]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: { username, password, remember_me: rememberMe }
      });
      abortConditionalRef.current?.();
      setToken(data.token, { remember: rememberMe });
      onLoginSuccess(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function refreshAgentStatus() {
    const st = await checkCardAgentStatus();
    setAgentStatus({ checked: true, ...st });
  }

  useEffect(() => {
    if (loginMode === 'card' && cardType === 'thai_id') {
      refreshAgentStatus();
    }
    if (loginMode === 'card' && cardType === 'nfc') {
      setTimeout(() => nfcInputRef.current?.focus(), 60);
    }
  }, [loginMode, cardType]);

  async function handleReadThaiIdForLogin() {
    setError('');
    setReadingCard(true);
    try {
      const info = await readThaiIdFromAgent();
      setCardUid(info.cid);
      setCardMasked(`••••${info.last4}`);
      await refreshAgentStatus();
      setTimeout(() => cardPinRef.current?.focus(), 60);
    } catch (err) {
      setError(err.message);
      await refreshAgentStatus();
    } finally {
      setReadingCard(false);
    }
  }

  async function handleCardSubmit(e) {
    e.preventDefault();
    setError('');
    if (!cardUid.trim()) {
      setError(cardType === 'nfc' ? 'กรุณาแตะบัตรพนักงาน NFC กับเครื่องอ่าน' : 'กรุณากดอ่านบัตรประชาชนจากเครื่องอ่านก่อน');
      return;
    }
    if (!/^\d{6}$/.test(cardPin.trim())) {
      setError('กรุณากรอกรหัส PIN 6 หลักคู่กับบัตร');
      return;
    }
    setLoading(true);
    try {
      const data = await loginWithAuthCard({
        cardType,
        cardUid: cardUid.trim(),
        pin: cardPin.trim(),
        rememberMe
      });
      abortConditionalRef.current?.();
      setToken(data.token, { remember: rememberMe });
      onLoginSuccess(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handlePasskeySignIn() {
    setError('');
    abortConditionalRef.current?.();
    abortConditionalRef.current = null;
    setPasskeyBusy(true);
    try {
      const data = await loginWithPasskey({ rememberMe });
      setToken(data.token, { remember: rememberMe });
      onLoginSuccess(data.user);
    } catch (err) {
      if (!err.cancelled) {
        setError(err.message);
      }
      // Re-arm conditional autofill after cancelled explicit prompt
      if (passkeyStatus.supported && caps.conditionalGet) {
        abortConditionalRef.current = startConditionalPasskeyLogin({
          getRememberMe: () => rememberMeRef.current,
          onSuccess: (data) => {
            setToken(data.token, { remember: rememberMeRef.current });
            onLoginSuccess(data.user);
          },
          onError: (msg) => setError(msg)
        });
      }
    } finally {
      setPasskeyBusy(false);
    }
  }

  const canUsePasskey = passkeyStatus.supported && caps.supported;

  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-[1920px] bg-[#f4f6fa] lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <aside className={`flex min-h-36 flex-col justify-center bg-gradient-to-br px-6 py-7 text-white sm:px-10 lg:min-h-dvh lg:px-12 ${background}`}>
        {brand.company_logo && (
          <div className="mb-5 flex size-12 items-center justify-center rounded-xl bg-white p-1.5">
            <img src={brand.company_logo} alt="" className="max-h-full max-w-full object-contain" />
          </div>
        )}
        <div className={`mb-4 grid size-11 place-items-center rounded-xl ${badge}`}>
          <PortalIcon className="size-6" aria-hidden="true" />
        </div>
        <h1 className="text-3xl font-bold tracking-tight lg:text-5xl">{name}</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-100 lg:text-base">{summary}</p>
        {brand.company_name && brand.company_name !== name && brand.company_name !== 'PPIT Doc' && (
          <p className="mt-4 text-xs text-slate-200">{brand.company_name}</p>
        )}
      </aside>

      <div className="flex items-center justify-center p-4 sm:p-6 lg:p-8">
        <div className="w-full max-w-lg animate-page-in">
          <div className="bg-white rounded-3xl shadow-xl shadow-slate-200/70 p-6 sm:p-7 border border-slate-200/80">
            <div className="mb-5">
              <h2 id="login-heading" className="text-2xl font-bold text-slate-900 tracking-tight">
                เข้าสู่ {name}
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                ลงชื่อเข้าใช้ด้วยบัญชีองค์กร Passkey หรือบัตรพนักงาน / บัตรประชาชน
              </p>
              <div className="grid grid-cols-2 gap-1.5 p-1 mt-4 rounded-xl bg-slate-100 border border-slate-200/80 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setLoginMode('password');
                  }}
                  className={`py-2 px-3 rounded-lg transition cursor-pointer flex items-center justify-center gap-1.5 ${
                    loginMode === 'password'
                      ? 'bg-white text-indigo-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  รหัสผ่าน / Passkey
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setLoginMode('card');
                  }}
                  className={`py-2 px-3 rounded-lg transition cursor-pointer flex items-center justify-center gap-1.5 ${
                    loginMode === 'card'
                      ? 'bg-white text-indigo-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
                  บัตร NFC / บัตร ปชช.
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-5 px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium"
              >
                {error}
              </div>
            )}

            {loginMode === 'card' ? (
              <form method="post" action="/api/auth/login-card" aria-labelledby="login-heading" onSubmit={handleCardSubmit} className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setCardType('nfc');
                      setCardUid('');
                      setCardMasked('');
                    }}
                    className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                      cardType === 'nfc'
                        ? 'bg-indigo-50 border-indigo-400 text-indigo-800'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Wifi className="w-3.5 h-3.5" aria-hidden="true" /> บัตรพนักงาน NFC
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setCardType('thai_id');
                      setCardUid('');
                      setCardMasked('');
                    }}
                    className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                      cardType === 'thai_id'
                        ? 'bg-indigo-50 border-indigo-400 text-indigo-800'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <CreditCard className="w-3.5 h-3.5" aria-hidden="true" /> บัตรประชาชน
                  </button>
                </div>

                {cardType === 'nfc' ? (
                  <div>
                    <label htmlFor="login-nfc-uid" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      แตะบัตรพนักงานบนเครื่องอ่าน NFC (USB)
                    </label>
                    <input
                      ref={nfcInputRef}
                      id="login-nfc-uid"
                      type="password"
                      autoComplete="off"
                      value={cardUid}
                      onChange={(e) => setCardUid(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && cardUid.trim().length >= 4) {
                          e.preventDefault();
                          cardPinRef.current?.focus();
                        }
                      }}
                      placeholder="คลิกช่องนี้แล้วแตะบัตร NFC..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-indigo-200 bg-indigo-50/30 focus:bg-white text-sm font-mono tracking-wider focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      รองรับเครื่องอ่าน NFC/RFID USB ทั่วไป (เมื่อแตะบัตรระบบจะสลับไปช่อง PIN ให้อัตโนมัติ)
                    </p>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-700">เครื่องอ่านบัตรประชาชน</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                          agentStatus.running
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {agentStatus.running ? 'Agent พร้อมใช้งาน' : 'ยังไม่พบ Agent'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleReadThaiIdForLogin}
                      disabled={readingCard}
                      className="btn-secondary w-full py-2.5 text-xs border-indigo-200 bg-white text-indigo-800 hover:bg-indigo-50"
                    >
                      {readingCard ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CreditCard className="w-3.5 h-3.5" />
                      )}
                      {readingCard ? 'กำลังอ่านบัตรจากเครื่อง...' : 'อ่านบัตรประชาชนจากเครื่องอ่าน'}
                    </button>
                    {cardMasked && (
                      <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        อ่านบัตรสำเร็จแล้ว (ลงท้าย <span className="font-mono font-bold">{cardMasked}</span>)
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <label htmlFor="login-card-pin" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    รหัส PIN ประจำตัว (6 หลัก)
                  </label>
                  <input
                    ref={cardPinRef}
                    id="login-card-pin"
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={cardPin}
                    onChange={(e) => setCardPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="••••••"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white text-sm tracking-[0.4em] text-center font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                    required
                  />
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none pt-0.5">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>จดจำการเข้าสู่ระบบบนอุปกรณ์นี้ (30 วัน)</span>
                </label>

                <button
                  type="submit"
                  disabled={loading}
                  className="btn-primary w-full py-3 text-sm bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 shadow-md shadow-indigo-600/20"
                >
                  {loading ? 'กำลังตรวจสอบบัตรและ PIN...' : 'เข้าสู่ระบบด้วยบัตร + PIN'}
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </form>
            ) : (
            <form method="post" action="/api/auth/login" aria-labelledby="login-heading" onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="login-username" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  ชื่อผู้ใช้งาน (Username)
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                  <input
                    id="login-username"
                    name="username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    aria-describedby="login-heading"
                    autoComplete="username webauthn"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition"
                    placeholder="กรอกชื่อผู้ใช้"
                    required
                    autoFocus
                  />
                </div>
              </div>

              <div>
                <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  รหัสผ่าน (Password)
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    className="w-full pl-10 pr-11 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition"
                    placeholder="••••••••"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none pt-0.5">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>จดจำการเข้าสู่ระบบบนอุปกรณ์นี้ (30 วัน)</span>
              </label>

              <button
                type="submit"
                disabled={loading || passkeyBusy}
                className="btn-primary w-full py-3 text-sm bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 shadow-md shadow-indigo-600/20"
              >
                {loading ? 'กำลังตรวจสอบสิทธิ์...' : 'เข้าสู่ระบบ'}
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>

              {canUsePasskey && (
                <>
                  <div className="relative py-1.5">
                    <div className="absolute inset-0 flex items-center" aria-hidden="true">
                      <div className="w-full border-t border-slate-200" />
                    </div>
                    <div className="relative flex justify-center text-[11px] uppercase">
                      <span className="bg-white px-2.5 text-slate-400 font-medium">หรือ</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handlePasskeySignIn}
                    disabled={loading || passkeyBusy}
                    className="btn-secondary w-full py-2.5 text-sm border-indigo-200 bg-indigo-50/40 text-indigo-800 hover:bg-indigo-50"
                  >
                    <Fingerprint className="w-4.5 h-4.5 text-indigo-600" aria-hidden="true" />
                    {passkeyBusy ? 'กำลังรอการสแกน...' : 'เข้าสู่ระบบด้วยลายนิ้วมือ / Face ID (Passkey)'}
                  </button>
                </>
              )}
            </form>
            )}

            <div className="mt-6 pt-5 border-t border-slate-100 space-y-2.5">
              {passkeyStatus.checked && !passkeyStatus.supported && (
                <div className="flex items-start gap-2.5 text-xs text-amber-800 bg-amber-50/80 rounded-2xl p-3 border border-amber-200/80">
                  <Fingerprint className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="font-semibold">โหมดสแกนลายนิ้วมือ / Face ID ยังไม่พร้อมใช้งานบน URL นี้</p>
                    <p className="mt-0.5 text-[11px] text-amber-700 leading-relaxed">
                      {passkeyStatus.message || 'ต้องเข้าใช้งานผ่านชื่อโดเมน HTTPS เช่น https://doc.company.com หรือ localhost จึงจะเปิดปุ่มสแกนลายนิ้วมือได้'}
                    </p>
                  </div>
                </div>
              )}

              <div className="flex items-start gap-3 text-xs text-slate-500 bg-slate-50 rounded-2xl p-3.5 border border-slate-100">
                <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-slate-700">ระบบรักษาความปลอดภัยบัญชีผู้ใช้</p>
                  <p className="mt-0.5">
                    สามารถลงทะเบียนลายนิ้วมือ / Face ID และเปลี่ยนรหัสผ่านได้ที่เมนู <strong>บัญชี & ความปลอดภัย</strong> หลังเข้าสู่ระบบ
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 text-center text-[11px] text-slate-400">
              <span>PPIT System {APP_VERSION}</span>
              <span className="mx-1.5">·</span>
              <span>{APP_COPYRIGHT}</span>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
