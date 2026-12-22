import { useEffect, useState, type ReactNode } from "react";
import api from "../api";
import { usePrefs } from "../i18n";
import { translationTarget } from "../lib/postLanguage";
import { postShareUrl } from "../lib/postLink";

export type PostTranslateView = {
  title: string;
  body: string;
  note: ReactNode;
  canTranslate: boolean;
  translateBusy: boolean;
  showTranslated: boolean;
  toggleTranslate: () => void;
};

type Props = {
  title: string;
  body?: string;
  children: (view: PostTranslateView) => ReactNode;
};

const cache = new Map<string, { title: string; body: string }>();

export function usePostTranslation(title: string, body = ""): PostTranslateView {
  const { lang, t } = usePrefs();
  const source = `${title}\n${body}`.trim();
  const canTranslate = source.length > 0;
  const target = translationTarget(source, lang);
  const cacheKey = `${target}::${title}::${body}`;

  const [showTranslated, setShowTranslated] = useState(false);
  const [translated, setTranslated] = useState<{ title: string; body: string } | null>(
    () => cache.get(cacheKey) ?? null
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    setShowTranslated(false);
    setTranslated(cache.get(cacheKey) ?? null);
    setBusy(false);
    setError(false);
  }, [cacheKey]);

  const translate = async () => {
    if (translated) {
      setShowTranslated(true);
      return;
    }
    setBusy(true);
    setError(false);
    try {
      const { data } = await api.post<{ texts: string[] }>("/translate", {
        texts: [title, body],
        target,
      });
      const next = {
        title: data.texts?.[0] || title,
        body: data.texts?.[1] ?? body,
      };
      cache.set(cacheKey, next);
      setTranslated(next);
      setShowTranslated(true);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  const toggleTranslate = () => {
    if (showTranslated) setShowTranslated(false);
    else void translate();
  };

  const note = (showTranslated || error || busy) ? (
    <div className="post-translate">
      {busy && <span className="post-translate-note">{t("ითარგმნება…", "Translating…")}</span>}
      {showTranslated && (
        <span className="post-translate-note">{t("Google Translate", "Translated with Google")}</span>
      )}
      {error && (
        <span className="post-translate-error">{t("თარგმნა ვერ მოხერხდა", "Could not translate")}</span>
      )}
    </div>
  ) : null;

  return {
    title: showTranslated && translated ? translated.title : title,
    body: showTranslated && translated ? translated.body : body,
    note,
    canTranslate,
    translateBusy: busy,
    showTranslated,
    toggleTranslate,
  };
}

export default function PostTranslate({ title, body = "", children }: Props) {
  const view = usePostTranslation(title, body);
  return <>{children(view)}</>;
}

export async function copyPostLink(title: string, id?: number) {
  const url = id != null ? postShareUrl(id) : window.location.href;
  const text = `${title} — ${url}`;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    /* ignore */
  }
}
