const GEORGIAN = /[\u10A0-\u10FF]/;
const LATIN = /[A-Za-z]/;

/** True when the post is not already in the reader's UI language. */
export function postNeedsTranslation(text: string, uiLang: "ka" | "en"): boolean {
  const sample = text.trim();
  if (!sample) return false;
  if (uiLang === "ka") return !GEORGIAN.test(sample) && LATIN.test(sample);
  return GEORGIAN.test(sample) || !LATIN.test(sample);
}

/** Translate into the UI language, or into the other language if the post already matches. */
export function translationTarget(text: string, uiLang: "ka" | "en"): "ka" | "en" {
  if (postNeedsTranslation(text, uiLang)) return uiLang;
  return uiLang === "ka" ? "en" : "ka";
}
