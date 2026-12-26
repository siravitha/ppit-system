import React, { useRef, useState, useEffect } from 'react';
import { Eraser, Upload, PenTool } from 'lucide-react';

export default function SignaturePad({ value, onChange, height = 140 }) {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const [drawing, setDrawing] = useState(false);
  const [canvasWidth, setCanvasWidth] = useState(800);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const syncWidth = () => {
      const w = Math.round(el.clientWidth);
      if (w > 0) setCanvasWidth((prev) => (prev !== w ? w : prev));
    };
    syncWidth();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(syncWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (value) {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(canvas.width / img.width, canvas.height / img.height, 1);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
      };
      img.src = value;
    }
  }, [value, canvasWidth]);

  function getPos(e) {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height
    };
  }

  function startDraw(e) {
    e.preventDefault();
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const { x, y } = getPos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    setDrawing(true);
  }

  function moveDraw(e) {
    if (!drawing) return;
    e.preventDefault();
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const { x, y } = getPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  function endDraw() {
    if (!drawing) return;
    setDrawing(false);
    const canvas = canvasRef.current;
    onChange?.(canvas.toDataURL('image/png'));
  }

  function handleClear() {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    onChange?.('');
  }

  function handleUploadImage(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChange?.(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
          <PenTool className="w-3.5 h-3.5 text-indigo-600" />
          เซ็นลายเซ็นด้วยเมาส์/นิ้ว หรืออัปโหลดรูปลายเซ็น
        </span>
        <div className="flex items-center gap-1.5">
          <label className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer">
            <Upload className="w-3 h-3 text-indigo-600" />
            อัปโหลดรูป
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleUploadImage} className="hidden" />
          </label>
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 text-slate-600 cursor-pointer"
          >
            <Eraser className="w-3 h-3" />
            ล้างลายเซ็น
          </button>
        </div>
      </div>

      <div ref={containerRef} className="rounded-xl border-2 border-dashed border-slate-300 bg-white overflow-hidden relative">
        <canvas
          ref={canvasRef}
          width={canvasWidth}
          height={height}
          onMouseDown={startDraw}
          onMouseMove={moveDraw}
          onMouseUp={endDraw}
          onMouseLeave={endDraw}
          onTouchStart={startDraw}
          onTouchMove={moveDraw}
          onTouchEnd={endDraw}
          className="w-full touch-none cursor-crosshair block"
          style={{ height: `${height}px` }}
        />
        {!value && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-slate-300 select-none">
            พื้นที่สำหรับเซ็นลายเซ็นดิจิทัล
          </div>
        )}
      </div>
    </div>
  );
}
