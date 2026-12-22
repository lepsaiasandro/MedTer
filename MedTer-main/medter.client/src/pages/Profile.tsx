import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import api from "../api";
import { useAuth } from "../auth";
import { usePrefs } from "../i18n";
import {
  Calendar, Cap, Check, Clock, Doc, Edit, Image, Mail, Phone, Pin, Shield, Stethoscope, Trophy, Users,
} from "../components/icons";
import AddTrainingModal from "../components/AddTrainingModal";
import { CitySelect, SpecialtySelect } from "../components/CatalogSelect";
import ManageTrainingModal from "../components/ManageTrainingModal";
import PostMenu from "../components/PostMenu";
import PostTranslate, { copyPostLink } from "../components/PostTranslate";
import EmptyState from "../components/EmptyState";
import { CHAT_ENABLED } from "../features";
import { publicProfilePath } from "../lib/profilePath";

type ProfileSection =
  | "info"
  | "progress"
  | "history"
  | "overview"
  | "posts"
  | "network"
  | "account"
  | "admin";

interface FollowPerson {
  userId: string;
  displayName: string;
  role: string;
  city?: string;
  specialty?: string;
  profilePhotoUrl?: string | null;
}

interface CenterPost {
  id: number;
  title: string;
  type?: string;
  category?: string;
  format?: string;
  shortDescription?: string;
  description?: string;
  price?: number;
  paymentLink?: string;
  city?: string;
  meetingAccess?: string;
  imageUrl?: string;
  points: number;
  seats?: number;
  startDate?: string;
  interestedCount: number;
  status?: string;
  createdAt?: string;
}

interface HistoryItem {
  id: number;
  title: string;
  type?: string;
  category?: string;
  format?: string;
  city?: string;
  points: number;
  startDate?: string;
  centerName: string;
  meetingAccess?: string;
}

