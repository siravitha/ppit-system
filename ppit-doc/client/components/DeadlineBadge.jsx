import React from 'react';

/**
 * Displays a countdown badge for contract deadlines.
 * Hidden when contract is already 'เสร็จสิ้น' or 'ยกเลิก', or when date is empty.
 */
export default function DeadlineBadge({ date, status }) {
  if (!date || status === 'เสร็จสิ้น' || status === 'ยกเลิก') return null;

  const target = new Date(`${date}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  if (diff > 30) return null;

  let text = '';
  let badgeClass = '';

  if (diff < 0) {
    text = `เลยกำหนด ${Math.abs(diff)} วัน`;
    badgeClass = 'bg-rose-50 text-rose-700 border-rose-200';
  } else if (diff === 0) {
    text = 'ครบกำหนดวันนี้';
    badgeClass = 'bg-rose-100 text-rose-800 border-rose-300 font-semibold';
  } else if (diff <= 7) {
    text = `เหลือ ${diff} วัน`;
    badgeClass = 'bg-amber-50 text-amber-800 border-amber-300 font-semibold';
  } else {
    text = `เหลือ ${diff} วัน`;
    badgeClass = 'bg-sky-50 text-sky-700 border-sky-200';
  }

  return (
    <span className={`inline-flex items-center px-1.5 py-0.5 text-[10px] rounded-full border ml-1.5 ${badgeClass}`}>
      {text}
    </span>
  );
}
