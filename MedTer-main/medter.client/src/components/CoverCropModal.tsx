import { useEffect, useMemo, useRef, useState } from "react";
import { usePrefs } from "../i18n";

const ASPECT = 16 / 9;
const OUT_W = 1200;
const OUT_H = Math.round(OUT_W / ASPECT);

type Props = {
  src: string;
  onCancel: () => void;
  onConfirm: (croppedDataUrl: string) => void;
};

export default function CoverCropModal({ src, onCancel, onConfirm }: Props) {
  const { t } = usePrefs();
  const stageRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  const [natural, setNatural] = useState({ w: 0, h: 0 });
  const [stage, setStage] = useState({ w: 320, h: 180 });
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      setNatural({ w: img.naturalWidth, h: img.naturalHeight });
    };
    img.src = src;
  }, [src]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const sync = () => {
      const w = Math.max(240, Math.floor(el.clientWidth));
      setStage({ w, h: Math.round(w / ASPECT) });
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const coverScale = useMemo(() => {
    if (!natural.w || !natural.h || !stage.w) return 1;
    return Math.max(stage.w / natural.w, stage.h / natural.h);
  }, [natural, stage]);

  const drawScale = coverScale * zoom;
  const drawnW = natural.w * drawScale;
  const drawnH = natural.h * drawScale;

  const clampOffset = (x: number, y: number, scale = drawScale) => {
    const w = natural.w * scale;
    const h = natural.h * scale;
    const minX = stage.w - w;
    const minY = stage.h - h;
    return {
      x: Math.min(0, Math.max(minX, x)),
      y: Math.min(0, Math.max(minY, y)),
    };
  };

  useEffect(() => {
    if (!natural.w) return;
    const scale = coverScale * zoom;
    const centered = {
      x: (stage.w - natural.w * scale) / 2,
      y: (stage.h - natural.h * scale) / 2,
    };
    setOffset(clampOffset(centered.x, centered.y, scale));
  }, [natural.w, natural.h, stage.w, stage.h, coverScale]);

  useEffect(() => {
    setOffset((prev) => clampOffset(prev.x, prev.y));
  }, [zoom, drawScale, stage.w, stage.h, natural.w, natural.h]);

  const onPointerDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    setOffset(clampOffset(
      drag.ox + (e.clientX - drag.x),
      drag.oy + (e.clientY - drag.y),
    ));
  };

  const onPointerUp = () => {
    dragRef.current = null;
  };

  const applyCrop = async () => {
    const img = imgRef.current;
    if (!img || !natural.w) return;
    setBusy(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = OUT_W;
      canvas.height = OUT_H;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("canvas");

      const scale = drawScale;
      const sx = (-offset.x) / scale;
      const sy = (-offset.y) / scale;
      const sw = stage.w / scale;
      const sh = stage.h / scale;

      ctx.fillStyle = "#0b1220";
      ctx.fillRect(0, 0, OUT_W, OUT_H);
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, OUT_W, OUT_H);

      const dataUrl = canvas.toDataURL("image/jpeg", 0.86);
      onConfirm(dataUrl);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="modal crop-modal"
      style={{ zIndex: 260 }}
      onClick={(e) => {
        e.stopPropagation();
        onCancel();
      }}
    >
      <div className="box crop-box" onClick={(e) => e.stopPropagation()}>
        <div className="mhead">
          <div>
            <h3>{t("ჩარჩოში მორგება", "Fit to frame")}</h3>
            <p>{t("გადააადგილე და გაადიდე, რომ სასურველი ნაწილი ჩარჩოში მოხვდეს.", "Drag and zoom so the part you want fits the frame.")}</p>
          </div>
          <button type="button" className="xbtn" onClick={onCancel} aria-label={t("დახურვა", "Close")}>×</button>
        </div>

        <div
          ref={stageRef}
          className="crop-stage"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <div className="crop-frame" style={{ height: stage.h }}>
            {natural.w > 0 && (
              <img
                src={src}
                alt=""
                draggable={false}
                className="crop-image"
                style={{
                  width: drawnW,
                  height: drawnH,
                  transform: `translate(${offset.x}px, ${offset.y}px)`,
                }}
              />
            )}
            <div className="crop-mask" aria-hidden="true" />
          </div>
        </div>

        <div className="crop-zoom">
          <label htmlFor="crop-zoom">{t("გადიდება", "Zoom")}</label>
          <input
            id="crop-zoom"
            type="range"
            min={1}
            max={3}
            step={0.01}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
          />
        </div>

        <div className="crop-actions">
          <button type="button" className="btn btn-text" onClick={onCancel} disabled={busy}>
            {t("გაუქმება", "Cancel")}
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void applyCrop()} disabled={busy || !natural.w}>
            {busy ? "…" : t("ჩარჩოში ჩასმა", "Apply crop")}
          </button>
        </div>
      </div>
    </div>
  );
}
