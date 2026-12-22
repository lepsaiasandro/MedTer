import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { usePrefs } from "../i18n";
import { CITIES, SPECIALTIES, SPECIALTY_GROUPS, type CatalogItem } from "../lib/catalog";
import { X } from "./icons";

type SelectProps = {
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  style?: CSSProperties;
  placeholder?: string;
};

type MultiSelectProps = {
  values: string[];
  onChange: (values: string[]) => void;
  style?: CSSProperties;
};

type SpecialtyHit = CatalogItem & { groupKa: string; groupEn: string };

const SPECIALTY_HITS: SpecialtyHit[] = SPECIALTY_GROUPS.flatMap((group) =>
  group.items.map((item) => ({ ...item, groupKa: group.ka, groupEn: group.en }))
);

export function splitCategories(value?: string | null) {
  return (value ?? "").split(",").map((s) => s.trim()).filter(Boolean);
}

/** Compact specialty chips — shows a few, then +N so long lists never blow up the layout. */
export function SpecChips({
  specs,
  max = 2,
  className = "",
}: {
  specs: string[];
  max?: number;
  className?: string;
}) {
  if (!specs.length) return null;
  const shown = specs.slice(0, max);
  const rest = specs.length - shown.length;
  return (
    <div className={`spec-chips ${className}`.trim()} title={specs.join(" · ")}>
      {shown.map((s) => (
        <span key={s} className="chip-cat">
          {s}
        </span>
      ))}
      {rest > 0 && <span className="chip-cat chip-cat--more">+{rest}</span>}
    </div>
  );
}

function specialtyLabel(value: string, lang: "ka" | "en") {
  const item = SPECIALTIES.find((s) => s.value === value);
  if (!item) return value;
  return lang === "en" ? item.en : item.ka;
}

function matchScore(item: CatalogItem, query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return -1;
  const fields = [item.value, item.ka, item.en].map((s) => s.toLowerCase());
  let best = -1;
  for (const field of fields) {
    if (field.startsWith(q)) best = Math.max(best, 3);
    else if (field.split(/[\s/\-]+/).some((word) => word.startsWith(q))) best = Math.max(best, 2);
  }
  return best;
}

function findExactSpecialty(query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  return SPECIALTY_HITS.find((item) =>
    [item.value, item.ka, item.en].some((label) => label.toLowerCase() === q)
  ) ?? null;
}

function filterSpecialties(query: string, exclude: string[] = []) {
  const blocked = new Set(exclude);
  return SPECIALTY_HITS
    .map((item, index) => ({ item, index, score: matchScore(item, query) }))
    .filter((row) => row.score >= 0 && !blocked.has(row.item.value))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((row) => row.item);
}

function SpecialtySuggestList({
  id,
  hits,
  active,
  lang,
  emptyLabel,
  onHover,
  onPick,
}: {
  id: string;
  hits: SpecialtyHit[];
  active: number;
  lang: "ka" | "en";
  emptyLabel: string;
  onHover: (index: number) => void;
  onPick: (item: SpecialtyHit) => void;
}) {
  if (hits.length === 0) {
    return (
      <div className="spec-combo-list" id={id} role="listbox">
        <div className="spec-combo-empty">{emptyLabel}</div>
      </div>
    );
  }

  return (
    <div className="spec-combo-list" id={id} role="listbox">
      {hits.map((item, index) => (
        <button
          key={item.value}
          type="button"
          role="option"
          id={`${id}-${index}`}
          aria-selected={index === active}
          className={`spec-combo-item${index === active ? " is-active" : ""}`}
          onMouseEnter={() => onHover(index)}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onPick(item)}
        >
          <strong>{lang === "en" ? item.en : item.ka}</strong>
          <span>{lang === "en" ? item.groupEn : item.groupKa}</span>
        </button>
      ))}
    </div>
  );
}

