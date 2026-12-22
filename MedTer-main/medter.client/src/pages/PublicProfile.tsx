import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api from "../api";
import { useAuth } from "../auth";
import { usePrefs } from "../i18n";
import { ArrowLeft, Cap, Pin, Stethoscope, Users } from "../components/icons";
import FollowButton from "../components/FollowButton";
import EmptyState from "../components/EmptyState";
import { publicProfilePath } from "../lib/profilePath";

interface PublicProfile {
  userId: string;
  displayName: string;
  role: string;
  city?: string;
  specialty?: string;
  description?: string;
  profilePhotoUrl?: string | null;
  followersCount: number;
  followingCount: number;
  isFollowing: boolean;
  announcementCount: number;
  createdAt: string;
}

function initials(name: string) {
  const words = name.split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

const MONTHS_KA = ["იანვარი", "თებერვალი", "მარტი", "აპრილი", "მაისი", "ივნისი", "ივლისი", "აგვისტო", "სექტემბერი", "ოქტომბერი", "ნოემბერი", "დეკემბერი"];
const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export default function PublicProfile() {
  const { userId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t, lang } = usePrefs();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [missing, setMissing] = useState(false);
  const [tab, setTab] = useState<"followers" | "following" | null>(null);
  const [people, setPeople] = useState<PublicProfile[]>([]);
  const [peopleLoading, setPeopleLoading] = useState(false);

  const load = async () => {
    if (!userId) return;
    try {
      const { data } = await api.get<PublicProfile>(`/profiles/${userId}`);
      if (data.role === "TrainingCenter") {
        navigate(`/centers/${data.userId}`, { replace: true });
        return;
      }
      setProfile(data);
      setMissing(false);
    } catch {
      setProfile(null);
      setMissing(true);
    }
  };

  useEffect(() => { void load(); }, [userId]);

  const openList = async (next: "followers" | "following") => {
    if (!userId) return;
    setTab(next);
    setPeopleLoading(true);
    try {
      const { data } = await api.get<PublicProfile[]>(`/profiles/${userId}/${next}`);
      setPeople(data);
    } catch {
      setPeople([]);
    } finally {
      setPeopleLoading(false);
    }
  };

  if (missing) {
    return (
      <EmptyState
        icon={<Users size={42} sw={1.6} />}
        title={t("პროფილი ვერ მოიძებნა", "Profile not found")}
        text={t("ეს პროფილი არ არსებობს ან ჯერ არ არის დამტკიცებული.", "This profile does not exist or is not approved yet.")}
        action={<Link to="/" className="btn btn-primary btn-sm">{t("მთავარი", "Home")}</Link>}
      />
    );
  }

  if (!profile) {
    return (
      <div className="skeleton-card" style={{ padding: 24, maxWidth: 640 }}>
        <div className="skeleton skeleton-line" style={{ width: "40%", height: 28, marginBottom: 16 }} />
        <div className="skeleton skeleton-line" style={{ width: "70%" }} />
      </div>
    );
  }

  const joined = new Date(profile.createdAt);
  const joinedLabel = isNaN(joined.getTime())
    ? ""
    : `${joined.getDate()} ${(lang === "en" ? MONTHS_EN : MONTHS_KA)[joined.getMonth()]}, ${joined.getFullYear()}`;

  return (
    <div>
      <a className="back-link" onClick={() => navigate(-1)}><ArrowLeft size={16} /> {t("უკან", "Back")}</a>

      <div className="card reveal" style={{ padding: "clamp(16px, 3vw, 24px)", marginBottom: 24 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <span className="public-profile-av">
            {profile.profilePhotoUrl
              ? <img src={profile.profilePhotoUrl} alt="" />
              : initials(profile.displayName)}
          </span>
          <div style={{ flex: "1 1 180px", minWidth: 0 }}>
            <div className="trust-row" style={{ marginBottom: 6 }}>
              <span className="trust-chip"><Stethoscope size={12} /> {t("ექიმი", "Doctor")}</span>
              {profile.city && <span className="trust-chip"><Pin size={12} /> {profile.city}</span>}
            </div>
            <h1 style={{ fontSize: "clamp(1.15rem, 1rem + 1vw, 1.4rem)", fontWeight: 800, color: "var(--text)", lineHeight: 1.3 }}>
              {profile.displayName}
            </h1>
            {profile.specialty && (
              <p style={{ margin: "6px 0 0", color: "var(--muted)", fontSize: 14 }}>{profile.specialty}</p>
            )}
            {joinedLabel && (
              <p style={{ margin: "6px 0 0", color: "var(--soft)", fontSize: 13 }}>
                {t("წევრი", "Member since")} {joinedLabel}
              </p>
            )}
          </div>
          {user?.userId !== profile.userId && (
            <FollowButton
              userId={profile.userId}
              following={profile.isFollowing}
              onChange={(next) => setProfile((p) => p ? { ...p, isFollowing: next.isFollowing, followersCount: next.followersCount } : p)}
            />
          )}
        </div>

        <div className="public-follow-stats">
          <button type="button" onClick={() => void openList("followers")}>
            <b>{profile.followersCount}</b> followers
          </button>
          <button type="button" onClick={() => void openList("following")}>
            <b>{profile.followingCount}</b> following
          </button>
        </div>
      </div>

      {tab && (
        <div className="card" style={{ padding: 16 }}>
          <div className="dir-meta">
            <span>{tab === "followers" ? "followers" : "following"}</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTab(null)}>{t("დახურვა", "Close")}</button>
          </div>
          {peopleLoading ? (
            <p className="pf-muted">{t("იტვირთება…", "Loading…")}</p>
          ) : people.length === 0 ? (
            <p className="pf-muted">{t("სია ცარიელია.", "This list is empty.")}</p>
          ) : (
            <div className="follow-list">
              {people.map((p) => (
                <Link key={p.userId} to={publicProfilePath(p.userId, p.role)} className="follow-list-item">
                  <span className="dir-av" style={{ background: "var(--brand-soft)", color: "var(--brand)", overflow: "hidden" }}>
                    {p.profilePhotoUrl ? <img src={p.profilePhotoUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : initials(p.displayName)}
                  </span>
                  <span>
                    <strong>{p.displayName}</strong>
                    <em>{p.role === "TrainingCenter" ? t("ტრენინგ ცენტრი", "Training center") : (p.specialty || t("ექიმი", "Doctor"))}</em>
                  </span>
                  {p.role === "TrainingCenter" && <Cap size={14} />}
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
