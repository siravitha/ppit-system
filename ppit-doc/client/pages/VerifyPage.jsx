import React, { useEffect, useState } from 'react';
import { ShieldCheck, CheckCircle2, XCircle, Search, ArrowLeft } from 'lucide-react';
import { formatThaiDate, formatThaiDateTime } from '../../../client/src/utils/format';

export default function VerifyPage({ onBackToApp }) {
  const params = new URLSearchParams(window.location.search);
  const [docNo, setDocNo] = useState(params.get('no') || '');
  const [code, setCode] = useState(params.get('code') || '');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  async function runVerify(noVal = docNo, codeVal = code) {
    if (!noVal.trim() || !codeVal.trim()) return;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/public/verify?no=${encodeURIComponent(noVal.trim())}&code=${encodeURIComponent(codeVal.trim())}`
      );
      const data = await res.json();
      setResult(data);
    } catch {
      setResult({ valid: false, reason: 'ไม่สามารถเชื่อมต่อระบบตรวจสอบได้' });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (params.get('no') && params.get('code')) {
      runVerify(params.get('no'), params.get('code'));
    }
  }, []);

  return (
    <div className="min-h-dvh md:h-dvh md:overflow-hidden w-full max-w-[1920px] mx-auto bg-[#f4f6fa] flex items-center justify-center p-4 sm:p-5">
      <div className="w-full max-w-xl bg-white rounded-3xl shadow-xl border border-slate-200 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-bold text-slate-900 text-lg">ตรวจสอบเอกสารดิจิทัล</h1>
              <p className="text-xs text-slate-500">ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที</p>
            </div>
          </div>
          {onBackToApp && (
            <button onClick={onBackToApp} className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-indigo-600 cursor-pointer">
              <ArrowLeft className="w-3.5 h-3.5" />
              กลับหน้าหลัก
            </button>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runVerify();
          }}
          className="space-y-3"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">เลขที่หนังสือ</label>
            <input
              type="text"
              value={docNo}
              onChange={(e) => setDocNo(e.target.value)}
              placeholder="เช่น PPIT-WR0001"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">รหัสตรวจสอบ 12 หลัก (บนตราประทับดิจิทัล)</label>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="XXXX-XXXX-XXXX"
              className="w-full px-3.5 py-2.5 text-sm font-mono uppercase rounded-xl border border-slate-300"
              required
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
          >
            <Search className="w-4 h-4" />
            {loading ? 'กำลังตรวจสอบ...' : 'ตรวจสอบความถูกต้อง'}
          </button>
        </form>

        {result && (
          <div
            className={`p-4 rounded-2xl border ${
              result.valid ? 'bg-emerald-50 border-emerald-200' : 'bg-rose-50 border-rose-200'
            }`}
          >
            {result.valid ? (
              <div className="space-y-2 text-xs text-emerald-950">
                <div className="flex items-center gap-2 font-bold text-sm text-emerald-800">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  เอกสารฉบับนี้ถูกต้องและไม่ถูกแก้ไขหลังลงนาม
                </div>
                <div><strong>ออกโดย:</strong> {result.organization}</div>
                <div><strong>เลขที่หนังสือ:</strong> {result.doc_number} ({formatThaiDate(result.doc_date)})</div>
                <div><strong>เรื่อง:</strong> {result.subject}</div>
                <div><strong>เรียน:</strong> {result.recipient}</div>
                <div><strong>ผู้มีอำนาจลงนาม:</strong> {result.approver_name} ({result.approver_position})</div>
                <div><strong>ลงนามเมื่อ:</strong> {formatThaiDateTime(result.approved_at)}</div>
                {result.voided && (
                  <div className="p-2 rounded-lg bg-rose-100 text-rose-800 font-semibold mt-1">
                    หมายเหตุ: เอกสารนี้ถูกยกเลิกภายหลังแล้ว ({result.void_reason})
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-start gap-2.5 text-xs text-rose-800">
                <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
                <div>
                  <div className="font-bold text-sm">ไม่ผ่านการตรวจสอบ</div>
                  <p className="mt-0.5">{result.reason || result.error}</p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
