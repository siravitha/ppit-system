import React, { useState } from 'react';
import {
  FileStack,
  BellRing,
  Rss,
  Building2,
  BarChart3,
  Bot,
  ShieldCheck,
  Upload,
  ScanSearch,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ArrowRight,
  Lock,
  Fingerprint,
  Server
} from 'lucide-react';

const NAV_LINKS = [
  { href: '#features', label: 'ฟีเจอร์' },
  { href: '#how', label: 'วิธีใช้งาน' },
  { href: '#security', label: 'ความปลอดภัย' },
  { href: '#pricing', label: 'แพ็กเกจ' },
  { href: '#faq', label: 'คำถามที่พบบ่อย' }
];

const STATS = [
  { value: '55+', label: 'สัญญาภาครัฐที่ระบบจัดหมวดหมู่ให้แล้ว' },
  { value: '8', label: 'หมวดรายงานผู้บริหาร พร้อมพิมพ์ A4 / ส่งออก Excel' },
  { value: '100%', label: 'ข้อมูลและ AI ทำงานในเครื่ององค์กร ไม่ขึ้นระบบภายนอก' },
  { value: '24/7', label: 'แจ้งเตือนครบกำหนด หลักประกัน และงวดงานอัตโนมัติ' }
];

const FEATURES = [
  {
    icon: Fingerprint,
    tint: 'bg-emerald-50 text-emerald-700 border-emerald-100',
    title: 'อนุมัติ & ลงนามบนมือถือ',
    desc: 'อนุมัติเอกสารผ่านมือถือด้วย PIN + ลายเซ็นดิจิทัล พร้อม SHA-256 Verification Code ตรวจสอบได้'
  },
  {
    icon: BellRing,
    tint: 'bg-amber-50 text-amber-700 border-amber-100',
    title: 'ติดตามหลักประกันอัตโนมัติ',
    desc: 'คุม ค้ำเงินสด / LG / เช็ค แจ้งเตือนก่อนครบกำหนด และร่างหนังสือขอคืนหลักประกันให้อัตโนมัติ'
  },
  {
    icon: Bot,
    tint: 'bg-indigo-50 text-indigo-700 border-indigo-100',
    title: 'Local AI ทบทวนสัญญา',
    desc: 'สแกน OCR แยกหมวดสัญญาแล้วให้ Local AI วิเคราะห์เงื่อนไขสำคัญ ระบุ Retention งวดงาน และสิ่งที่ต้องติดตาม'
  },
  {
    icon: Rss,
    tint: 'bg-sky-50 text-sky-700 border-sky-100',
    title: 'จับโอกาส e-GP รายวัน',
    desc: 'ดึงประกาศจัดซื้อจัดจ้างภาครัฐผ่าน RSS อัตโนมัติ AI คัดกรองโอกาสให้ตรงหมวดงานของคุณ'
  },
  {
    icon: Building2,
    tint: 'bg-violet-50 text-violet-700 border-violet-100',
    title: 'ฐานข้อมูลคู่ค้า & หน่วยงานรัฐ',
    desc: 'บันทึกหน่วยงานรัฐ/เอกชน เลขผู้เสียภาษี ติดต่อ และผูกกับสัญญาอัตโนมัติ ตรวจจับชื่อซ้ำด้วย alias'
  },
  {
    icon: BarChart3,
    tint: 'bg-rose-50 text-rose-700 border-rose-100',
    title: 'รายงานผู้บริหาร & Excel',
    desc: 'สรุปภาพรวมธุรกิจ 8 หมวด พิมพ์มาตรฐานงานสารบรรณไทย A4 / ซองจดหมาย และส่งออก .xlsx ได้ครบ'
  }
];

const STEPS = [
  {
    icon: Upload,
    step: '01',
    title: 'อัปโหลดเอกสาร',
    desc: 'วางสัญญา PDF หลายไฟล์ หรือสแกนเข้า inbox ระบบรับชื่อไฟล์ไทยและตรวจความซ้ำด้วย SHA-256'
  },
  {
    icon: ScanSearch,
    step: '02',
    title: 'AI จัดหมวดและสรุป',
    desc: 'OCR แยกหมวดเอกสาร Local AI (Ollama) อ่านเนื้อหา สรุปเงื่อนไข งวดงาน และสิ่งที่ต้องติดตาม'
  },
  {
    icon: CalendarClock,
    step: '03',
    title: 'ติดตาม แจ้งเตือน ลงนาม',
    desc: 'ระบบเตือนครบกำหนดทุกจุด อนุมัติบนมือถือ แล้วพิมพ์หนังสือราชการมาตรฐานไทยได้ทันที'
  }
];

