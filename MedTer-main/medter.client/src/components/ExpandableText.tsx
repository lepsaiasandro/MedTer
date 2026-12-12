import { useEffect, useRef, useState } from "react";
import { usePrefs } from "../i18n";

type Props = {
  text: string;
  className?: string;
  lines?: number;
  stopPropagation?: boolean;
};

export default function ExpandableText({ text, className = "", lines = 4, stopPropagation }: Props) {
  const { t } = usePrefs();
  const ref = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [clamped, setClamped] = useState(false);

  useEffect(() => {
    setExpanded(false);
  }, [text]);

  useEffect(() => {
    const el = ref.current;
    if (!el || expanded) return;

    const check = () => {
      setClamped(el.scrollHeight > el.clientHeight + 1);
    };
    check();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(check) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [text, expanded, lines]);

  return (
    <div className={`expandable-text${expanded ? " is-expanded" : ""}`}>
      <p
        ref={ref}
        className={className}
        style={expanded ? undefined : { WebkitLineClamp: lines }}
      >
        {text}
      </p>
      {(clamped || expanded) && (
        <button
          type="button"
          className="expandable-more"
          onClick={(e) => {
            if (stopPropagation) e.stopPropagation();
            setExpanded((v) => !v);
          }}
        >
          {expanded
            ? t("ნაკლების ნახვა", "See less")
            : t("სრულად ნახვა", "See more")}
        </button>
      )}
    </div>
  );
}
