import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api";
import { useAuth } from "../auth";
import { usePrefs } from "../i18n";
import { matchesSearch } from "../lib/search";
import { postPath } from "../lib/postLink";
import { Cap, Pin, Search, Stethoscope, Users, X } from "./icons";
import { publicProfilePath } from "../lib/profilePath";

interface AnnouncementHit {
  id: number;
  title: string;
  centerName: string;
  city?: string;
  category?: string;
  format?: string;
  shortDescription?: string;
  description?: string;
  type?: string;
  startDate?: string;
}

interface CenterHit {
  userId: string;
  name: string;
  description?: string;
  city?: string;
  phone?: string;
  categories?: string[];
}

interface ProfileHit {
  userId: string;
  displayName: string;
  role: string;
  city?: string;
  specialty?: string;
  description?: string;
}

type Hit =
  | { kind: "training"; item: AnnouncementHit }
  | { kind: "center"; item: CenterHit }
  | { kind: "profile"; item: ProfileHit };

const MAX_PER_SECTION = 8;

export default function GlobalSearch() {
  const { user } = useAuth();
  const { t, lang } = usePrefs();
  const navigate = useNavigate();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [trainings, setTrainings] = useState<AnnouncementHit[]>([]);
  const [centers, setCenters] = useState<CenterHit[]>([]);
  const [profiles, setProfiles] = useState<ProfileHit[]>([]);
  const [loaded, setLoaded] = useState(false);

  const ensureData = async () => {
    if (loaded) return;
    try {
      const centersReq = api.get<CenterHit[]>("/training-centers");
      const trainingsReq = api.get<AnnouncementHit[]>("/announcements").catch(() => ({ data: [] as AnnouncementHit[] }));
      const profilesReq = api.get<ProfileHit[]>("/profiles").catch(() => ({ data: [] as ProfileHit[] }));
      const [cRes, tRes, pRes] = await Promise.all([centersReq, trainingsReq, profilesReq]);
      setCenters(cRes.data);
      setTrainings(tRes.data);
      setProfiles(pRes.data);
    } catch {
      setCenters([]);
      setTrainings([]);
      setProfiles([]);
    } finally {
      setLoaded(true);
    }
  };

  useEffect(() => {
    setLoaded(false);
    setTrainings([]);
    setProfiles([]);
  }, [user?.userId]);

  useEffect(() => {
    if (!open || loaded) return;
    void ensureData();
  }, [open, loaded, user?.userId]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        inputRef.current?.blur();
      }
    };
    document.addEventListener("mousedown", onDoc);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const hits = useMemo(() => {
    const q = query.trim();
    if (!q) return { trainings: [] as AnnouncementHit[], centers: [] as CenterHit[], doctors: [] as ProfileHit[] };

    const tHits = trainings
      .filter((a) =>
        matchesSearch(q, [
          a.title,
          a.centerName,
          a.category,
          a.city,
          a.shortDescription,
          a.description,
          a.type,
          a.format,
        ])
      )
      .slice(0, MAX_PER_SECTION);

    const cHits = centers
      .filter((c) =>
        matchesSearch(q, [c.name, c.description, c.city, c.phone, (c.categories || []).join(" ")])
      )
      .slice(0, MAX_PER_SECTION);

    const dHits = profiles
      .filter((p) => p.role === "Doctor")
      .filter((p) => matchesSearch(q, [p.displayName, p.specialty, p.city, p.description]))
      .slice(0, MAX_PER_SECTION);

    return { trainings: tHits, centers: cHits, doctors: dHits };
  }, [query, trainings, centers, profiles]);

  const totalHits = hits.trainings.length + hits.centers.length + hits.doctors.length;
  const showPanel = open && query.trim().length > 0;

  const fmtDate = (iso?: string) => {
    if (!iso) return "";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleDateString(lang === "en" ? "en-GB" : "ka-GE", {
      day: "numeric",
      month: "short",
    });
  };

  const go = (hit: Hit) => {
    setOpen(false);
    setQuery("");
    if (hit.kind === "training") {
      navigate(postPath(hit.item.id));
    } else if (hit.kind === "profile") {
      navigate(publicProfilePath(hit.item.userId, hit.item.role));
    } else {
      navigate(`/centers/${hit.item.userId}`);
    }
  };

  const runSearch = () => {
    const q = query.trim();
    if (!q) return;
    setOpen(false);
    navigate(`/announcements?q=${encodeURIComponent(q)}`);
    setQuery("");
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    runSearch();
  };

  return (
    <div className={`global-search${showPanel ? " is-open" : ""}`} ref={rootRef}>
      <form className="global-search-form" onSubmit={submit} role="search">
        <Search size={16} aria-hidden />
        <input
          ref={inputRef}
          type="search"
          value={query}
          placeholder={t("ძებნა ყველგან…", "Search everywhere…")}
          aria-label={t("ცენტრალური ძებნა", "Central search")}
          aria-expanded={showPanel}
          aria-controls="global-search-panel"
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => {
            setOpen(true);
            void ensureData();
          }}
        />
        {query && (
          <button
            type="button"
            className="global-search-clear"
            aria-label={t("გასუფთავება", "Clear")}
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
          >
            <X size={14} />
          </button>
        )}
      </form>

      {showPanel && (
        <div id="global-search-panel" className="global-search-panel" role="listbox">
          {!loaded ? (
            <div className="global-search-empty">{t("იტვირთება…", "Loading…")}</div>
          ) : (
            <>
              {hits.trainings.length > 0 && (
                <div className="global-search-section">
                  <div className="global-search-label">
                    <Cap size={13} /> {t("ტრენინგები", "Trainings")}
                  </div>
                  {hits.trainings.map((a) => (
                    <button
                      key={`t-${a.id}`}
                      type="button"
                      className="global-search-item"
                      role="option"
                      onClick={() => go({ kind: "training", item: a })}
                    >
                      <span className="global-search-item-main">
                        <strong>{a.title}</strong>
                        <span>
                          {a.centerName}
                          {a.city ? ` · ${a.city}` : ""}
                          {a.startDate ? ` · ${fmtDate(a.startDate)}` : ""}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {hits.centers.length > 0 && (
                <div className="global-search-section">
                  <div className="global-search-label">
                    <Users size={13} /> {t("ცენტრები", "Centers")}
                  </div>
                  {hits.centers.map((c) => (
                    <button
                      key={`c-${c.userId}`}
                      type="button"
                      className="global-search-item"
                      role="option"
                      onClick={() => go({ kind: "center", item: c })}
                    >
                      <span className="global-search-item-main">
                        <strong>{c.name}</strong>
                        <span>
                          {c.city ? (
                            <>
                              <Pin size={11} /> {c.city}
                            </>
                          ) : (
                            t("ტრენინგ ცენტრი", "Training center")
                          )}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {hits.doctors.length > 0 && (
                <div className="global-search-section">
                  <div className="global-search-label">
                    <Stethoscope size={13} /> {t("პროფილები", "Profiles")}
                  </div>
                  {hits.doctors.map((p) => (
                    <button
                      key={`p-${p.userId}`}
                      type="button"
                      className="global-search-item"
                      role="option"
                      onClick={() => go({ kind: "profile", item: p })}
                    >
                      <span className="global-search-item-main">
                        <strong>{p.displayName}</strong>
                        <span>
                          {p.specialty || t("ექიმი", "Doctor")}
                          {p.city ? ` · ${p.city}` : ""}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {loaded && totalHits === 0 && (
                <div className="global-search-empty">
                  {t("ვერაფერი მოიძებნა", "Nothing found")}
                </div>
              )}

              <button type="button" className="global-search-all" onClick={runSearch}>
                {t(`ყველა შედეგი „${query.trim()}“`, `All results for “${query.trim()}”`)}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
