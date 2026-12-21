import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Bot,
  X,
  Send,
  Square,
  Trash2,
  Sparkles,
  Loader2,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Navigation
} from 'lucide-react';
import { apiRequest, getToken } from '../api';

const QUICK_PROMPT_DEFS = [
  { text: 'สรุปสัญญาที่ต้องส่งมอบเร็วๆ นี้', perm: 'page_contracts' },
  { text: 'มีหลักประกันไหนวางค้ำอยู่บ้าง', perm: 'page_contracts' },
  { text: 'เช็กหนังสือออกที่รออนุมัติ', permAny: ['page_approvals', 'page_outgoing'] },
  { text: 'ค้นหาข้อมูลคู่ค้าและหน่วยงาน', perm: 'page_partners' },
  { text: 'เปิดหน้าคู่ค้า & ลูกค้า', perm: 'page_partners' },
  { text: 'เปิดหน้าอนุมัติออนไลน์', perm: 'page_approvals' },
  { text: 'เปิดหน้ารายงาน', perm: 'page_reports' }
];

const SALE_QUICK_PROMPT_DEFS = [
  { text: 'สินค้ามีกี่รายการ แยกตามประเภทและหมวดหมู่', perm: 'page_products' },
  { text: 'สรุปยอดขายและลูกหนี้ค้างชำระ', perm: 'page_sale' },
  { text: 'เช็กสต็อกสินค้าใกล้หมดตามสาขา/คลัง', perm: 'page_sale' },
  { text: 'สรุปยอดจัดซื้อและเจ้าหนี้ค้างจ่าย', perm: 'page_sale' },
  { text: 'มีงวดเช่าหรืองวดงานไหนค้างออกบิลบ้าง', perm: 'page_sale' },
  { text: 'เช็กเอกสารขาย/จัดซื้อที่รออนุมัติ', permAny: ['page_approvals', 'page_sale'] },
  { text: 'สรุปฐานข้อมูลคู่ค้าและลูกค้า PPIT Sale', perm: 'page_partners' },
  { text: 'เปิดหน้ารายงานประจำ', perm: 'page_sale' }
];

const EGP_QUICK_PROMPT_DEFS = [
  { text: 'สรุปประกาศ e-GP ที่ตรง Watchlist ล่าสุด', perm: 'page_egp_feed' },
  { text: 'เปิดหน้ารายงานวิเคราะห์ e-GP', perm: 'page_egp_reports' }
];

