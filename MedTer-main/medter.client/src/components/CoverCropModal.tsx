import { useEffect, useMemo, useRef, useState } from "react";
import { usePrefs } from "../i18n";
import {
  BANNER_ASPECT,
  BANNER_EXPORT_QUALITY,
  BANNER_FILL,
  BANNER_HEIGHT,
  BANNER_LABEL,
  BANNER_WIDTH,
} from "../lib/bannerStandard";

type Props = {
  src: string;
  onCancel: () => void;
  onConfirm: (croppedDataUrl: string) => void;
};

/**
 * Fit any photo into the standard 16:9 (1920×1080) banner.
 * Zoom 1 = entire image visible (contain + fill empty area).
 * Higher zoom = fill / crop further into the frame.
 */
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
      setZoom(1);
    };
    img.src = src;
  }, [src]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const sync = () => {
      const w = Math.max(240, Math.floor(el.clientWidth));
      setStage({ w, h: Math.round(w / BANNER_ASPECT) });
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /** Scale that shows the whole image inside the frame. */
  const containScale = useMemo(() => {
    if (!natural.w || !natural.h || !stage.w) return 1;
    return Math.min(stage.w / natural.w, stage.h / natural.h);
  }, [natural, stage]);

  /** Scale that fills the frame (may crop). */
  const coverScale = useMemo(() => {
    if (!natural.w || !natural.h || !stage.w) return 1;
    return Math.max(stage.w / natural.w, stage.h / natural.h);
  }, [natural, stage]);

  const drawScale = containScale * zoom;
  const drawnW = natural.w * drawScale;
  const drawnH = natural.h * drawScale;
  const fillsFrame = drawnW >= stage.w - 0.5 && drawnH >= stage.h - 0.5;

  const clampOffset = (x: number, y: number, scale = drawScale) => {
    const w = natural.w * scale;
    const h = natural.h * scale;
    if (w <= stage.w) {
      x = (stage.w - w) / 2;
    } else {
      x = Math.min(0, Math.max(stage.w - w, x));
    }
    if (h <= stage.h) {
      y = (stage.h - h) / 2;
    } else {
      y = Math.min(0, Math.max(stage.h - h, y));
    }
    return { x, y };
  };

  useEffect(() => {
    if (!natural.w) return;
    const scale = containScale * zoom;
    const centered = {
      x: (stage.w - natural.w * scale) / 2,
      y: (stage.h - natural.h * scale) / 2,
    };
    setOffset(clampOffset(centered.x, centered.y, scale));
    // Recenter when the image or stage size changes; zoom has its own clamp effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: don't fight drag while zooming
  }, [natural.w, natural.h, stage.w, stage.h, containScale]);

  useEffect(() => {
    setOffset((prev) => clampOffset(prev.x, prev.y));
  }, [zoom, drawScale, stage.w, stage.h, natural.w, natural.h]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (!fillsFrame) return;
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

  const fillToCover = () => {
    if (!containScale) return;
    setZoom(Math.max(1, coverScale / containScale));
  };

  const fitAll = () => setZoom(1);

  const applyCrop = async () => {
    const img = imgRef.current;
    if (!img || !natural.w) return;
    setBusy(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = BANNER_WIDTH;
      canvas.height = BANNER_HEIGHT;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("canvas");

      // Fill the whole banner, then place the photo (contain or cropped by zoom).
      ctx.fillStyle = BANNER_FILL;
      ctx.fillRect(0, 0, BANNER_WIDTH, BANNER_HEIGHT);

      // Soft fill: blurred cover underlay so letterbox areas aren't empty bars.
      const underScale = Math.max(BANNER_WIDTH / natural.w, BANNER_HEIGHT / natural.h);
      const uw = natural.w * underScale;
      const uh = natural.h * underScale;
      ctx.save();
      ctx.filter = "blur(28px) saturate(1.05) brightness(0.55)";
      ctx.drawImage(
        img,
        (BANNER_WIDTH - uw) / 2,
        (BANNER_HEIGHT - uh) / 2,
        uw,
        uh,
      );
      ctx.restore();
      ctx.fillStyle = "rgba(11, 18, 32, 0.35)";
      ctx.fillRect(0, 0, BANNER_WIDTH, BANNER_HEIGHT);

      const scaleX = BANNER_WIDTH / stage.w;
      const scaleY = BANNER_HEIGHT / stage.h;
      const dx = offset.x * scaleX;
      const dy = offset.y * scaleY;
      const dw = drawnW * scaleX;
      const dh = drawnH * scaleY;
      ctx.drawImage(img, dx, dy, dw, dh);

      const dataUrl = canvas.toDataURL("image/jpeg", BANNER_EXPORT_QUALITY);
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
            <h3>{t("ბანერის მორგება", "Fit banner")}</h3>
            <p>
              {t(
                "სტანდარტი 1920×1080 (16:9). მთელი სურათი ჩანს; ცარიელ ადგილს ფონი ავსებს. გადიდებით შეგიძლია ჩარჩო შეავსო.",
                "Standard 1920×1080 (16:9). The whole photo stays visible; empty space is filled. Zoom to fill the frame.",
              )}
            </p>
          </div>
          <button type="button" className="xbtn" onClick={onCancel} aria-label={t("დახურვა", "Close")}>×</button>
        </div>

        <div className="crop-meta">
          <span className="crop-badge">{BANNER_LABEL}</span>
          <span className="crop-hint">
            {fillsFrame
              ? t("გადააადგილე სასურველი ნაწილი", "Drag to choose the focus")
              : t("მთელი სურათი ჩანს — ჩარჩო შევსებულია ფონით", "Full photo visible — frame filled with backdrop")}
          </span>
        </div>

        <div
          ref={stageRef}
          className={`crop-stage${fillsFrame ? " is-draggable" : ""}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <div className="crop-frame" style={{ height: stage.h }}>
            {natural.w > 0 && (
              <>
                <img
                  src={src}
                  alt=""
                  draggable={false}
                  className="crop-fill-bg"
                  style={{
                    width: Math.max(stage.w, stage.h) * 1.35,
                    height: Math.max(stage.w, stage.h) * 1.35,
                    left: "50%",
                    top: "50%",
                    transform: "translate(-50%, -50%)",
                  }}
                />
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
              </>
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

        <div className="crop-presets">
          <button type="button" className="btn btn-ghost btn-sm" onClick={fitAll} disabled={busy || zoom === 1}>
            {t("ყველაფერი ჩანდეს", "Show all")}
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={fillToCover} disabled={busy || fillsFrame}>
            {t("ჩარჩოს შევსება", "Fill frame")}
          </button>
        </div>

        <div className="crop-actions">
          <button type="button" className="btn btn-text" onClick={onCancel} disabled={busy}>
            {t("გაუქმება", "Cancel")}
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void applyCrop()} disabled={busy || !natural.w}>
            {busy ? "…" : t("ბანერზე დადება", "Apply to banner")}
          </button>
        </div>
      </div>
    </div>
  );
}