export function SpecialtySelect({ value, onChange, required, style, placeholder }: SelectProps) {
  const { t, lang } = usePrefs();
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState(() => specialtyLabel(value, lang));
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setQuery(specialtyLabel(value, lang));
  }, [value, lang, focused]);

  const hits = useMemo(() => filterSpecialties(query), [query]);
  const showList = open && query.trim().length > 0;

  const pick = (item: SpecialtyHit) => {
    onChange(item.value);
    setQuery(lang === "en" ? item.en : item.ka);
    setOpen(false);
    setActive(0);
  };

  const commitTyped = () => {
    const typed = query.trim();
    if (!typed) {
      onChange("");
      setQuery("");
      return;
    }
    const exact = findExactSpecialty(typed);
    if (exact) {
      onChange(exact.value);
      setQuery(lang === "en" ? exact.en : exact.ka);
      return;
    }
    onChange(typed);
    setQuery(typed);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!showList) setOpen(true);
      setActive((i) => (hits.length ? (i + 1) % hits.length : 0));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (hits.length ? (i - 1 + hits.length) % hits.length : 0));
      return;
    }
    if (e.key === "Enter" && showList && hits[active]) {
      e.preventDefault();
      pick(hits[active]);
      return;
    }
    if (e.key === "Escape") {
      setOpen(false);
      setQuery(specialtyLabel(value, lang));
    }
  };

  return (
    <div className="spec-combo" ref={rootRef} style={style}>
      <input
        className="control"
        value={query}
        required={required}
        autoComplete="off"
        spellCheck={false}
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && hits[active] ? `${listId}-${active}` : undefined}
        placeholder={placeholder ?? t("დაიწყე წერა, მაგ: კარდიოლოგია", "Start typing, e.g. Cardiology")}
        onFocus={() => {
          setFocused(true);
          if (query.trim()) setOpen(true);
        }}
        onChange={(e) => {
          const next = e.target.value;
          setQuery(next);
          setOpen(next.trim().length > 0);
          setActive(0);
          onChange(next);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => {
          setFocused(false);
          setOpen(false);
          commitTyped();
        }}
      />
      {showList && (
        <SpecialtySuggestList
          id={listId}
          hits={hits}
          active={active}
          lang={lang}
          emptyLabel={t("შესაბამისი სპეციალობა ვერ მოიძებნა — შეგიძლია ხელით დატოვო", "No matching specialty — you can keep what you typed")}
          onHover={setActive}
          onPick={pick}
        />
      )}
    </div>
  );
}

/** Multi-select specialty typeahead (for trainings that cover several specialties). */
export function SpecialtyMultiSelect({ values, onChange, style }: MultiSelectProps) {
  const { t, lang } = usePrefs();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const hits = useMemo(() => filterSpecialties(query, values), [query, values]);
  const showList = open && query.trim().length > 0;

  const add = (name: string) => {
    const next = name.trim();
    if (!next || values.includes(next)) {
      setQuery("");
      setOpen(false);
      return;
    }
    onChange([...values, next]);
    setQuery("");
    setOpen(false);
    setActive(0);
    inputRef.current?.focus();
  };

  const pick = (item: SpecialtyHit) => add(item.value);

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !query && values.length) {
      onChange(values.slice(0, -1));
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!showList) setOpen(true);
      setActive((i) => (hits.length ? (i + 1) % hits.length : 0));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (hits.length ? (i - 1 + hits.length) % hits.length : 0));
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (showList && hits[active]) pick(hits[active]);
      else if (query.trim()) {
        const exact = findExactSpecialty(query);
        add(exact?.value ?? query.trim());
      }
      return;
    }
    if (e.key === "Escape") {
      setOpen(false);
      setQuery("");
    }
  };

  return (
    <div className="spec-combo spec-combo--multi" style={style}>
      {values.length > 0 && (
        <div className="spec-combo-picked">
          {values.map((value) => (
            <span key={value} className="spec-combo-chip">
              {specialtyLabel(value, lang)}
              <button
                type="button"
                aria-label={t("წაშლა", "Remove")}
                onClick={() => onChange(values.filter((v) => v !== value))}
              >
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      )}
      <input
        ref={inputRef}
        className="control"
        value={query}
        autoComplete="off"
        spellCheck={false}
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && hits[active] ? `${listId}-${active}` : undefined}
        aria-label={t("სპეციალობები", "Specialties")}
        placeholder={
          values.length
            ? t("დაამატე კიდევ სპეციალობა", "Add another specialty")
            : t("დაიწყე წერა, მაგ: კარდიოლოგია", "Start typing, e.g. Cardiology")
        }
        onFocus={() => {
          if (query.trim()) setOpen(true);
        }}
        onChange={(e) => {
          const next = e.target.value;
          setQuery(next);
          setOpen(next.trim().length > 0);
          setActive(0);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => {
          window.setTimeout(() => {
            setOpen(false);
            const typed = query.trim();
            if (!typed) return;
            const exact = findExactSpecialty(typed);
            if (exact) add(exact.value);
          }, 120);
        }}
      />
      {showList && (
        <SpecialtySuggestList
          id={listId}
          hits={hits}
          active={active}
          lang={lang}
          emptyLabel={t("შესაბამისი სპეციალობა ვერ მოიძებნა — Enter-ით დაამატე ჩაწერილი", "No matching specialty — press Enter to add what you typed")}
          onHover={setActive}
          onPick={pick}
        />
      )}
    </div>
  );
}

export function CitySelect({ value, onChange, required, style, placeholder }: SelectProps) {
  const { t, lang } = usePrefs();
  const known = CITIES.some((item) => item.value === value);

  return (
    <select
      className="control"
      value={value}
      required={required}
      style={style}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">{placeholder ?? t("აირჩიე ქალაქი", "Choose a city")}</option>
      {value && !known ? <option value={value}>{value}</option> : null}
      {CITIES.map((item) => (
        <option key={item.value} value={item.value}>
          {lang === "en" ? item.en : item.ka}
        </option>
      ))}
    </select>
  );
}
