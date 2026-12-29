"use client";

import { useEffect, useRef, useState } from "react";

export default function DevotionalPdfRegionSelector({ pdfDocument, pageNumber, disabled = false, onSelect }) {
  const canvasRef = useRef(null);
  const renderTaskRef = useRef(null);
  const dragRef = useRef(null);
  const [selection, setSelection] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let renderTask = null;
    async function render() {
      try {
        const previousTask = renderTaskRef.current;
        if (previousTask) {
          previousTask.cancel();
          await previousTask.promise.catch(() => {});
        }
        if (!active) return;
        const page = await pdfDocument.getPage(pageNumber);
        if (!active) return;
        const viewport = page.getViewport({ scale: 1.6 });
        const canvas = canvasRef.current;
        const context = canvas?.getContext("2d", { alpha: false });
        if (!canvas || !context) throw new Error("Could not prepare the PDF page for region selection.");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        renderTask = page.render({ canvasContext: context, viewport });
        renderTaskRef.current = renderTask;
        await renderTask.promise;
      } catch (caught) {
        if (active) {
          console.error(`[Devotional PDF region selection] page ${pageNumber} render failed`, caught, { name: caught?.name, message: caught?.message, stack: caught?.stack });
          setError(caught?.message || String(caught));
        }
      } finally {
        if (renderTask && renderTaskRef.current === renderTask) renderTaskRef.current = null;
      }
    }
    void render();
    return () => { active = false; renderTaskRef.current?.cancel?.(); };
  }, [pageNumber, pdfDocument]);

  function position(event) {
    const bounds = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)),
      y: Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height)),
    };
  }

  function start(event) {
    if (disabled) return;
    const point = position(event);
    dragRef.current = { start: point, current: point };
    setSelection(dragRef.current);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function move(event) {
    if (!dragRef.current) return;
    const next = { ...dragRef.current, current: position(event) };
    dragRef.current = next;
    setSelection(next);
  }

  function finish() {
    const current = dragRef.current;
    dragRef.current = null;
    if (!current) return;
    const region = {
      x: Math.min(current.start.x, current.current.x),
      y: Math.min(current.start.y, current.current.y),
      width: Math.abs(current.current.x - current.start.x),
      height: Math.abs(current.current.y - current.start.y),
    };
    setSelection(null);
    if (region.width >= 0.015 && region.height >= 0.01) onSelect(region);
  }

  const box = selection && {
    left: Math.min(selection.start.x, selection.current.x) * 100,
    top: Math.min(selection.start.y, selection.current.y) * 100,
    width: Math.abs(selection.current.x - selection.start.x) * 100,
    height: Math.abs(selection.current.y - selection.start.y) * 100,
  };

  return <div className="space-y-2">
    <p className="text-xs text-slate-600">Select only the Arabic passage. The cropped selection will be sent to Gemini for transcription.</p>
    <div className={`relative touch-none select-none overflow-hidden rounded border border-indigo-200 ${disabled ? "opacity-60" : "cursor-crosshair"}`}>
      <canvas ref={canvasRef} className="block h-auto w-full" onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish} />
      {box && <div className="pointer-events-none absolute border-2 border-indigo-600 bg-indigo-300/20" style={{ left: `${box.left}%`, top: `${box.top}%`, width: `${box.width}%`, height: `${box.height}%` }} />}
    </div>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
  </div>;
}