function renderInlineMarkdown(text) {
  const parts = String(text || '').split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code key={idx} className="px-1 py-0.5 mx-0.5 rounded bg-slate-100 text-indigo-700 font-mono text-[11px]">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function MarkdownMessage({ content }) {
  const lines = String(content || '').split(/\r?\n/);
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      blocks.push(
        <div key={`h-${i}`} className="font-bold text-slate-900 text-[12.5px] pt-1">
          {renderInlineMarkdown(headingMatch[2])}
        </div>
      );
      i++;
      continue;
    }

    if (/^([-*•])\s+/.test(trimmed)) {
      const items = [];
      const start = i;
      while (i < lines.length && /^([-*•])\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^([-*•])\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={`ul-${start}`} className="list-disc pl-4 space-y-0.5 my-0.5">
          {items.map((item, k) => (
            <li key={k}>{renderInlineMarkdown(item)}</li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      const start = i;
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      blocks.push(
        <ol key={`ol-${start}`} className="list-decimal pl-4 space-y-0.5 my-0.5">
          {items.map((item, k) => (
            <li key={k}>{renderInlineMarkdown(item)}</li>
          ))}
        </ol>
      );
      continue;
    }

    blocks.push(
      <p key={`p-${i}`} className="leading-relaxed">
        {renderInlineMarkdown(raw)}
      </p>
    );
    i++;
  }

  return <div className="space-y-1">{blocks}</div>;
}

export default function AiAssistantWidget({
  onNavigate,
  currentUser,
  workspaceMode = 'docs',
  open: controlledOpen,
  onOpenChange,
  hideFloatingTrigger = false
}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const setOpen = (next) => {
    const val = typeof next === 'function' ? next(open) : next;
    if (controlledOpen === undefined) setInternalOpen(val);
    onOpenChange?.(val);
  };
  const isSaleWorkspace = workspaceMode === 'sale' || workspaceMode === 'central';
  const greetingText = isSaleWorkspace
    ? 'สวัสดีครับ! ผมคือผู้ช่วย AI ประจำระบบ PPIT Sale (MSI DGX • openthai/openthai2.0-qwen3.8-27b) พร้อมโหมดเสียงพูดภาษาไทย ถามข้อมูลสินค้า ยอดขาย สต็อก จัดซื้อ และคู่ค้า หรือกดไมโครโฟนเพื่อพูดสั่งงานได้เลยครับ'
    : workspaceMode === 'egp'
    ? 'สวัสดีครับ! ผมคือผู้ช่วย AI ประจำระบบ PPIT e-GP (MSI DGX) สามารถสอบถามประกาศจัดซื้อจัดจ้างตาม Watchlist ได้เลยครับ'
    : 'สวัสดีครับ! ผมคือผู้ช่วย AI (MSI DGX) สามารถพิมพ์หรือกดปุ่มไมโครโฟนเพื่อพูดสั่งงานภาษาไทยได้เลยครับ';

  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content: greetingText
    }
  ]);

  useEffect(() => {
    setMessages((prev) => (prev.length === 1 && prev[0]?.role === 'assistant' ? [{ role: 'assistant', content: greetingText }] : prev));
  }, [greetingText]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [activeModel, setActiveModel] = useState('');
  const [activeProvider, setActiveProvider] = useState('');
  const [aiStatus, setAiStatus] = useState({
    loading: false,
    online: null,
    enabled: true,
    provider: 'ollama',
    model: '',
    indexedContracts: 0,
    totalContracts: 0
  });
  const [listening, setListening] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(() => isSaleWorkspace);
  const recognitionRef = useRef(null);
  const abortRef = useRef(null);
  const audioRef = useRef(null);
  const endRef = useRef(null);

  const assistantTitle =
    workspaceMode === 'sale' || workspaceMode === 'central'
      ? 'PPIT Sale AI Assistant'
      : workspaceMode === 'egp'
      ? 'PPIT e-GP AI Assistant'
      : 'PPIT Doc AI Assistant';

  const quickPrompts = useMemo(() => {
    const isAdmin = !currentUser || currentUser.role === 'admin';
    const perms = currentUser?.permissions || {};
    const defs =
      workspaceMode === 'sale' || workspaceMode === 'central'
        ? SALE_QUICK_PROMPT_DEFS
        : workspaceMode === 'egp'
        ? EGP_QUICK_PROMPT_DEFS
        : QUICK_PROMPT_DEFS;
    return defs.filter((item) => {
      if (isAdmin) return true;
      if (item.perm) return Boolean(perms[item.perm]);
      if (item.permAny) return item.permAny.some((k) => Boolean(perms[k]));
      return true;
    }).map((item) => item.text);
  }, [currentUser, workspaceMode]);

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setAiStatus((prev) => ({ ...prev, loading: true }));
    apiRequest(`/api/ai/status?workspace=${encodeURIComponent(workspaceMode || 'doc')}`)
      .then((res) => {
        if (!active) return;
        setAiStatus({
          loading: false,
          online: Boolean(res.online),
          enabled: Boolean(res.enabled),
          provider: res.provider || 'ollama',
          model: res.model || '',
          indexedContracts: Number(res.indexedContracts || 0),
          totalContracts: Number(res.totalContracts || 0)
        });
        if (res.model) setActiveModel(res.model);
        if (res.provider) setActiveProvider(res.provider);
      })
      .catch(() => {
        if (!active) return;
        setAiStatus((prev) => ({ ...prev, loading: false, online: false }));
      });
    return () => {
      active = false;
    };
  }, [open, workspaceMode]);

  function stopSpeaking() {
    try {
      if (audioRef.current) {
        audioRef.current.audio.pause();
        if (audioRef.current.url) URL.revokeObjectURL(audioRef.current.url);
        audioRef.current = null;
      }
    } catch {}
    try {
      window.speechSynthesis?.cancel();
    } catch {}
  }

  useEffect(() => {
    return () => {
      try {
        abortRef.current?.abort();
        recognitionRef.current?.stop();
        stopSpeaking();
      } catch {}
    };
  }, []);

  async function speakThai(text) {
    if (!text) return;
    stopSpeaking();
    try {
      const token = getToken();
      const res = await fetch('/api/ai/tts', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ text })
      });
      if (res.ok) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audioRef.current = { audio, url };
        audio.onended = () => {
          if (audioRef.current?.url === url) {
            URL.revokeObjectURL(url);
            audioRef.current = null;
          }
        };
        audio.onerror = () => {
          if (audioRef.current?.url === url) {
            URL.revokeObjectURL(url);
            audioRef.current = null;
          }
        };
        await audio.play();
        return;
      }
    } catch {
      // Fallback to browser SpeechSynthesis below
    }

    if (!window.speechSynthesis) return;
    try {
      const spoken = String(text)
        .replace(/฿\s*([\d,]+(?:\.\d+)?)/g, '$1 บาท ')
        .replace(/[*#`•]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const utter = new SpeechSynthesisUtterance(spoken);
      const voices = window.speechSynthesis.getVoices?.() || [];
      const thaiVoice = voices.find((v) => /th/i.test(v.lang || ''));
      if (thaiVoice) utter.voice = thaiVoice;
      utter.lang = 'th-TH';
      utter.rate = 1.0;
      window.speechSynthesis.speak(utter);
    } catch {}
  }

  function handleStop() {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }

  async function sendMessage(textOverride = null, modeOverride = 'chat') {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;
    const reqMode = modeOverride === 'voice' ? 'voice' : 'chat';

    const nextHistory = [...messages, { role: 'user', content: text }];
    setMessages(nextHistory);
    if (textOverride === null) setInput('');
    setSending(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await apiRequest('/api/ai/chat', {
        method: 'POST',
        signal: controller.signal,
        body: {
          message: text,
          history: nextHistory.slice(1, -1),
          workspace: workspaceMode,
          mode: reqMode
        }
      });
      if (res.model) setActiveModel(res.model);
      if (res.provider) setActiveProvider(res.provider);

      const replyText = res.reply || 'ไม่ได้รับคำตอบจาก AI';
      if (res.action?.type === 'navigate' && res.action.page) {
        onNavigate?.(res.action.page);
      }

      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: replyText, action: res.action || null }
      ]);

      if (autoSpeak) {
        speakThai(replyText);
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        setMessages((prev) => [
          ...prev,
          { role: 'assistant', content: 'ยกเลิกคำขอเรียบร้อยแล้วครับ' }
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          { role: 'assistant', content: `ขออภัย ไม่สามารถเชื่อมต่อ MSI DGX ได้: ${err.message}` }
        ]);
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setSending(false);
    }
  }

  function toggleVoiceInput() {
    if (listening) {
      try { recognitionRef.current?.stop(); } catch {}
      setListening(false);
      return;
    }

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: 'เบราว์เซอร์นี้ไม่รองรับการรับเสียง (แนะนำใช้ Google Chrome หรือ Microsoft Edge)'
        }
      ]);
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'th-TH';
      rec.interimResults = true;
      rec.continuous = false;

      let finalTranscript = '';
      rec.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalTranscript += transcript;
          } else {
            interim += transcript;
          }
        }
        setInput((finalTranscript || interim).trim());
      };

      rec.onerror = (event) => {
        setListening(false);
        const msg =
          event.error === 'not-allowed'
            ? 'เบราว์เซอร์ไม่อนุญาตใช้ไมโครโฟน (หากเข้าใช้งานจากมือถือ ให้เปิดผ่าน HTTPS เช่น https://183.89.207.216:3443 หรือ localhost)'
            : `เกิดข้อผิดพลาดจากไมโครโฟน: ${event.error}`;
        setMessages((prev) => [...prev, { role: 'assistant', content: msg }]);
      };

      rec.onend = () => {
        setListening(false);
        if (finalTranscript.trim()) {
          sendMessage(finalTranscript.trim(), 'voice');
        }
      };

      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch (err) {
      setListening(false);
      setMessages((prev) => [...prev, { role: 'assistant', content: `ไม่สามารถเปิดไมโครโฟนได้: ${err.message}` }]);
    }
  }

  const displayModel = activeModel || aiStatus.model;
  const displayProvider = activeProvider || aiStatus.provider;

  return (
    <>
      {/* Floating Launcher Button (only if not hosted in Top Header) */}
      {!open && !hideFloatingTrigger && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="เปิดผู้ช่วย AI"
          className="fixed bottom-20 md:bottom-5 right-4 md:right-5 z-40 inline-flex items-center gap-2 min-h-11 px-3.5 md:px-4 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-xl transition cursor-pointer active:scale-[0.98] print:hidden"
          title="เปิดผู้ช่วย AI (MSI DGX) — รองรับสั่งงานด้วยเสียง"
        >
          <Bot className="w-5 h-5" aria-hidden="true" />
          <span className="text-xs font-bold hidden sm:inline">ผู้ช่วย AI (เสียง/แชท)</span>
        </button>
      )}

      {/* Chat Drawer */}
      {open && (
        <div className="fixed bottom-20 md:top-16 md:bottom-4 right-3 md:right-4 z-50 w-[94vw] sm:w-[440px] lg:w-[480px] h-[72dvh] md:h-auto max-h-[760px] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-modal-in print:hidden">
          {/* Header */}
          <div className="px-4 py-3 bg-[#0f172a] text-white flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-1.5 rounded-xl bg-indigo-600 shrink-0">
                <Bot className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold truncate flex items-center gap-1.5">
                  <span>{assistantTitle}</span>
                  {aiStatus.online !== null && (
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-semibold ${
                        aiStatus.online ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          aiStatus.online ? 'bg-emerald-400' : 'bg-amber-400'
                        }`}
                      />
                      {aiStatus.online ? 'ออนไลน์' : 'ออฟไลน์'}
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-slate-300 truncate flex items-center gap-1.5 mt-0.5">
                  <Sparkles className="w-2.5 h-2.5 text-amber-300 shrink-0" />
                  <span className="truncate">
                    {displayProvider === 'gemini' ? 'Gemini AI' : 'MSI DGX'}{' '}
                    {displayModel ? `• ${displayModel}` : '• Voice & Chat'}
                  </span>
                  {isSaleWorkspace ? (
                    <span className="px-1.5 py-0.2 rounded bg-white/10 text-[9px] text-emerald-200 shrink-0">
                      Sale Live DB
                    </span>
                  ) : (
                    workspaceMode !== 'egp' &&
                    aiStatus.totalContracts > 0 && (
                      <span className="px-1.5 py-0.2 rounded bg-white/10 text-[9px] text-slate-200 shrink-0">
                        RAG {aiStatus.indexedContracts}/{aiStatus.totalContracts}
                      </span>
                    )
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const next = !autoSpeak;
                  setAutoSpeak(next);
                  if (!next) stopSpeaking();
                }}
                className={`p-1.5 rounded-lg cursor-pointer ${
                  autoSpeak ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:bg-white/10'
                }`}
                title={autoSpeak ? 'ปิดอ่านออกเสียงอัตโนมัติ' : 'เปิดอ่านออกเสียงคำตอบ (TTS)'}
              >
                {autoSpeak ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  handleStop();
                  setMessages([
                    {
                      role: 'assistant',
                      content: 'เริ่มบทสนทนาใหม่แล้วครับ พิมพ์หรือพูดสั่งงานได้เลย'
                    }
                  ]);
                }}
                className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 cursor-pointer"
                title="ล้างแชท"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 cursor-pointer"
                aria-label="ปิดผู้ช่วย AI"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 p-3.5 overflow-y-auto space-y-3 bg-slate-50">
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed shadow-xs space-y-1.5 ${
                    m.role === 'user'
                      ? 'bg-indigo-600 text-white rounded-br-xs whitespace-pre-wrap'
                      : 'bg-white text-slate-800 border border-slate-200 rounded-bl-xs'
                  }`}
                >
                  {m.role === 'user' ? <div>{m.content}</div> : <MarkdownMessage content={m.content} />}
                  {m.action?.label && (
                    <div className="pt-1 flex items-center gap-1 text-[10px] font-semibold text-indigo-700">
                      <Navigation className="w-3 h-3" />
                      เปิดไปยัง: {m.action.label}
                    </div>
                  )}
                  {m.role === 'assistant' && i > 0 && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => speakThai(m.content)}
                        className="text-[10px] text-slate-400 hover:text-indigo-600 inline-flex items-center gap-1 cursor-pointer"
                        title="ฟังเสียงอ่าน"
                      >
                        <Volume2 className="w-3 h-3" /> ฟัง
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {sending && (
              <div className="flex justify-start">
                <div className="px-3.5 py-2 rounded-2xl bg-white border border-slate-200 text-xs text-slate-600 inline-flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                  <span>MSI DGX กำลังประมวลผล...</span>
                  <button
                    type="button"
                    onClick={handleStop}
                    className="ml-1 px-2 py-0.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 text-[10px] font-semibold cursor-pointer"
                  >
                    หยุด
                  </button>
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Quick Prompts */}
          {quickPrompts.length > 0 && (
            <div className="px-3 py-2 bg-white border-t border-slate-100 flex gap-1.5 overflow-x-auto">
              {quickPrompts.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={sending}
                  onClick={() => sendMessage(q)}
                  className="shrink-0 px-2.5 py-1 text-[11px] rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 cursor-pointer disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          {/* Input + Voice Mic */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (sending) {
                handleStop();
              } else {
                sendMessage();
              }
            }}
            className="p-2.5 bg-white border-t border-slate-200 flex items-center gap-1.5"
          >
            <button
              type="button"
              onClick={toggleVoiceInput}
              className={`p-2 rounded-xl border transition cursor-pointer shrink-0 ${
                listening
                  ? 'bg-rose-600 text-white border-rose-700 animate-pulse'
                  : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-indigo-50 hover:text-indigo-700'
              }`}
              title={listening ? 'กำลังฟังเสียง... กดเพื่อหยุด' : 'พูดสั่งงานด้วยเสียง (ภาษาไทย)'}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={listening ? 'กำลังฟังเสียงภาษาไทย...' : 'พิมพ์หรือกดไมค์เพื่อสั่งงาน...'}
              className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            {sending ? (
              <button
                type="button"
                onClick={handleStop}
                title="หยุดการตอบ"
                aria-label="หยุดการตอบ"
                className="p-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white cursor-pointer shrink-0"
              >
                <Square className="w-4 h-4 fill-current" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                title="ส่งข้อความ"
                aria-label="ส่งข้อความ"
                className="p-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50 cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            )}
          </form>
        </div>
      )}
    </>
  );
}
