import { useEffect, useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import api from "../api";
import { useAuth } from "../auth";
import { ArrowLeft, Pin, Calendar, Mail, Check, Bookmark, Cap, ExternalLink, Phone } from "../components/icons";
import { StarsView, StarsInput } from "../components/Stars";
import ShareMenu from "../components/ShareMenu";
import EmptyState from "../components/EmptyState";
import { usePrefs } from "../i18n";
import { pickCardBanner } from "../lib/cardBanners";
import { postPath, postShareUrl } from "../lib/postLink";
import { SpecChips, splitCategories } from "../components/CatalogSelect";

interface TrainingCenter {
  userId: string; name: string; description?: string; city?: string; phone?: string;
  averageRating: number; ratingCount: number; myRating?: number;
  announcementCount?: number; upcomingCount?: number; categories?: string[];
}
interface Announcement {
  id: number; title: string; category?: string; format?: string; description?: string;
  city?: string; meetingAccess?: string; paymentLink?: string; points: number; startDate?: string; imageUrl?: string;
  centerUserId: string; isInterested: boolean; interestedCount: number; isFavorite: boolean;
}

const MONTHS_KA = ["იანვარი", "თებერვალი", "მარტი", "აპრილი", "მაისი", "ივნისი", "ივლისი", "აგვისტო", "სექტემბერი", "ოქტომბერი", "ნოემბერი", "დეკემბერი"];
const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export default function CenterDetail() {
  const { userId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t, lang } = usePrefs();
  const isDoctor = user?.role === "Doctor";
  const isGuest = !user;
  const askLogin = () => window.dispatchEvent(new Event("medter:open-login"));
  const fmtDate = (iso?: string) => { if (!iso) return ""; const d = new Date(iso); return isNaN(d.getTime()) ? "" : `${d.getDate()} ${(lang === "en" ? MONTHS_EN : MONTHS_KA)[d.getMonth()]}, ${d.getFullYear()}`; };
  const [center, setCenter] = useState<TrainingCenter | null>(null);
  const [items, setItems] = useState<Announcement[]>([]);

  const load = async () => {
    const [centers, anns] = await Promise.all([
      api.get<TrainingCenter[]>("/training-centers"),
      api.get<Announcement[]>("/announcements"),
    ]);
    setCenter(centers.data.find((c) => c.userId === userId) ?? null);
    setItems(anns.data.filter((a) => a.centerUserId === userId));
  };
  useEffect(() => { load(); }, [userId]);

  const registerForTraining = async (a: Announcement) => {
    const link = (a.paymentLink || "").trim();
    if (/^https?:\/\//i.test(link)) window.open(link, "_blank", "noopener,noreferrer");
    if (!a.isInterested) {
      await api.post(`/announcements/${a.id}/interest`);
      await load();
    }
  };
  const toggleFav = async (a: Announcement) => {
    if (a.isFavorite) await api.delete(`/announcements/${a.id}/favorite`);
    else await api.post(`/announcements/${a.id}/favorite`);
    load();
  };

  const rate = async (stars: number) => {
    if (!center) return;
    await api.post(`/training-centers/${center.userId}/rating`, { stars });
    load();
  };

  if (!center) {
    return (
      <div className="skeleton-card" style={{ padding: 24, maxWidth: 640 }}>
        <div className="skeleton skeleton-line" style={{ width: "40%", height: 28, marginBottom: 16 }} />
        <div className="skeleton skeleton-line" style={{ width: "70%" }} />
        <div className="skeleton skeleton-line" style={{ width: "55%", marginTop: 8 }} />
      </div>
    );
  }

  return (
    <div>
      <a className="back-link" onClick={() => navigate(-1)}><ArrowLeft size={16} /> {t("უკან", "Back")}</a>

      {/* Center header */}
      <div className="card reveal" style={{ padding: "clamp(16px, 3vw, 24px)", marginBottom: 24 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <span style={{ width: 64, height: 64, borderRadius: 18, flex: "none", background: "var(--brand-soft)", color: "var(--brand)", display: "grid", placeItems: "center", fontSize: 26, fontWeight: 800 }}>
            {center.name.charAt(0)}
          </span>
          <div style={{ flex: "1 1 180px", minWidth: 0 }}>
            <div className="trust-row" style={{ marginBottom: 6 }}>
              <span className="trust-chip trust-chip--ok"><Check size={12} /> {t("ვერიფიცირებული", "Verified")}</span>
              {center.city && <span className="trust-chip"><Pin size={12} /> {center.city}</span>}
            </div>
            <h1 style={{ fontSize: "clamp(1.15rem, 1rem + 1vw, 1.4rem)", fontWeight: 800, color: "var(--text)", lineHeight: 1.3 }}>{center.name}</h1>
            <div className="meta" style={{ marginTop: 8, gap: 8 }}>
              {center.phone && (
                <div className="row">
                  <Phone size={15} />
                  <a href={`tel:${center.phone.replace(/\s+/g, "")}`} style={{ color: "inherit" }}>{center.phone}</a>
                </div>
              )}
              <div className="row">
                <Cap size={15} />
                {t(`${center.announcementCount ?? items.length} ტრენინგი`, `${center.announcementCount ?? items.length} trainings`)}
                {(center.upcomingCount ?? 0) > 0 && (
                  <span style={{ color: "var(--soft)" }}>
                    · {t(`${center.upcomingCount} მოახლოებული`, `${center.upcomingCount} upcoming`)}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
        {center.description
          ? <p style={{ color: "var(--text-body)", marginTop: 16, fontSize: 14, lineHeight: 1.55 }}>{center.description}</p>
          : <p style={{ color: "var(--soft)", marginTop: 16, fontSize: 14 }}>{t("აღწერა ჯერ არ არის დამატებული.", "No description added yet.")}</p>}

        {(center.categories?.length ?? 0) > 0 && (
          <div className="center-cat-row" style={{ marginTop: 14 }}>
            {center.categories!.map((cat) => (
              <span key={cat} className="chip-cat">{cat}</span>
            ))}
          </div>
        )}

        <div style={{ marginTop: 16, paddingTop: 16, borderTop: "1px solid var(--border)", display: "flex", alignItems: "center", flexWrap: "wrap", gap: 16 }}>
          <div>
            <div style={{ fontSize: 12, color: "var(--soft)", fontWeight: 600, marginBottom: 4 }}>{t("საშუალო შეფასება", "Average rating")}</div>
            <StarsView value={center.averageRating} count={center.ratingCount} size={18} />
          </div>
          {(isDoctor || isGuest) && (
            <div style={{ marginLeft: "auto", flex: "1 1 160px" }}>
              <div style={{ fontSize: 12, color: "var(--soft)", fontWeight: 600, marginBottom: 4 }}>{center.myRating ? t("შენი შეფასება", "Your rating") : t("შეაფასე ეს ცენტრი", "Rate this center")}</div>
              <StarsInput value={center.myRating ?? 0} onRate={(stars) => { if (isGuest) { askLogin(); return; } void rate(stars); }} />
            </div>
          )}
        </div>
      </div>

      <h2 className="section-title">{t("ამ ცენტრის ტრენინგები", "This center's trainings")}</h2>
      {items.length === 0 ? (
        <EmptyState
          icon={<Cap size={42} sw={1.6} />}
          title={t("ჯერ არ აქვს ტრენინგები", "No trainings yet")}
          text={t("ამ ცენტრს ჯერ არ აქვს გამოქვეყნებული ტრენინგები.", "This center has no published trainings yet.")}
        />
      ) : (
        <div className="grid">
          {items.map((a, i) => (
            <article key={a.id} className="card card--banner card-interactive reveal" style={{ animationDelay: `${Math.min(i, 6) * 40}ms` }}>
              <div className="card-banner-bg" aria-hidden="true">
                <img src={pickCardBanner(a.id, a.imageUrl)} alt="" loading="lazy" />
              </div>
              {(isDoctor || isGuest) && (
                <button
                  type="button"
                  className="act card-banner-fav"
                  title={t("რჩეულებში დამატება", "Add to favorites")}
                  style={{ color: a.isFavorite ? "var(--brand)" : "var(--muted)" }}
                  onClick={() => { if (isGuest) { askLogin(); return; } void toggleFav(a); }}
                >
                  <Bookmark size={16} filled={a.isFavorite} />
                </button>
              )}
              <div className="body">
                <span className="badge-points"><span className="tealdot" /> {a.points} {t("ქულა", "pts")}</span>
                <SpecChips specs={splitCategories(a.category)} max={2} className="spec-chips--on-banner" />
                <h3><Link to={postPath(a.id)}>{a.title}</Link></h3>
                <div className="meta">
                  {a.startDate && <div className="row"><Calendar size={15} /> {fmtDate(a.startDate)}</div>}
                  <div className="row">
                    {a.format === "ონლაინ" ? <Mail size={15} /> : <Pin size={15} />}
                    {a.format === "ონლაინ" ? t("ონლაინ კურსი", "Online course") : `${a.city ? a.city + " · " : ""}${t("დასწრებით", "In person")}`}
                  </div>
                </div>
                {a.isInterested && (() => {
                  const access = (a.meetingAccess || "").trim();
                  if (access && /^https?:\/\//i.test(access)) return null;
                  const place = access || a.city;
                  if (!place) return null;
                  return (
                    <div className="meeting-access">
                      <Pin size={15} />
                      <div>
                        <span>{t("ლოკაცია", "Location")}</span>
                        <b>{place}</b>
                      </div>
                    </div>
                  );
                })()}
                {a.isInterested && a.paymentLink && /^https?:\/\//i.test(a.paymentLink.trim()) && (
                  <div className="meeting-access">
                    <ExternalLink size={15} />
                    <div>
                      <span>{t("რეგისტრაციის ლინკი", "Registration link")}</span>
                      <a href={a.paymentLink.trim()} target="_blank" rel="noopener noreferrer">{a.paymentLink}</a>
                    </div>
                  </div>
                )}
                <div className="foot">
                  <div style={{ display: "flex", alignItems: "center", gap: 4, marginLeft: "auto" }}>
                    <ShareMenu title={a.title} url={postShareUrl(a.id)} />
                    {(isDoctor || isGuest) && (
                      <button className="btn btn-primary btn-sm" onClick={() => { if (isGuest) { askLogin(); return; } void registerForTraining(a); }}>
                        {t("რეგისტრაცია", "Register")}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
