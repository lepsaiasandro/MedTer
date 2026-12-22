import { useEffect, useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import api from "../api";
import { useAuth } from "../auth";
import { ArrowLeft, Pin, Calendar, Mail, Check, Bookmark, Cap, ExternalLink, Phone } from "../components/icons";
import FollowButton from "../components/FollowButton";
import ShareMenu from "../components/ShareMenu";
import { publicProfilePath } from "../lib/profilePath";
import EmptyState from "../components/EmptyState";
import { usePrefs } from "../i18n";
import { pickCardBanner } from "../lib/cardBanners";
import { postPath, postShareUrl } from "../lib/postLink";
import { SpecChips, splitCategories } from "../components/CatalogSelect";

interface TrainingCenter {
  userId: string; name: string; description?: string; city?: string; phone?: string;
  announcementCount?: number; upcomingCount?: number; categories?: string[];
  followerCount?: number; isFollowing?: boolean;
}
interface PublicProfile {
  userId: string; displayName: string; role: string; specialty?: string; city?: string;
  profilePhotoUrl?: string | null; followersCount: number; followingCount: number; isFollowing: boolean;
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
  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [isFollowing, setIsFollowing] = useState(false);
  const [tab, setTab] = useState<"followers" | "following" | null>(null);
  const [people, setPeople] = useState<PublicProfile[]>([]);

  const load = async () => {
    const [centers, anns, pub] = await Promise.all([
      api.get<TrainingCenter[]>("/training-centers"),
      api.get<Announcement[]>("/announcements"),
      userId ? api.get<PublicProfile>(`/profiles/${userId}`).catch(() => null) : Promise.resolve(null),
    ]);
    const found = centers.data.find((c) => c.userId === userId) ?? null;
    setCenter(found);
    setItems(anns.data.filter((a) => a.centerUserId === userId));
    setFollowersCount(pub?.data.followersCount ?? found?.followerCount ?? 0);
    setFollowingCount(pub?.data.followingCount ?? 0);
    setIsFollowing(pub?.data.isFollowing ?? Boolean(found?.isFollowing));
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

  const openList = async (next: "followers" | "following") => {
    if (!center) return;
    setTab(next);
    try {
      const { data } = await api.get<PublicProfile[]>(`/profiles/${center.userId}/${next}`);
      setPeople(data);
    } catch {
      setPeople([]);
    }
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
          {user?.userId !== center.userId && (
            <FollowButton
              userId={center.userId}
              following={isFollowing}
              onChange={(next) => {
                setIsFollowing(next.isFollowing);
                setFollowersCount(next.followersCount);
              }}
            />
          )}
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

        <div className="public-follow-stats">
          <button type="button" onClick={() => void openList("followers")}>
            <b>{followersCount}</b> followers
          </button>
          <button type="button" onClick={() => void openList("following")}>
            <b>{followingCount}</b> following
          </button>
        </div>
      </div>

      {tab && (
        <div className="card" style={{ padding: 16, marginBottom: 24 }}>
          <div className="dir-meta">
            <span>{tab === "followers" ? "followers" : "following"}</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTab(null)}>{t("დახურვა", "Close")}</button>
          </div>
          {people.length === 0 ? (
            <p style={{ color: "var(--muted)", margin: 0 }}>{t("სია ცარიელია.", "This list is empty.")}</p>
          ) : (
            <div className="follow-list">
              {people.map((p) => (
                <Link key={p.userId} to={publicProfilePath(p.userId, p.role)} className="follow-list-item">
                  <span className="dir-av" style={{ background: "var(--brand-soft)", color: "var(--brand)" }}>
                    {p.displayName.slice(0, 2)}
                  </span>
                  <span>
                    <strong>{p.displayName}</strong>
                    <em>{p.role === "TrainingCenter" ? t("ტრენინგ ცენტრი", "Training center") : (p.specialty || t("ექიმი", "Doctor"))}</em>
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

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