function sectionFromHash(hash: string, allowed: ProfileSection[]): ProfileSection {
  const id = (hash.replace(/^#/, "") || "info") as ProfileSection;
  return allowed.includes(id) ? id : "info";
}

interface PendingChange {
  id: number;
  firstName?: string;
  lastName?: string;
  specialty?: string;
  centerName?: string;
  description?: string;
  city?: string;
  phone?: string;
  submittedAt: string;
}

interface MeProfile {
  userId: string;
  email: string;
  displayName: string;
  role: string;
  isApproved: boolean;
  createdAt: string;
  firstName?: string;
  lastName?: string;
  specialty?: string;
  centerName?: string;
  description?: string;
  city?: string;
  phone?: string;
  totalPoints: number;
  leaderboardRank?: number | null;
  interestsCount: number;
  announcementsPublished: number;
  announcementsPending: number;
  pendingChange?: PendingChange | null;
  followersCount?: number;
  followingCount?: number;
  verificationStatus?: string;
  profilePhotoUrl?: string | null;
  rejectionReason?: string | null;
}

interface EditForm {
  firstName: string;
  lastName: string;
  specialty: string;
  centerName: string;
  description: string;
  city: string;
  phone: string;
}

const GOAL = 50;
const MONTHS_KA = ["იანვარი", "თებერვალი", "მარტი", "აპრილი", "მაისი", "ივნისი", "ივლისი", "აგვისტო", "სექტემბერი", "ოქტომბერი", "ნოემბერი", "დეკემბერი"];
const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function formFromProfile(p: MeProfile): EditForm {
  return {
    firstName: p.firstName ?? "",
    lastName: p.lastName ?? "",
    specialty: p.specialty ?? "",
    centerName: p.centerName ?? "",
    description: p.description ?? "",
    city: p.city ?? "",
    phone: p.phone ?? "",
  };
}

function initialsOf(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return (name.trim().charAt(0) || "?").toUpperCase();
}

function Field({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
}) {
  return (
    <div className="pf-field">
      <span className="pf-field-ic">{icon}</span>
      <div>
        <div className="pf-field-k">{label}</div>
        <div className="pf-field-v">{value || "—"}</div>
      </div>
    </div>
  );
}

export default function Profile() {
  const { user, updateUser } = useAuth();
  const { t, lang } = usePrefs();
  const location = useLocation();
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [profile, setProfile] = useState<MeProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<EditForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [section, setSection] = useState<ProfileSection>("info");
  const [posts, setPosts] = useState<CenterPost[]>([]);
  const [postsLoading, setPostsLoading] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [followTab, setFollowTab] = useState<"followers" | "following">("followers");
  const [followers, setFollowers] = useState<FollowPerson[]>([]);
  const [following, setFollowing] = useState<FollowPerson[]>([]);
  const [followLoading, setFollowLoading] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [manageId, setManageId] = useState<number | null>(null);
  const [deleteBusyId, setDeleteBusyId] = useState<number | null>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");

  const load = () =>
    api.get<MeProfile>("/users/me")
      .then((r) => {
        setProfile(r.data);
        setForm(formFromProfile(r.data));
        if (r.data.profilePhotoUrl !== undefined) {
          updateUser({ profilePhotoUrl: r.data.profilePhotoUrl ?? null });
        }
      })
      .catch(() => setProfile(null));

  const loadPosts = () =>
    api.get<CenterPost[]>("/announcements/mine")
      .then((r) => setPosts(r.data))
      .catch(() => setPosts([]));

  const loadHistory = () =>
    api.get<HistoryItem[]>("/announcements/my-registrations")
      .then((r) => setHistory(r.data))
      .catch(() => setHistory([]));

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (profile?.role !== "TrainingCenter") return;
    setPostsLoading(true);
    loadPosts().finally(() => setPostsLoading(false));
  }, [profile?.role]);

  useEffect(() => {
    if (profile?.role !== "Doctor") return;
    setHistoryLoading(true);
    loadHistory().finally(() => setHistoryLoading(false));
  }, [profile?.role]);

  useEffect(() => {
    if (!profile || profile.role === "Admin") return;
    setFollowLoading(true);
    Promise.all([
      api.get<FollowPerson[]>(`/profiles/${profile.userId}/followers`).catch(() => ({ data: [] as FollowPerson[] })),
      api.get<FollowPerson[]>(`/profiles/${profile.userId}/following`).catch(() => ({ data: [] as FollowPerson[] })),
    ])
      .then(([a, b]) => {
        setFollowers(a.data);
        setFollowing(b.data);
      })
      .finally(() => setFollowLoading(false));
  }, [profile?.userId, profile?.role]);

  const navItems = useMemo(() => {
    if (!profile) return [] as { id: ProfileSection; label: string; hint: string; icon: ReactNode }[];
    const doctor = profile.role === "Doctor";
    const center = profile.role === "TrainingCenter";
    const admin = profile.role === "Admin";
    const items: { id: ProfileSection; label: string; hint: string; icon: ReactNode }[] = [
      { id: "info", label: t("ინფორმაცია", "Information"), hint: t("პირადი მონაცემები", "Personal details"), icon: <Users size={17} /> },
    ];
    if (doctor) {
      items.push(
        { id: "progress", label: t("პროგრესი", "Progress"), hint: t("უსდ ქულები და მიზანი", "CPD points and goal"), icon: <Trophy size={17} /> },
        { id: "history", label: t("ისტორია", "History"), hint: t("რეგისტრაციები ტრენინგებზე", "Training registrations"), icon: <Clock size={17} /> },
        { id: "network", label: t("კავშირები", "Connections"), hint: t("ვინ გაფოლოვებს და ვის აფოლოვებ", "Who follows you and who you follow"), icon: <Users size={17} /> },
      );
    }
    if (center) {
      items.push(
        { id: "overview", label: t("მიმოხილვა", "Overview"), hint: t("ცენტრის შედეგები", "Center performance"), icon: <Cap size={17} /> },
        { id: "posts", label: t("ჩემი პოსტები", "My posts"), hint: t("ტრენინგების მართვა", "Manage trainings"), icon: <Doc size={17} sw={2} /> },
        { id: "network", label: t("კავშირები", "Connections"), hint: t("ვინ გაფოლოვებს და ვის აფოლოვებ", "Who follows you and who you follow"), icon: <Users size={17} /> },
      );
    }
    if (admin) {
      items.push({ id: "admin", label: t("ადმინისტრატორი", "Administrator"), hint: t("ადმინ პანელი", "Admin tools"), icon: <Shield size={17} /> });
    }
    items.push({ id: "account", label: t("ანგარიში", "Account"), hint: t("უსაფრთხოება და წვდომა", "Security and access"), icon: <Mail size={17} /> });
    return items;
  }, [profile, t]);

  const allowedSections = useMemo(() => navItems.map((n) => n.id), [navItems]);

  useEffect(() => {
    if (!profile || allowedSections.length === 0) return;
    setSection(sectionFromHash(location.hash, allowedSections));
  }, [location.hash, profile, allowedSections]);

  const goSection = (id: ProfileSection, tab?: "followers" | "following") => {
    setSection(id);
    if (tab) setFollowTab(tab);
    window.history.replaceState(null, "", `${location.pathname}${location.search}#${id}`);
  };

  const fmtDate = (iso?: string) => {
    if (!iso) return "—";
    const d = new Date(iso);
    if (isNaN(d.getTime()) || d.getFullYear() < 2000) return "—";
    return `${d.getDate()} ${(lang === "en" ? MONTHS_EN : MONTHS_KA)[d.getMonth()]}, ${d.getFullYear()}`;
  };

  const startEdit = () => {
    if (!profile) return;
    setForm(formFromProfile(profile));
    setError("");
    setSuccess("");
    setEditing(true);
    goSection("info");
  };

  const cancelEdit = () => {
    if (profile) setForm(formFromProfile(profile));
    setEditing(false);
    setError("");
  };

  const submitChange = async (e: FormEvent) => {
    e.preventDefault();
    if (!form || !profile) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const body = profile.role === "Doctor"
        ? {
            firstName: form.firstName.trim(),
            lastName: form.lastName.trim(),
            specialty: form.specialty.trim() || null,
            city: form.city.trim() || null,
            phone: form.phone.trim() || null,
          }
        : {
            centerName: form.centerName.trim(),
            description: form.description.trim() || null,
            city: form.city.trim() || null,
            phone: form.phone.trim() || null,
          };
      await api.put("/users/me", body);
      setSuccess(t(
        "ცვლილება გაგზავნილია ადმინისტრატორთან დასამტკიცებლად.",
        "Changes submitted for administrator approval."
      ));
      setEditing(false);
      await load();
    } catch (err: any) {
      const msg = err?.response?.data;
      setError(typeof msg === "string" ? msg : t("შენახვა ვერ მოხერხდა", "Could not save"));
    } finally {
      setSaving(false);
    }
  };

  const cancelPending = async () => {
    if (!confirm(t("გააუქმო მოლოდინში მყოფი ცვლილება?", "Cancel the pending change?"))) return;
    try {
      await api.delete("/users/me/pending-change");
      setSuccess(t("მოთხოვნა გაუქმდა", "Request cancelled"));
      await load();
    } catch {
      setError(t("გაუქმება ვერ მოხერხდა", "Could not cancel"));
    }
  };

  const submitPassword = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordError("");
    setPasswordSuccess("");
    if (newPassword.length < 6) {
      setPasswordError(t("პაროლი მინიმუმ 6 სიმბოლოა", "Password must be at least 6 characters"));
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError(t("პაროლები არ ემთხვევა", "Passwords do not match"));
      return;
    }
    if (newPassword === currentPassword) {
      setPasswordError(t("ახალი პაროლი განსხვავებული უნდა იყოს", "New password must be different"));
      return;
    }
    setPasswordBusy(true);
    try {
      await api.post("/auth/change-password", {
        currentPassword,
        newPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordSuccess(t("პაროლი შეიცვალა", "Password changed"));
    } catch (err: any) {
      const msg = err?.response?.data?.message as string | undefined;
      if (msg && /incorrect password/i.test(msg))
        setPasswordError(t("მიმდინარე პაროლი არასწორია", "Current password is incorrect"));
      else if (msg && /at least 6/i.test(msg))
        setPasswordError(t("პაროლი მინიმუმ 6 სიმბოლოა", "Password must be at least 6 characters"));
      else if (msg && /different from the current/i.test(msg))
        setPasswordError(t("ახალი პაროლი განსხვავებული უნდა იყოს", "New password must be different"));
      else
        setPasswordError(msg || t("პაროლის შეცვლა ვერ მოხერხდა", "Could not change password"));
    } finally {
      setPasswordBusy(false);
    }
  };

  const savePhoto = async (dataUrl: string | null) => {
    setPhotoBusy(true);
    setError("");
    try {
      const { data } = await api.put<{ profilePhotoUrl?: string | null }>("/users/me/photo", {
        profilePhotoUrl: dataUrl,
      });
      const url = data.profilePhotoUrl ?? null;
      setProfile((p) => (p ? { ...p, profilePhotoUrl: url } : p));
      updateUser({ profilePhotoUrl: url });
      setSuccess(dataUrl
        ? t("პროფილის ფოტო განახლდა", "Profile photo updated")
        : t("პროფილის ფოტო წაიშალა", "Profile photo removed"));
    } catch (err: any) {
      const msg = err?.response?.data;
      setError(typeof msg === "string" ? msg : t("ფოტოს შენახვა ვერ მოხერხდა", "Could not save photo"));
    } finally {
      setPhotoBusy(false);
    }
  };

  const onPickPhoto = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError(t("აირჩიე სურათის ფაილი", "Choose an image file"));
      return;
    }
    if (file.size > 1_800_000) {
      setError(t("ფოტო ძალიან დიდია (მაქს. ~1.8MB)", "Photo is too large (max ~1.8MB)"));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => { void savePhoto(String(reader.result)); };
    reader.readAsDataURL(file);
  };

  if (loading) {
    return (
      <div className="pf" aria-busy="true" aria-label={t("იტვირთება…", "Loading…")}>
        <div className="pf-hero">
          <div className="pf-cover" />
          <div className="pf-hero-body">
            <div className="skeleton pf-skel-avatar" />
            <div className="pf-hero-copy">
              <div className="skeleton skeleton-line" style={{ width: 180, height: 22 }} />
              <div className="skeleton skeleton-line" style={{ width: 120, marginTop: 10 }} />
            </div>
          </div>
        </div>
        <div className="pf-layout">
          <div className="pf-nav">
            <div className="skeleton skeleton-line" style={{ width: "70%", height: 16, margin: "8px 10px 16px" }} />
            <div className="skeleton skeleton-line" style={{ height: 40, margin: "0 8px 8px" }} />
            <div className="skeleton skeleton-line" style={{ height: 40, margin: "0 8px 8px" }} />
            <div className="skeleton skeleton-line" style={{ height: 40, margin: "0 8px 8px" }} />
          </div>
          <div className="pf-panel">
            <div className="skeleton skeleton-line" style={{ width: "40%", height: 18 }} />
            <div className="skeleton skeleton-line" style={{ width: "80%", marginTop: 16 }} />
            <div className="skeleton skeleton-line" style={{ width: "65%", marginTop: 10 }} />
          </div>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <EmptyState
        icon={<Users size={42} sw={1.6} />}
        title={t("პროფილი ვერ ჩაიტვირთა", "Could not load profile")}
        text={t("სცადე ხელახლა ან შეხვიდი თავიდან.", "Try again or sign in again.")}
      />
    );
  }

  const isDoctor = profile.role === "Doctor";
  const isCenter = profile.role === "TrainingCenter";
  const isAdmin = profile.role === "Admin";
  const canEdit = (isDoctor || isCenter) && profile.isApproved;
  const canPhoto = !isAdmin;
  const points = profile.totalPoints;
  const pct = Math.min(100, Math.round((points / GOAL) * 100));
  const r = 62;
  const circ = 2 * Math.PI * r;
  const offset = circ - (pct / 100) * circ;
  const initials = initialsOf(profile.displayName);
  const roleLabel = isCenter
    ? t("ტრენინგ ცენტრი", "Training Center")
    : isAdmin
      ? t("ადმინისტრატორი", "Administrator")
      : t("ექიმი", "Doctor");
  const pending = profile.pendingChange;
  const status = profile.verificationStatus
    || (profile.isApproved ? "Approved" : "Pending");
  const statusLabel =
    status === "Approved" ? t("დამტკიცებული", "Approved")
    : status === "Rejected" ? t("უარყოფილი", "Rejected")
    : status === "Suspended" ? t("შეჩერებული", "Suspended")
    : t("მოლოდინში", "Pending");
  const statusTone =
    status === "Approved" ? "ok"
    : status === "Rejected" || status === "Suspended" ? "bad"
    : "warn";

  const now = Date.now();
  const sortedHistory = [...history].sort((a, b) => {
    const ta = a.startDate ? new Date(a.startDate).getTime() : Number.MAX_SAFE_INTEGER;
    const tb = b.startDate ? new Date(b.startDate).getTime() : Number.MAX_SAFE_INTEGER;
    return ta - tb;
  });
  const upcomingHistory = sortedHistory.filter((h) => !h.startDate || new Date(h.startDate).getTime() >= now);
  const pastHistory = sortedHistory
    .filter((h) => h.startDate && new Date(h.startDate).getTime() < now)
    .slice()
    .reverse();

  const postStatusLabel = (s?: string) => {
    if (s === "Published") return t("გამოქვეყნებული", "Published");
    if (s === "Pending") return t("განხილვაში", "Needs review");
    if (s === "Rejected") return t("უარყოფილი", "Rejected");
    if (s === "Draft") return t("დრაფტი", "Draft");
    return s || "—";
  };

  const postStatusClass = (s?: string) => {
    if (s === "Pending") return "pending";
    if (s === "Published") return "ok";
    if (s === "Rejected") return "bad";
    return "muted";
  };

  const managePost = manageId != null ? posts.find((p) => p.id === manageId) : null;
  const editPost = editId != null ? posts.find((p) => p.id === editId) : null;

  const deletePost = async (id: number) => {
    if (!confirm(t("წაიშალოს ეს პოსტი?", "Delete this post?"))) return;
    setDeleteBusyId(id);
    try {
      await api.delete(`/announcements/${id}`);
      if (manageId === id) setManageId(null);
      if (editId === id) setEditId(null);
      await loadPosts();
      await load();
    } catch {
      setError(t("წაშლა ვერ მოხერხდა", "Delete failed"));
    } finally {
      setDeleteBusyId(null);
    }
  };

  const activeNav = navItems.find((n) => n.id === section) ?? navItems[0];
  const RoleIcon = isCenter ? Cap : isAdmin ? Shield : Stethoscope;

  const heroStats = isDoctor
    ? [
        { k: t("უსდ ქულა", "CPD points"), v: String(profile.totalPoints), go: "progress" as ProfileSection },
        { k: "followers", v: String(profile.followersCount ?? 0), go: "network" as ProfileSection, tab: "followers" as const },
        { k: "following", v: String(profile.followingCount ?? 0), go: "network" as ProfileSection, tab: "following" as const },
      ]
    : isCenter
      ? [
          { k: t("გამოქვეყნებული", "Published"), v: String(profile.announcementsPublished), go: "overview" as ProfileSection },
          { k: t("განხილვაში", "Pending"), v: String(profile.announcementsPending), go: "posts" as ProfileSection },
          { k: "followers", v: String(profile.followersCount ?? 0), go: "network" as ProfileSection, tab: "followers" as const },
          { k: "following", v: String(profile.followingCount ?? 0), go: "network" as ProfileSection, tab: "following" as const },
        ]
      : [
          { k: t("როლი", "Role"), v: roleLabel, go: "admin" as ProfileSection },
          { k: t("სტატუსი", "Status"), v: statusLabel, go: "account" as ProfileSection },
          { k: t("წევრი", "Member since"), v: fmtDate(profile.createdAt), go: "info" as ProfileSection },
        ];

  return (
    <div className="pf">
      {error && <div className="auth-error pf-alert">{error}</div>}
      {success && <div className="admin-success pf-alert">{success}</div>}

      <header className="pf-hero reveal">
        <div className="pf-cover" aria-hidden="true">
          <span className="pf-cover-orb pf-cover-orb-a" />
          <span className="pf-cover-orb pf-cover-orb-b" />
        </div>
        <div className="pf-hero-body">
          <div className="pf-avatar-wrap">
            <div className={`pf-avatar ${isCenter ? "pf-avatar--center" : ""}`}>
              {profile.profilePhotoUrl
                ? <img src={profile.profilePhotoUrl} alt="" />
                : initials}
            </div>
            {canPhoto && (
              <>
                <button
                  type="button"
                  className="pf-avatar-cam"
                  disabled={photoBusy}
                  title={t("ფოტოს შეცვლა", "Change photo")}
                  aria-label={t("ფოტოს შეცვლა", "Change photo")}
                  onClick={() => photoInputRef.current?.click()}
                >
                  <Image size={15} />
                </button>
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  hidden
                  disabled={photoBusy}
                  onChange={(e) => {
                    onPickPhoto(e.target.files?.[0] || undefined);
                    e.target.value = "";
                  }}
                />
              </>
            )}
          </div>

          <div className="pf-hero-copy">
            <div className="pf-kicker">
              <span className={`pf-status pf-status--${statusTone}`}>
                {status === "Approved" ? <Check size={12} /> : <Clock size={12} />}
                {statusLabel}
              </span>
              <span className="pf-role">
                <RoleIcon size={13} /> {roleLabel}
              </span>
            </div>
            <h1>{profile.displayName}</h1>
            <p className="pf-hero-sub">
              {profile.specialty && <span>{profile.specialty}</span>}
              {profile.city && (
                <span><Pin size={13} /> {profile.city}</span>
              )}
              <span><Mail size={13} /> {profile.email}</span>
            </p>
          </div>

          <div className="pf-hero-actions">
            {canEdit && !editing && (
              <button className="btn btn-primary" type="button" onClick={startEdit}>
                <Edit size={15} /> {t("რედაქტირება", "Edit profile")}
              </button>
            )}
            {canPhoto && profile.profilePhotoUrl && (
              <button
                type="button"
                className="btn btn-ghost"
                disabled={photoBusy}
                onClick={() => void savePhoto(null)}
              >
                {t("ფოტოს წაშლა", "Remove photo")}
              </button>
            )}
            {isCenter && profile.isApproved && (
              <button className="btn btn-ghost" type="button" onClick={() => { goSection("posts"); setAddOpen(true); }}>
                <Cap size={16} /> {t("ტრენინგის დამატება", "Add training")}
              </button>
            )}
            {isDoctor && profile.isApproved && (
              <Link to={`/profiles/${profile.userId}`} className="btn btn-ghost">
                {t("საჯარო პროფილი", "Public profile")}
              </Link>
            )}
          </div>
        </div>

        <div className="pf-hero-stats">
          {heroStats.map((s) => (
            <button key={s.k} type="button" className="pf-hero-stat" onClick={() => goSection(s.go, "tab" in s ? s.tab : undefined)}>
              <span className="k">{s.k}</span>
              <span className="v">{s.v}</span>
            </button>
          ))}
        </div>
      </header>

      <div className="pf-layout">
        <aside className="pf-nav" aria-label={t("პროფილის სექციები", "Profile sections")}>
          <div className="pf-nav-title">{t("სექციები", "Sections")}</div>
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`pf-nav-item ${section === item.id ? "active" : ""}`}
              onClick={() => goSection(item.id)}
            >
              <span className="ic">{item.icon}</span>
              <span className="copy">
                <span className="lbl">{item.label}</span>
                <span className="hint">{item.hint}</span>
              </span>
            </button>
          ))}
        </aside>

        <section className="pf-main">
          <div className="pf-section-head">
            <div>
              <h2>{activeNav?.label}</h2>
              <p>{activeNav?.hint}</p>
            </div>
          </div>

          {section === "info" && (
            <div className="pf-stack">
              {pending && !editing && (
                <div className="pf-pending">
                  <div className="pf-pending-ic"><Clock size={18} /></div>
                  <div className="pf-pending-copy">
                    <strong>{t("ცვლილება ელოდება ადმინის დამტკიცებას", "Change awaiting admin approval")}</strong>
                    <p>
                      {isDoctor && (
                        <>
                          {[pending.firstName, pending.lastName].filter(Boolean).join(" ")}
                          {pending.specialty ? ` · ${pending.specialty}` : ""}
                          {pending.city ? ` · ${pending.city}` : ""}
                          {pending.phone ? ` · ${pending.phone}` : ""}
                        </>
                      )}
                      {isCenter && (
                        <>
                          {pending.centerName}
                          {pending.city ? ` · ${pending.city}` : ""}
                          {pending.phone ? ` · ${pending.phone}` : ""}
                          {pending.description ? ` — ${pending.description}` : ""}
                        </>
                      )}
                    </p>
                    <span>{fmtDate(pending.submittedAt)}</span>
                  </div>
                  <div className="pf-pending-actions">
                    <button className="btn btn-ghost btn-sm" type="button" onClick={startEdit}>
                      {t("განახლება", "Update")}
                    </button>
                    <button className="btn btn-text btn-sm" type="button" style={{ color: "var(--danger)" }} onClick={cancelPending}>
                      {t("გაუქმება", "Cancel")}
                    </button>
                  </div>
                </div>
              )}

              {editing && form && (
                <form className="pf-panel" onSubmit={submitChange}>
                  <div className="pf-panel-head">
                    <h3>{t("პროფილის რედაქტირება", "Edit profile")}</h3>
                    <p>
                      {t(
                        "ცვლილებები გამოქვეყნდება მხოლოდ ადმინისტრატორის დამტკიცების შემდეგ.",
                        "Changes will go live only after administrator approval."
                      )}
                    </p>
                  </div>
                  <div className="pf-form-grid">
                    {isDoctor && (
                      <>
                        <div className="field">
                          <label>{t("სახელი", "First name")} <span className="req">*</span></label>
                          <input className="control" value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} required />
                        </div>
                        <div className="field">
                          <label>{t("გვარი", "Last name")} <span className="req">*</span></label>
                          <input className="control" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} required />
                        </div>
                        <div className="field">
                          <label>{t("სპეციალობა", "Specialty")}</label>
                          <SpecialtySelect value={form.specialty} onChange={(specialty) => setForm({ ...form, specialty })} />
                        </div>
                      </>
                    )}
                    {isCenter && (
                      <>
                        <div className="field pf-span-2">
                          <label>{t("ცენტრის სახელი", "Center name")} <span className="req">*</span></label>
                          <input className="control" value={form.centerName} onChange={(e) => setForm({ ...form, centerName: e.target.value })} required />
                        </div>
                        <div className="field pf-span-2">
                          <label>{t("აღწერა", "Description")}</label>
                          <textarea className="control" rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                        </div>
                      </>
                    )}
                    <div className="field">
                      <label>{t("ქალაქი", "City")}</label>
                      <CitySelect value={form.city} onChange={(city) => setForm({ ...form, city })} />
                    </div>
                    <div className="field">
                      <label>{t("ტელეფონი", "Phone")}</label>
                      <input className="control" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                    </div>
                  </div>
                  <div className="pf-form-actions">
                    <button className="btn btn-text" type="button" onClick={cancelEdit} disabled={saving}>{t("გაუქმება", "Cancel")}</button>
                    <button className="btn btn-primary" type="submit" disabled={saving}>
                      {saving ? "…" : t("გაგზავნა დასამტკიცებლად", "Submit for approval")}
                    </button>
                  </div>
                </form>
              )}

              <div className="pf-panel">
                <div className="pf-panel-head">
                  <h3>{t("პირადი ინფორმაცია", "Personal information")}</h3>
                  <p>{t("ეს მონაცემები ჩანს შენს პროფილზე.", "These details appear on your profile.")}</p>
                </div>
                <div className="pf-fields">
                  {isDoctor && (
                    <Field
                      icon={<Users size={16} />}
                      label={t("სახელი / გვარი", "Name")}
                      value={[profile.firstName, profile.lastName].filter(Boolean).join(" ") || profile.displayName}
                    />
                  )}
                  {isCenter && (
                    <Field icon={<Cap size={16} />} label={t("ცენტრი", "Center")} value={profile.centerName || profile.displayName} />
                  )}
                  {isDoctor && (
                    <Field icon={<Stethoscope size={16} />} label={t("სპეციალობა", "Specialty")} value={profile.specialty} />
                  )}
                  <Field icon={<Pin size={16} />} label={t("ქალაქი", "City")} value={profile.city} />
                  <Field
                    icon={<Phone size={16} />}
                    label={t("ტელეფონი", "Phone")}
                    value={profile.phone ? <a href={`tel:${profile.phone.replace(/\s+/g, "")}`}>{profile.phone}</a> : "—"}
                  />
                  <Field icon={<Mail size={16} />} label={t("ელფოსტა", "Email")} value={profile.email} />
                  <Field icon={<Calendar size={16} />} label={t("რეგისტრაცია", "Joined")} value={fmtDate(profile.createdAt)} />
                </div>
                {isCenter && (
                  <div className="pf-about">
                    <div className="pf-field-k">{t("აღწერა", "About")}</div>
                    <p>{profile.description || t("აღწერა ჯერ არ არის დამატებული.", "No description added yet.")}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {section === "progress" && isDoctor && (
            <div className="pf-stack">
              <div className="pf-stat-grid">
                <div className="pf-stat">
                  <span className="ic" style={{ background: "var(--teal-soft)", color: "var(--teal)" }}><Check size={16} /></span>
                  <div>
                    <div className="k">{t("უსდ ქულა", "CPD points")}</div>
                    <div className="v">{profile.totalPoints}</div>
                  </div>
                </div>
                <div className="pf-stat">
                  <span className="ic" style={{ background: "var(--brand-soft)", color: "var(--brand)" }}><Clock size={16} /></span>
                  <div>
                    <div className="k">{t("რეგისტრაცია", "Registrations")}</div>
                    <div className="v">{history.length || profile.interestsCount}</div>
                  </div>
                </div>
              </div>

              <div className="pf-progress">
                <div className="pf-panel pf-progress-ring">
                  <div className="pf-panel-head">
                    <h3>{t("წლიური მიზანი", "Annual goal")}</h3>
                    <p>{t("უსდ ქულების პროგრესი მიმდინარე წლისთვის.", "CPD progress for the current year.")}</p>
                  </div>
                  <div className="ring-wrap">
                    <div className="progress-ring pf-ring">
                      <svg width="168" height="168" viewBox="0 0 168 168">
                        <circle cx="84" cy="84" r={r} fill="none" stroke="var(--border)" strokeWidth="11" />
                        <circle
                          cx="84" cy="84" r={r} fill="none" stroke="var(--teal)" strokeWidth="11"
                          strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={offset}
                        />
                      </svg>
                      <div className="center">
                        <div>
                          <div className="num">{points} <small>/ {GOAL}</small></div>
                          <div className="cap">{pct}%</div>
                        </div>
                      </div>
                    </div>
                  </div>
                  <p className="pf-progress-note">
                    {points >= GOAL
                      ? t("წლიური მიზანი მიღწეულია.", "Annual goal reached.")
                      : <>{t("საჭიროა კიდევ", "You need")} <b>{GOAL - points} {t("ქულა", "points")}</b> {t("წლიურ მიზნამდე", "to reach the goal")}</>}
                  </p>
                </div>

                <div className="pf-panel">
                  <div className="pf-panel-head">
                    <h3>{t("მომავალი ტრენინგები", "Upcoming trainings")}</h3>
                    <p>{t("უახლოესი რეგისტრაციები.", "Your nearest registrations.")}</p>
                  </div>
                  {historyLoading ? (
                    <p className="pf-muted">{t("იტვირთება…", "Loading…")}</p>
                  ) : upcomingHistory.length === 0 ? (
                    <p className="pf-muted">{t("მომავალი რეგისტრაცია არ გაქვს.", "You have no upcoming registrations.")}</p>
                  ) : (
                    <div className="pf-mini-list">
                      {upcomingHistory.slice(0, 4).map((item) => (
                        <Link key={item.id} to={`/announcements/${item.id}`} className="pf-mini-item">
                          <span className="dot" />
                          <span className="copy">
                            <b>{item.title}</b>
                            <small>{item.centerName}{item.startDate ? ` · ${fmtDate(item.startDate)}` : ""}</small>
                          </span>
                          {item.points > 0 && <span className="pts">+{item.points}</span>}
                        </Link>
                      ))}
                    </div>
                  )}
                  <button type="button" className="btn btn-ghost btn-sm pf-progress-link" onClick={() => goSection("history")}>
                    {t("სრული ისტორია", "Full history")}
                  </button>
                </div>
              </div>
            </div>
          )}

          {section === "history" && isDoctor && (
            historyLoading ? (
              <div className="pf-panel"><p className="pf-muted">{t("იტვირთება…", "Loading…")}</p></div>
            ) : history.length === 0 ? (
              <EmptyState
                icon={<Clock size={42} sw={1.6} />}
                title={t("ისტორია ცარიელია", "No history yet")}
                text={t("ტრენინგებზე დარეგისტრირების შემდეგ აქ გამოჩნდება.", "Registrations appear here after you join trainings.")}
                action={<Link to="/" className="btn btn-primary btn-sm">{t("ტრენინგების ნახვა", "Browse trainings")}</Link>}
              />
            ) : (
            <div className="pf-panel">
                <div className="pf-stack">
                  {([
                    { key: "upcoming" as const, label: t("მომავალი", "Upcoming"), items: upcomingHistory },
                    { key: "past" as const, label: t("გასული", "Past"), items: pastHistory },
                  ]).map((group) => (
                    group.items.length > 0 ? (
                      <div key={group.key}>
                        <div className="pf-group-label">{group.label} · {group.items.length}</div>
                        <div className="pf-history">
                          {group.items.map((item) => {
                            const online = item.format === "ონლაინ";
                            const place = online ? t("ონლაინ", "Online") : (item.city || item.format || "");
                            return (
                              <Link key={item.id} to={`/announcements/${item.id}`} className="pf-history-item">
                                <div className="pf-history-date">
                                  <Calendar size={15} />
                                  <span>{item.startDate ? fmtDate(item.startDate) : t("თარიღი არ არის", "No date")}</span>
                                </div>
                                <div className="pf-history-copy">
                                  <b>{item.title}</b>
                                  <small>
                                    {item.centerName}
                                    {place ? ` · ${place}` : ""}
                                    {(item.type || item.category) ? ` · ${item.type || item.category}` : ""}
                                  </small>
                                </div>
                                <div className="pf-history-side">
                                  {item.points > 0 && <span className="plus">+{item.points}</span>}
                                  <span className={`pf-pill ${group.key === "upcoming" ? "ok" : "muted"}`}>
                                    {group.key === "upcoming" ? t("მომავალი", "Upcoming") : t("გასული", "Past")}
                                  </span>
                                </div>
                              </Link>
                            );
                          })}
                        </div>
                      </div>
                    ) : null
                  ))}
                  <Link to="/?mine=1" className="pf-text-link">
                    {t("ყველას ნახვა ფიდში →", "View all in feed →")}
                  </Link>
                </div>
            </div>
            )
          )}

          {section === "overview" && isCenter && (
            <div className="pf-stack">
              <div className="pf-stat-grid">
                <div className="pf-stat">
                  <span className="ic" style={{ background: "var(--teal-soft)", color: "var(--teal)" }}><Cap size={16} /></span>
                  <div>
                    <div className="k">{t("გამოქვეყნებული", "Published")}</div>
                    <div className="v">{profile.announcementsPublished}</div>
                  </div>
                </div>
                <div className="pf-stat">
                  <span className="ic" style={{ background: "var(--warning-soft)", color: "var(--warning)" }}><Doc size={16} sw={2} /></span>
                  <div>
                    <div className="k">{t("განხილვაში", "Pending")}</div>
                    <div className="v">{profile.announcementsPending}</div>
                  </div>
                </div>
                <div className="pf-stat">
                  <span className="ic" style={{ background: "var(--brand-soft)", color: "var(--brand)" }}><Users size={16} /></span>
                  <div>
                    <div className="k">followers</div>
                    <div className="v">{profile.followersCount ?? 0}</div>
                  </div>
                </div>
              </div>
              <div className="pf-panel">
                <div className="pf-panel-head">
                  <h3>{t("სწრაფი მოქმედებები", "Quick actions")}</h3>
                  <p>{t("მართე პოსტები და ნახე საჯარო გვერდები.", "Manage posts and open public pages.")}</p>
                </div>
                <div className="pf-quick">
                  <button type="button" className="btn btn-primary" onClick={() => goSection("posts")}>
                    {t("ჩემი პოსტები", "My posts")}
                  </button>
                  <Link to="/" className="btn btn-ghost">{t("ტრენინგები", "Trainings")}</Link>
                  <Link to={`/centers/${profile.userId}`} className="btn btn-ghost">{t("საჯარო პროფილი", "Public profile")}</Link>
                  {CHAT_ENABLED && (
                    <Link to="/chat" className="btn btn-ghost">{t("შეტყობინებები", "Messages")}</Link>
                  )}
                </div>
                <p className="pf-muted" style={{ marginTop: 16 }}>
                  <button type="button" className="btn btn-text btn-sm" onClick={() => goSection("network", "followers")}>
                    followers: <b>{profile.followersCount ?? 0}</b>
                  </button>
                  {" · "}
                  <button type="button" className="btn btn-text btn-sm" onClick={() => goSection("network", "following")}>
                    following: <b>{profile.followingCount ?? 0}</b>
                  </button>
                </p>
              </div>
            </div>
          )}

          {section === "posts" && isCenter && (
            <div className="pf-stack">
              <div className="pf-toolbar">
                <p>{t("შენი ტრენინგების პოსტები — მონახაზები, განხილვა და გამოქვეყნებულები.", "Your training posts — drafts, reviews and published.")}</p>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setAddOpen(true)}>
                  <Cap size={15} /> {t("ტრენინგის დამატება", "Add training")}
                </button>
              </div>

              {postsLoading ? (
                <div className="pf-panel pf-muted">{t("იტვირთება…", "Loading…")}</div>
              ) : posts.length === 0 ? (
                <EmptyState
                  icon={<Cap size={42} sw={1.6} />}
                  title={t("ჯერ არ გაქვს პოსტი", "No posts yet")}
                  text={t("დაამატე ტრენინგი და აქ გამოჩნდება მონაწილეების მართვა.", "Add a training to manage participants here.")}
                  action={
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => setAddOpen(true)}>
                      {t("ტრენინგის დამატება", "Add training")}
                    </button>
                  }
                />
              ) : (
                <div className="pf-posts">
                  {posts.map((p) => (
                    <PostTranslate key={p.id} title={p.title} body={(p.description || p.shortDescription || "").trim()}>
                      {({ title, body, note, canTranslate, translateBusy, showTranslated, toggleTranslate }) => (
                        <article className="pf-post">
                          {p.imageUrl && (
                            <div className="pf-post-media">
                              <img src={p.imageUrl} alt="" />
                            </div>
                          )}
                          <div className="pf-post-body">
                            <div className="pf-post-top">
                              <div>
                                <div className="pf-post-title-row">
                                  <h3>{title}</h3>
                                  <span className={`admin-badge ${postStatusClass(p.status)}`}>{postStatusLabel(p.status)}</span>
                                </div>
                                <div className="pf-post-meta">
                                  {p.category && <span>{p.category}</span>}
                                  {p.startDate && (
                                    <span><Calendar size={12} /> {fmtDate(p.startDate)}</span>
                                  )}
                                  {(p.city || p.format === "ონლაინ") && (
                                    <span><Pin size={12} /> {p.format === "ონლაინ" ? t("ონლაინ", "Online") : p.city}</span>
                                  )}
                                  <span>
                                    <Users size={12} /> {p.interestedCount}
                                    {typeof p.seats === "number" && p.seats > 0 ? ` / ${p.seats}` : ""} {t("რეგისტრაცია", "registered")}
                                  </span>
                                  {p.points > 0 && <span>{p.points} {t("ქულა", "pts")}</span>}
                                  {typeof p.price === "number" && (
                                    <span>{p.price > 0 ? `${p.price} ₾` : t("უფასო", "Free")}</span>
                                  )}
                                </div>
                              </div>
                              <div className="social-post-more-wrap">
                                <PostMenu
                                  className="social-post-more"
                                  deleteBusy={deleteBusyId === p.id}
                                  translateBusy={translateBusy}
                                  showOriginal={showTranslated}
                                  onTranslate={canTranslate ? toggleTranslate : undefined}
                                  onCopyLink={() => void copyPostLink(p.title, p.id)}
                                  onEdit={() => setEditId(p.id)}
                                  onManage={() => setManageId(p.id)}
                                  onDelete={() => void deletePost(p.id)}
                                />
                              </div>
                            </div>
                            {body && <p className="pf-post-desc">{body}</p>}
                            {note}
                            {p.paymentLink && (
                              <a href={p.paymentLink} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
                                {t("რეგისტრაციის ლინკი", "Registration link")}
                              </a>
                            )}
                          </div>
                        </article>
                      )}
                    </PostTranslate>
                  ))}
                </div>
              )}
            </div>
          )}

          {section === "admin" && isAdmin && (
            <div className="pf-panel pf-admin">
              <div className="pf-admin-ic"><Shield size={26} /></div>
              <h3>{t("ადმინისტრატორი", "Administrator")}</h3>
              <p>{t("შეგიძლია დაამტკიცო მომხმარებლები და განცხადებები ადმინ პანელიდან.", "Approve users and announcements from the admin panel.")}</p>
              <Link to="/" className="btn btn-primary">{t("ადმინ პანელი", "Admin Panel")}</Link>
            </div>
          )}

          {section === "network" && (isDoctor || isCenter) && (
            <div className="pf-stack">
              <div className="dir-chips" role="tablist" aria-label={t("კავშირები", "Connections")}>
                <button
                  type="button"
                  className={followTab === "followers" ? "on" : ""}
                  onClick={() => setFollowTab("followers")}
                >
                  followers · {followers.length}
                </button>
                <button
                  type="button"
                  className={followTab === "following" ? "on" : ""}
                  onClick={() => setFollowTab("following")}
                >
                  following · {following.length}
                </button>
              </div>
              <div className="pf-panel">
                {followLoading ? (
                  <p className="pf-muted">{t("იტვირთება…", "Loading…")}</p>
                ) : (followTab === "followers" ? followers : following).length === 0 ? (
                  <p className="pf-muted">
                    {followTab === "followers"
                      ? t("ჯერ არავინ გაფოლოვებს.", "No one follows you yet.")
                      : t("ჯერ არავის აფოლოვებ.", "You are not following anyone yet.")}
                  </p>
                ) : (
                  <div className="follow-list">
                    {(followTab === "followers" ? followers : following).map((p) => (
                      <Link key={p.userId} to={publicProfilePath(p.userId, p.role)} className="follow-list-item">
                        <span className="dir-av" style={{ background: "var(--brand-soft)", color: "var(--brand)", overflow: "hidden" }}>
                          {p.profilePhotoUrl
                            ? <img src={p.profilePhotoUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                            : p.displayName.slice(0, 2)}
                        </span>
                        <span>
                          <strong>{p.displayName}</strong>
                          <em>
                            {p.role === "TrainingCenter"
                              ? t("ტრენინგ ცენტრი", "Training center")
                              : (p.specialty || t("ექიმი", "Doctor"))}
                            {p.city ? ` · ${p.city}` : ""}
                          </em>
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {section === "account" && (
            <div className="pf-account">
              <div className="pf-panel">
                <div className="pf-panel-head">
                  <h3>{t("ანგარიშის დეტალები", "Account details")}</h3>
                  <p>{t("შესვლის მონაცემები და სტატუსი.", "Sign-in details and status.")}</p>
                </div>
                <div className="pf-account-rows">
                  <div>
                    <span><Mail size={14} /> {t("ელფოსტა", "Email")}</span>
                    <b>{profile.email}</b>
                  </div>
                  <div>
                    <span>{t("როლი", "Role")}</span>
                    <b>{roleLabel}</b>
                  </div>
                  <div>
                    <span>{t("სტატუსი", "Status")}</span>
                    <b className={`pf-status-text pf-status-text--${statusTone}`}>{statusLabel}</b>
                  </div>
                  {profile.rejectionReason && (status === "Rejected" || status === "Suspended") && (
                    <div className="pf-reason">
                      <b>{t("მიზეზი", "Reason")}:</b> {profile.rejectionReason}
                    </div>
                  )}
                  {user?.userId && (
                    <div>
                      <span>{t("ID", "ID")}</span>
                      <b className="mono">{profile.userId.slice(0, 8)}…</b>
                    </div>
                  )}
                </div>
              </div>

              <form className="pf-panel" onSubmit={submitPassword}>
                <div className="pf-panel-head">
                  <h3>{t("პაროლის შეცვლა", "Change password")}</h3>
                  <p>{t("შეიყვანე მიმდინარე პაროლი და ახალი პაროლი.", "Enter your current password and a new password.")}</p>
                </div>
                {passwordError && <div className="auth-error">{passwordError}</div>}
                {passwordSuccess && <div className="admin-success">{passwordSuccess}</div>}
                <div className="field">
                  <label>{t("მიმდინარე პაროლი", "Current password")}</label>
                  <input
                    className="control"
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    required
                    autoComplete="current-password"
                  />
                </div>
                <div className="field">
                  <label>{t("ახალი პაროლი", "New password")}</label>
                  <input
                    className="control"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    minLength={6}
                    autoComplete="new-password"
                  />
                </div>
                <div className="field">
                  <label>{t("გაიმეორე ახალი პაროლი", "Confirm new password")}</label>
                  <input
                    className="control"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    minLength={6}
                    autoComplete="new-password"
                  />
                </div>
                <button className="btn btn-primary" type="submit" disabled={passwordBusy}>
                  {passwordBusy ? "…" : t("პაროლის შეცვლა", "Change password")}
                </button>
              </form>
            </div>
          )}
        </section>
      </div>

      {isCenter && addOpen && (
        <AddTrainingModal
          onClose={() => setAddOpen(false)}
          onSaved={() => {
            setAddOpen(false);
            void loadPosts();
            void load();
          }}
        />
      )}
      {isCenter && editPost && (
        <AddTrainingModal
          initial={editPost}
          onClose={() => setEditId(null)}
          onSaved={() => {
            setEditId(null);
            void loadPosts();
            void load();
          }}
        />
      )}
      {isCenter && managePost && (
        <ManageTrainingModal
          training={{
            id: managePost.id,
            title: managePost.title,
            status: managePost.status || "Published",
            interestedCount: managePost.interestedCount,
            points: managePost.points,
            startDate: managePost.startDate,
          }}
          onClose={() => setManageId(null)}
          onChanged={() => {
            void loadPosts();
            void load();
          }}
          onEdit={() => {
            setManageId(null);
            setEditId(managePost.id);
          }}
        />
      )}
    </div>
  );
}
