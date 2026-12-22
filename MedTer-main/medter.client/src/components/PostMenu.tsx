import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePrefs } from "../i18n";
import { Edit, Link2, More, Translate, Trash, Users } from "./icons";

const MENU_W = 300;

type Props = {
  onEdit?: () => void;
  onManage?: () => void;
  onDelete?: () => void;
  onTranslate?: () => void;
  onCopyLink?: () => void;
  deleteBusy?: boolean;
  translateBusy?: boolean;
  showOriginal?: boolean;
  /** Extra class on the ⋯ trigger button. */
  className?: string;
};

/** Facebook-style post ⋯ menu (Translate / Copy / Edit / Manage / Delete). */
export default function PostMenu({
  onEdit, onManage, onDelete, onTranslate, onCopyLink,
  deleteBusy, translateBusy, showOriginal, className,
}: Props) {
  const { t } = usePrefs();
  const btnRef = useRef<HTMLButtonElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  const itemCount = [onTranslate, onCopyLink, onEdit, onManage, onDelete].filter(Boolean).length;
  if (itemCount === 0) return null;
  const menuH = 16 + itemCount * 44;

  const toggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (pos) {
      setPos(null);
      return;
    }
    const r = btnRef.current!.getBoundingClientRect();
    const left = Math.max(8, Math.min(r.right - MENU_W, window.innerWidth - MENU_W - 8));
    const top = window.innerHeight - r.bottom > menuH + 12 ? r.bottom + 6 : Math.max(8, r.top - menuH - 6);
    setPos({ top, left });
  };

  const run = (fn?: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    setPos(null);
    fn?.();
  };

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={className || "social-post-more"}
        aria-label={t("მეტი", "More")}
        aria-expanded={!!pos}
        onClick={toggle}
      >
        <More size={18} />
      </button>
      {pos && createPortal(
        <>
          <div className="dropdown-dismiss" style={{ zIndex: 119 }} onClick={() => setPos(null)} />
          <div
            className="dropdown post-menu-dropdown"
            role="menu"
            style={{ position: "fixed", top: pos.top, left: pos.left, width: MENU_W, zIndex: 120 }}
            onClick={(e) => e.stopPropagation()}
          >
            {onTranslate && (
              <button
                type="button"
                className="dd-item"
                role="menuitem"
                disabled={translateBusy}
                onClick={run(onTranslate)}
              >
                <Translate size={16} />
                <span>
                  {translateBusy
                    ? t("ითარგმნება…", "Translating…")
                    : showOriginal
                      ? t("ორიგინალი", "Show original")
                      : t("თარგმნა", "Translate")}
                </span>
              </button>
            )}
            {onCopyLink && (
              <button type="button" className="dd-item" role="menuitem" onClick={run(onCopyLink)}>
                <Link2 size={16} />
                <span>{t("ბმულის კოპირება", "Copy link")}</span>
              </button>
            )}
            {onEdit && (
              <button type="button" className="dd-item" role="menuitem" onClick={run(onEdit)}>
                <Edit size={16} />
                <span>{t("რედაქტირება", "Edit")}</span>
              </button>
            )}
            {onManage && (
              <button type="button" className="dd-item" role="menuitem" onClick={run(onManage)}>
                <Users size={16} />
                <span>{t("მართვა", "Manage")}</span>
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                className="dd-item post-menu-danger"
                role="menuitem"
                disabled={deleteBusy}
                onClick={run(onDelete)}
              >
                <Trash size={16} />
                <span>{deleteBusy ? "…" : t("წაშლა", "Delete")}</span>
              </button>
            )}
          </div>
        </>,
        document.body
      )}
    </>
  );
}
