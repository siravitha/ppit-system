import React from 'react';

export default function PrintPaperPreview({ html, paper, landscape }) {
  const width = paper === 'A5' ? (landscape ? 210 : 148) : (landscape ? 297 : 210);
  return (
    <div className="min-h-0 overflow-auto rounded-xl bg-slate-100 p-3">
      <iframe
        className="mx-auto block h-[55vh] max-h-[42rem] rounded-md border border-slate-300 bg-white"
        style={{ width: `${width}mm` }}
        title={`ตัวอย่างหน้าพิมพ์ ${paper}`}
        sandbox=""
        srcDoc={html}
      />
    </div>
  );
}
