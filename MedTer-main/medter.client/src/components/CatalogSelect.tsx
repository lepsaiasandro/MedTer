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
