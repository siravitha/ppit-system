import React, { useMemo } from 'react';
import { Calendar } from 'lucide-react';
import { THAI_FULL_MONTHS } from '../utils/format';

/**
 * Thai Buddhist Era (พ.ศ.) Month/Period picker.
 * Displays Thai month name and พ.ศ. year while storing/emitting ISO 'YYYY-MM'.
 */
export default function ThaiMonthInput({
  value = '',
  onChange,
  className = '',
  disabled = false,
  id,
  name
}) {
  const now = new Date();
  const fallbackYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const raw = String(value || fallbackYm).trim();
  const m = raw.match(/^(\d{4})-(\d{1,2})/);
  const ceYear = m ? (parseInt(m[1], 10) > 2400 ? parseInt(m[1], 10) - 543 : parseInt(m[1], 10)) : now.getFullYear();
  const monthNum = m ? Math.min(12, Math.max(1, parseInt(m[2], 10))) : now.getMonth() + 1;
  const beYear = ceYear + 543;

  const yearOptions = useMemo(() => {
    const minBe = Math.min(2560, beYear - 3);
    const maxBe = Math.max(2585, beYear + 5);
    const arr = [];
    for (let y = minBe; y <= maxBe; y++) arr.push(y);
    return arr;
  }, [beYear]);

  const emit = (nextCeYear, nextMonth) => {
    const nextYm = `${nextCeYear}-${String(nextMonth).padStart(2, '0')}`;
    onChange?.({ target: { value: nextYm, name: name || '' } });
  };

  return (
    <div
      id={id}
      className={`inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-2 py-1 text-xs ${
        disabled ? 'opacity-60' : ''
      } ${className}`}
    >
      <Calendar className="w-3.5 h-3.5 text-indigo-600 shrink-0" aria-hidden="true" />
      <select
        aria-label="เดือน"
        disabled={disabled}
        value={monthNum}
        onChange={(e) => emit(ceYear, parseInt(e.target.value, 10))}
        className="bg-transparent font-semibold text-slate-800 cursor-pointer focus:outline-none"
      >
        {THAI_FULL_MONTHS.map((label, idx) => (
          <option key={label} value={idx + 1}>
            {label}
          </option>
        ))}
      </select>
      <select
        aria-label="ปี พ.ศ."
        disabled={disabled}
        value={beYear}
        onChange={(e) => emit(parseInt(e.target.value, 10) - 543, monthNum)}
        className="bg-transparent font-semibold text-indigo-700 tabular-nums cursor-pointer focus:outline-none"
      >
        {yearOptions.map((y) => (
          <option key={y} value={y}>
            พ.ศ. {y}
          </option>
        ))}
      </select>
    </div>
  );
}