const SECURITY_POINTS = [
  'Local AI ทำงานบนเครื่ององค์กร (Ollama / Whisper) ข้อมูลสัญญาไม่ออกนอกองค์กร',
  'RBAC แยกสิทธิ์ admin/staff ตรวจสิทธิ์จริงจากฐานข้อมูลทุกลังการขอ',
  'JWT 24 ชั่วโมง + token revocation, rate limit และล็อกเข้าขณะล้มเหลวหลายครั้ง',
  'ลายเซ็นดิจิทัล SHA-256 Verification Code ตรวจสอบย้อนหลังได้ทุกครั้ง',
  'สำรองข้อมูลอัตโนมัติรายวัน (VACUUM INTO) พร้อมไฟล์แนบและจุด Restore'
];

const PLANS = [
  {
    name: 'PPIT Doc — Standard',
    tagline: 'สำหรับทีมเอกสาร 5–20 คน',
    price: 'ติดตั้งตั้งครั้งเดียว',
    unit: 'On-premise ในองค์กร',
    highlight: false,
    features: [
      'ทะเบียนสัญญา + เอกสารเข้า-ออก',
      'เตือนหลักประกัน & งวดงาน',
      'อนุมัติบนมือถือ + ลายเซ็นดิจิทัล',
      'ฐานข้อมูลคู่ค้า & รายงาน 8 หมวด',
      'สำรองข้อมูลอัตโนมัติรายวัน'
    ],
    cta: 'เริ่มใช้งาน Standard'
  },
  {
    name: 'PPIT Doc + AI Suite',
    tagline: 'สำหรับองค์กรที่ต้องการ AI ทำงานคู่',
    price: 'ตามสเปกองค์กร',
    unit: 'Local AI / e-GP / Sale & ERP',
    highlight: true,
    features: [
      'ทุกฟีเจอร์ Standard',
      'Local AI ทบทวนสัญญา / ร่างหนังสือ',
      'ติดตาม e-GP + AI คัดกรองโอกาสประมูล',
      'โมดูล Sale: QT/SO/IV/RC/บัญชี/ภาษี',
      'ติดตั้ง AI Server (Ollama) ในองค์กร'
    ],
    cta: 'ขอ Proposal AI Suite'
  }
];

const FAQS = [
  {
    q: 'ต้องย้ายข้อมูลไป Cloud หรือไม่?',
    a: 'ไม่ครับ ระบบถูกออกแบบให้ติดตั้งในเซิร์ฟเวอร์องค์กร (On-premise) ทำงานผ่าน HTTPS ภายในองค์กรได้ และใช้ Local AI บนเครื่องของคุณเอง ข้อมูลสัญญาจึงไม่ได้ออกนอกองค์กร'
  },
  {
    q: 'รองรับไฟล์สัญญา PDF ภาษาไทยไหม?',
    a: 'รองรับครบทั้งไฟล์ที่มีชั้นข้อความและไฟล์สแกน ระบบใช้ Tesseract OCR ภาษาไทย/อังกฤษ แยกหมวดเอกสาร แล้วใช้ pdf-lib ตัดแบ่งหน้าสัญญาต่อหมวดได้'
  },
  {
    q: 'อนุมัติเอกสารจากนอกออฟฟิศได้ไหม?',
    a: 'ได้ผ่านหน้า Mobile Approval — เปิดจากมือถือ อนุมัติด้วย PIN 6 หลัก + ลายเซ็นดิจิทัล พร้อม SHA-256 Verification Code ที่ตรวจสอบย้อนหลังได้ทุกครั้ง'
  },
  {
    q: 'ถ้ามีชื่อลูกค้าซ้ำในฐานข้อมูลจะเกิดอะไรขึ้น?',
    a: 'ระบบจับคู่ชื่อที่สะกดต่าง ๆ ด้วย partner alias และผูกกับสัญญาอัตโนมัติ ไม่ต้องแก้ FK หรือย้ายข้อมูลเอง'
  }
];

