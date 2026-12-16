import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePrefs } from "../i18n";
import { Edit, More, Trash, Users } from "./icons";

const MENU_W = 240;
const MENU_H = 180;

type Props = {
  onEdit?: () => void;
  onManage?: () => void;
  onDelete?: () => void;
  deleteBusy?: boolean;
  /** Extra class on the ⋯ trigger button. */
  className?: string;
};

/** Facebook-style post ⋯ menu (Edit / Manage / Delete). */
export default function PostMenu({ onEdit, onManage, onDelete, deleteBusy, className }: Props) {
  const { t } = usePrefs();
  const btnRef = useRef<HTMLButtonElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  if (!onEdit && !onManage && !onDelete) return null;

  const toggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (pos) {
      setPos(null);
      return;
    }
    const r = btnRef.current!.getBoundingClientRect();
    const left = Math.max(8, Math.min(r.right - MENU_W, window.innerWidth - MENU_W - 8));
    const top = window.innerHeight - r.bottom > MENU_H + 12 ? r.bottom + 6 : Math.max(8, r.top - MENU_H - 6);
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
            {onEdit && (
              <button type="button" className="dd-item" role="menuitem" onClick={run(onEdit)}>
                <Edit size={16} /> {t("პოსტის რედაქტირება", "Edit post")}
              </button>
            )}
            {onManage && (
              <button type="button" className="dd-item" role="menuitem" onClick={run(onManage)}>
                <Users size={16} /> {t("მართვა", "Manage")}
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
                <Trash size={16} /> {deleteBusy ? "…" : t("პოსტის წაშლა", "Delete post")}
              </button>
            )}
          </div>
        </>,
        document.body
      )}
    </>
  );
}
