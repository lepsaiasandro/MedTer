import type { CSSProperties } from "react";
import { usePrefs } from "../i18n";
import { CITIES, SPECIALTIES, SPECIALTY_GROUPS } from "../lib/catalog";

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

export function SpecialtySelect({ value, onChange, required, style, placeholder }: SelectProps) {
  const { t, lang } = usePrefs();
  const known = SPECIALTIES.some((item) => item.value === value);

  return (
    <select
      className="control"
      value={value}
      required={required}
      style={style}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">{placeholder ?? t("აირჩიე სპეციალობა", "Choose a specialty")}</option>
      {value && !known ? <option value={value}>{value}</option> : null}
      {SPECIALTY_GROUPS.map((group) => (
        <optgroup key={group.ka} label={lang === "en" ? group.en : group.ka}>
          {group.items.map((item) => (
            <option key={item.value} value={item.value}>
              {lang === "en" ? item.en : item.ka}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

/** Multi-select specialty chips (for trainings that cover several specialties). */
export function SpecialtyMultiSelect({ values, onChange, style }: MultiSelectProps) {
  const { t, lang } = usePrefs();
  const knownValues = new Set(SPECIALTIES.map((item) => item.value));
  const extras = values.filter((v) => !knownValues.has(v));

  const toggle = (name: string) => {
    onChange(values.includes(name) ? values.filter((v) => v !== name) : [...values, name]);
  };

  const labelFor = (value: string) => {
    const item = SPECIALTIES.find((s) => s.value === value);
    if (!item) return value;
    return lang === "en" ? item.en : item.ka;
  };

  return (
    <div className="spec-picks" style={style} role="group" aria-label={t("სპეციალობები", "Specialties")}>
      {[...SPECIALTY_GROUPS.flatMap((g) => g.items.map((i) => i.value)), ...extras].map((value) => (
        <label key={value} className={values.includes(value) ? "on" : ""}>
          <input type="checkbox" checked={values.includes(value)} onChange={() => toggle(value)} />
          {labelFor(value)}
        </label>
      ))}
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