function SectionHeading({ eyebrow, title, desc, id }) {
  return (
    <div id={id} className="max-w-2xl">
      <p className="text-sm font-semibold tracking-wide text-indigo-700">{eyebrow}</p>
      <h2 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">{title}</h2>
      {desc ? <p className="mt-3 text-base leading-7 text-slate-600">{desc}</p> : null}
    </div>
  );
}

function FaqItem({ q, a }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
      <button
        type="button"
        className="flex min-h-11 w-full items-center justify-between gap-4 rounded-2xl px-5 py-4 text-left text-sm font-semibold text-slate-900 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span>{q}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>
      {open ? <div className="px-5 pb-5 text-sm leading-7 text-slate-600">{a}</div> : null}
    </div>
  );
}

export default function LandingPage({ onGoLogin }) {
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <header className="border-b border-slate-200 bg-white/95 backdrop-blur sticky top-0 z-40">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <FileStack className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-bold leading-tight">PPIT Doc</p>
              <p className="text-xs text-slate-500">บริหารสัญญาองค์กร On-premise</p>
            </div>
          </div>
          <nav className="hidden items-center gap-6 text-sm text-slate-600 md:flex">
            {NAV_LINKS.map((link) => (
              <a key={link.href} href={link.href} className="transition hover:text-slate-900">
                {link.label}
              </a>
            ))}
          </nav>
          <button
            type="button"
            onClick={onGoLogin}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
          >
            <Lock className="h-4 w-4" aria-hidden="true" />
            <span>เข้าสู่ระบบ</span>
          </button>
        </div>
      </header>

      <section className="relative overflow-hidden bg-gradient-to-b from-indigo-50 via-white to-white">
        <div className="mx-auto max-w-4xl px-4 py-20 text-center sm:px-6 sm:py-28">
          <span className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-white px-3 py-1 text-xs font-semibold text-indigo-700 shadow-sm">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            On-premise 100% — ข้อมูลสัญญาไม่ออกนอกองค์กร
          </span>
          <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
            ระบบบริหารสัญญาองค์กร
            <span className="mt-2 block text-indigo-700">ติดตั้งในเซิร์ฟเวอร์ของคุณเอง</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg">
            PPIT Doc รวมทะเบียนสัญญา ติดตามหลักประกัน แจ้งเตือนครบกำหนด อนุมัติลงนามบนมือถือ
            และรายงานผู้บริหาร 8 หมวด — พร้อม Local AI (Ollama) วิเคราะห์สัญญาภาษาไทย
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onGoLogin}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span>เข้าสู่ระบบ / เริ่มใช้งาน</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <a href="#pricing" className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50">
              ดูแพ็กเกจ
            </a>
          </div>
        </div>
        <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {STATS.map((stat) => (
              <div key={stat.value} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <p className="text-2xl font-extrabold text-indigo-700 sm:text-3xl">{stat.value}</p>
                <p className="mt-2 text-xs leading-5 text-slate-600 sm:text-sm">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="features" className="scroll-mt-24 bg-white py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading
            id="features"
            eyebrow="ฟีเจอร์หลัก"
            title="ทำทุกอย่างให้ครบในแพลตฟอร์มเดียว"
            desc="จากอัปโหลดสัญญาถึงลงนามเอกสารจบในหน้าเดียว ไม่ต้องสลับหลายระบบ"
          />
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.title} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition hover:border-slate-300 hover:shadow-md">
                  <div className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border ${f.tint}`}>
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 text-base font-bold text-slate-900">{f.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section id="how" className="scroll-mt-24 bg-slate-50 py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading
            id="how"
            eyebrow="3 ขั้นตอน"
            title="เริ่มใช้งานภายใน 10 นาที"
            desc="วางเอกสารเข้า inbox แล้วระบบทำงานต่อเอง — ไม่ต้องเทรนทีม"
          />
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {STEPS.map((s) => {
              const Icon = s.icon;
              return (
                <div key={s.step} className="relative rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                  <span className="absolute -top-3 right-4 rounded-full bg-indigo-600 px-3 py-1 text-xs font-bold text-white">
                    {s.step}
                  </span>
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 text-base font-bold text-slate-900">{s.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{s.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section id="security" className="scroll-mt-24 bg-slate-900 py-20 text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold tracking-wide text-indigo-300">ความปลอดภัย</p>
            <h2 className="mt-2 text-2xl font-bold sm:text-3xl">ออกแบบมาสำหรับองค์กรภาครัฐ / เอกชน</h2>
            <p className="mt-3 text-base leading-7 text-slate-300">
              ข้อมูลสัญญาทุกฉบับไม่ได้ออกนอกองค์กร — ทุกอย่างทำงานในเซิร์ฟเวอร์ของคุณเอง
            </p>
          </div>
          <ul className="mt-10 grid gap-4 sm:grid-cols-2">
            {SECURITY_POINTS.map((point) => (
              <li key={point} className="flex items-start gap-3 rounded-2xl border border-slate-700 bg-slate-800/60 p-5">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" aria-hidden="true" />
                <span className="text-sm leading-6 text-slate-200">{point}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="pricing" className="scroll-mt-24 bg-white py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading
            id="pricing"
            eyebrow="แพ็กเกจ"
            title="เลือกแพ็กเกจที่เหมาะกับองค์กรคุณ"
            desc="ติดตั้งครั้งเดียว ใช้ได้ตลอด — ไม่มีรายเดือน ไม่มีข้อจำกัดจำนวนเอกสาร"
          />
          <div className="mt-10 grid gap-6 lg:grid-cols-2">
            {PLANS.map((plan) => (
              <div
                key={plan.name}
                className={`relative rounded-3xl border p-8 shadow-sm ${
                  plan.highlight
                    ? 'border-indigo-600 bg-gradient-to-b from-indigo-50 to-white ring-1 ring-indigo-500'
                    : 'border-slate-200 bg-white'
                }`}
              >
                {plan.highlight ? (
                  <span className="absolute -top-3 left-8 rounded-full bg-indigo-600 px-3 py-1 text-xs font-bold text-white shadow">
                    แนะนำ
                  </span>
                ) : null}
                <h3 className="text-lg font-bold text-slate-900">{plan.name}</h3>
                <p className="mt-1 text-sm text-slate-600">{plan.tagline}</p>
                <div className="mt-5">
                  <p className="text-2xl font-extrabold text-slate-900">{plan.price}</p>
                  <p className="mt-1 text-xs text-slate-500">{plan.unit}</p>
                </div>
                <ul className="mt-6 space-y-2">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm text-slate-700">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                      {f}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={onGoLogin}
                  className={`mt-8 inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition ${
                    plan.highlight
                      ? 'bg-indigo-600 text-white shadow hover:bg-indigo-700'
                      : 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  {plan.cta}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="faq" className="scroll-mt-24 bg-slate-50 py-20">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <SectionHeading id="faq" eyebrow="คำถามที่พบบ่อย" title="สงสัยอะไร เราตอบให้" />
          <div className="mt-10 space-y-4">
            {FAQS.map((q) => (
              <FaqItem key={q.q} question={q.q} answer={q.a} />
            ))}
          </div>
        </div>
      </section>

      <section className="bg-white py-20">
        <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
          <h2 className="text-3xl font-extrabold text-slate-900 sm:text-4xl">
            พร้อมเริ่มต้นบริหารสัญญาอย่างมืออาชีพ
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-base leading-7 text-slate-600">
            เข้าสู่ระบบเพื่อเริ่มใช้งาน หรือติดต่อทีมเราเพื่อขอคำปรึกษาสำหรับองค์กรของคุณ
          </p>
          <button
            type="button"
            onClick={onGoLogin}
            className="mt-8 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-8 py-4 text-base font-semibold text-white shadow transition hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
          >
            <Lock className="h-5 w-5" aria-hidden="true" />
            <span>เข้าสู่ระบบ</span>
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-slate-50">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-8 text-sm text-slate-500 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2">
            <FileStack className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <span>PPIT Doc — ระบบบริหารสัญญาองค์กร</span>
          </div>
          <p>&copy; {new Date().getFullYear()} PPIT. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}

