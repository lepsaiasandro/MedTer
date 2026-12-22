import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import api from "../api";
import { useAuth } from "../auth";
import { usePrefs } from "../i18n";
import { Calendar, Pin, Search, Check, Bookmark, Cap, X, Home, Heart, Users, UserPlus } from "../components/icons";
import ShareMenu from "../components/ShareMenu";
import PostMenu from "../components/PostMenu";
import EmptyState from "../components/EmptyState";
import { useSponsoredCreatives } from "../components/LinearAdBanner";
import SponsoredEventCard from "../components/SponsoredEventCard";
import EventDetailModal from "../components/EventDetailModal";
import ExpandableText from "../components/ExpandableText";
import PostTranslate, { copyPostLink } from "../components/PostTranslate";
import AddTrainingModal from "../components/AddTrainingModal";
import ManageTrainingModal from "../components/ManageTrainingModal";
import { FilterBar, FilterSelect, FilterChips, ResultMeta, type FilterChip } from "../components/FilterBar";
import { SpecChips, splitCategories } from "../components/CatalogSelect";
import { matchesSearch } from "../lib/search";
import { pickCardBanner } from "../lib/cardBanners";
import { parsePostId, postPath, postShareUrl } from "../lib/postLink";

interface Announcement {
  id: number;
  title: string;
  type?: string;
  category?: string;
  format?: string;
  shortDescription?: string;
  description?: string;
  city?: string;
  meetingAccess?: string;
  paymentLink?: string;
  duration?: string;
  language?: string;
  points: number;
  price: number;
  seats?: number;
  imageUrl?: string;
  startDate?: string;
  registrationDeadline?: string;
  centerUserId?: string;
  centerName: string;
  interestedCount: number;
  isInterested: boolean;
  isFavorite: boolean;
  hasGroupChat?: boolean;
  createdAt?: string;
  likeCount?: number;
  isLiked?: boolean;
  status?: string;
}

interface InterestResponse {
  meetingAccess?: string;
  city?: string;
  format?: string;
}

const MONTHS_KA = ["იანვარი", "თებერვალი", "მარტი", "აპრილი", "მაისი", "ივნისი", "ივლისი", "აგვისტო", "სექტემბერი", "ოქტომბერი", "ნოემბერი", "დეკემბერი"];
const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTHS_SHORT_KA = ["იან", "თებ", "მარ", "აპრ", "მაი", "ივნ", "ივლ", "აგვ", "სექ", "ოქტ", "ნოე", "დეკ"];
const MONTHS_SHORT_EN = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

type Flash = {
  kind: "ok" | "err";
  text: string;
  actionMine?: boolean;
  meetingAccess?: string;
  meetingCity?: string;
  meetingFormat?: string;
};

type WhenFilter = "upcoming" | "week" | "month" | "past" | "all";

const isHttpUrl = (value: string) => /^https?:\/\//i.test(value.trim());

function clock12(d: Date) {
  const h24 = d.getHours();
  const period = h24 >= 12 ? "PM" : "AM";
  let h = h24 % 12;
  if (h === 0) h = 12;
  return `${h}:${String(d.getMinutes()).padStart(2, "0")} ${period}`;
}

function dayKey(iso?: string) {
  if (!iso) return "nodate";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "nodate";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function matchesWhen(iso: string | undefined, when: WhenFilter) {
  if (when === "all") return true;
  if (!iso) return when === "upcoming" || when === "week" || when === "month";
  const t = new Date(iso).getTime();
  if (isNaN(t)) return when !== "past";
  const today = startOfDay(new Date());
  if (when === "past") return t < today;
  if (when === "upcoming") return t >= today;
  if (when === "week") {
    const end = today + 7 * 24 * 60 * 60 * 1000;
    return t >= today && t < end;
  }
  if (when === "month") {
    const end = today + 30 * 24 * 60 * 60 * 1000;
    return t >= today && t < end;
  }
  return true;
}

export default function Announcements() {
  return <AnnouncementsFeed />;
}

function AnnouncementsFeed() {
  const { user } = useAuth();
  const { t, lang } = usePrefs();
  const navigate = useNavigate();
  const { id: routePostParam } = useParams();
  const routePostId = parsePostId(routePostParam);
  const [searchParams, setSearchParams] = useSearchParams();
  const isGuest = !user;
  const isDoctor = user?.role === "Doctor";
  const isCenter = user?.role === "TrainingCenter";
  const askLogin = () => window.dispatchEvent(new Event("medter:open-login"));
  const mineTab = (isDoctor || isCenter) && searchParams.get("mine") === "1";
  const justRegistered = searchParams.get("welcome") === "1";
  const sponsored = useSponsoredCreatives("trainings");
  const [railAdIndex, setRailAdIndex] = useState(0);

  const [items, setItems] = useState<Announcement[]>([]);
  const [mineItems, setMineItems] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalId, setModalId] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [flash, setFlash] = useState<Flash | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [manageId, setManageId] = useState<number | null>(null);
  const [deleteBusyId, setDeleteBusyId] = useState<number | null>(null);
  const missingPostRef = useRef<number | null>(null);

  const feedPath = isGuest || user?.role === "Admin" ? "/announcements" : "/";

  const feedSearch = () => {
    const next = new URLSearchParams(searchParams);
    next.delete("a");
    const q = next.toString();
    return q ? `?${q}` : "";
  };

  const openPost = (id: number) => {
    navigate({ pathname: postPath(id), search: feedSearch() });
  };

  const closePost = () => {
    setModalId(null);
    if (routePostId) navigate({ pathname: feedPath, search: feedSearch() });
  };

  const isOwnPost = (a: Announcement) => {
    if (!isCenter || !user?.userId) return false;
    // "My listings" is always the center's own posts; on the public feed match by owner id.
    if (mineTab) return true;
    return a.centerUserId === user.userId;
  };

  const deleteOwnPost = async (id: number) => {
    if (!confirm(t("წაიშალოს ეს ტრენინგი?", "Delete this training?"))) return;
    setDeleteBusyId(id);
    try {
      await api.delete(`/announcements/${id}`);
      if (manageId === id) setManageId(null);
      if (editId === id) setEditId(null);
      if (modalId === id) closePost();
      await load({ soft: true });
    } catch {
      setFlash({ kind: "err", text: t("წაშლა ვერ მოხერხდა", "Delete failed") });
    } finally {
      setDeleteBusyId(null);
    }
  };

  const [search, setSearch] = useState(() => searchParams.get("q") ?? "");
  const [category, setCategory] = useState(() => searchParams.get("cat") ?? "");
  const [format, setFormat] = useState(() => searchParams.get("format") ?? "");
  const [city, setCity] = useState(() => searchParams.get("city") ?? "");
  const [sort, setSort] = useState(() => searchParams.get("sort") || "date");
  const [when, setWhen] = useState<WhenFilter>(() => {
    const w = searchParams.get("when");
    if (w === "week" || w === "month" || w === "past" || w === "upcoming") return w;
    return "all";
  });
  const [savedOnly, setSavedOnly] = useState(() => searchParams.get("saved") === "1" || searchParams.get("fav") === "1");

  useEffect(() => {
    setSearch(searchParams.get("q") ?? "");
  }, [searchParams]);

  const fmtDate = (iso?: string) => {
    if (!iso) return "";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    const m = (lang === "en" ? MONTHS_EN : MONTHS_KA)[d.getMonth()];
    return `${d.getDate()} ${m}, ${d.getFullYear()}`;
  };

  const fmtDateTime = (iso?: string) => {
    if (!iso) return "";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    return `${fmtDate(iso)} · ${clock12(d)}`;
  };

  const fmtTime = (iso?: string) => {
    if (!iso) return "";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    return clock12(d);
  };

  const dateParts = (iso?: string) => {
    if (!iso) return null;
    const d = new Date(iso);
    if (isNaN(d.getTime())) return null;
    return {
      day: d.getDate(),
      month: (lang === "en" ? MONTHS_SHORT_EN : MONTHS_SHORT_KA)[d.getMonth()],
      weekday: d.toLocaleDateString(lang === "en" ? "en-GB" : "ka-GE", { weekday: "long" }),
      year: d.getFullYear(),
    };
  };

  const findAnnouncement = (id: number) =>
    mineItems.find((x) => x.id === id) ?? items.find((x) => x.id === id);

  const modalAnnouncement = modalId != null ? findAnnouncement(modalId) : null;

  const loadBrowse = () =>
    api.get<Announcement[]>("/announcements")
      .then((r) => setItems(r.data))
      .catch(() => setItems([]));

  const loadMine = () =>
    isDoctor
      ? api.get<Announcement[]>("/announcements/my-registrations")
          .then((r) => setMineItems(r.data))
          .catch(() => setMineItems([]))
      : isCenter
        ? api.get<Announcement[]>("/announcements/mine")
            .then((r) => setMineItems(r.data))
            .catch(() => setMineItems([]))
        : Promise.resolve();

  const load = async (opts?: { soft?: boolean }) => {
    if (!opts?.soft) setLoading(true);
    try {
      await Promise.all([loadBrowse(), loadMine()]);
    } finally {
      if (!opts?.soft) setLoading(false);
    }
  };

  useEffect(() => { load(); }, [isDoctor, isCenter]);

  useEffect(() => {
    if (loading) return;
    const aParam = searchParams.get("a");
    const manageParam = searchParams.get("manage");
    const aId = aParam ? Number(aParam) : NaN;
    const manageOpenId = manageParam ? Number(manageParam) : NaN;

    if (Number.isFinite(manageOpenId) && manageOpenId > 0) {
      const found = findAnnouncement(manageOpenId);
      if (!found) return;
      setManageId(manageOpenId);
      const next = new URLSearchParams(searchParams);
      next.delete("manage");
      next.delete("a");
      if (!next.has("mine") && (isCenter || isDoctor)) next.set("mine", "1");
      setSearchParams(next, { replace: true });
      return;
    }

    if (routePostParam && !routePostId) {
      navigate({ pathname: feedPath, search: feedSearch() }, { replace: true });
      return;
    }

    if (routePostId) {
      const found = findAnnouncement(routePostId);
      if (!found) {
        setModalId(null);
        if (missingPostRef.current !== routePostId) {
          missingPostRef.current = routePostId;
          setFlash({ kind: "err", text: t("პოსტი ვერ მოიძებნა", "Post not found") });
        }
        return;
      }
      missingPostRef.current = null;
      setModalId(routePostId);
      return;
    }

    if (Number.isFinite(aId) && aId > 0) {
      navigate({ pathname: postPath(aId), search: feedSearch() }, { replace: true });
      return;
    }

    setModalId(null);
  }, [loading, items, mineItems, searchParams, isCenter, isDoctor, routePostId, routePostParam]);

  useEffect(() => {
    if (sponsored.length <= 1) return;
    const timer = window.setInterval(() => {
      setRailAdIndex((i) => (i + 1) % sponsored.length);
    }, 7000);
    return () => window.clearInterval(timer);
  }, [sponsored.length]);

  useEffect(() => {
    if (!justRegistered) return;
    setFlash({
      kind: "ok",
      text: t(
        "ანგარიში შექმნილია — შეგიძლია ტრენინგების დათვალიერება და რეგისტრაცია.",
        "Account created — you can browse trainings and register."
      ),
    });
    const next = new URLSearchParams(searchParams);
    next.delete("welcome");
    setSearchParams(next, { replace: true });
  }, [justRegistered]);

  useEffect(() => {
    if (!flash) return;
    const id = window.setTimeout(() => setFlash(null), 6500);
    return () => window.clearTimeout(id);
  }, [flash]);

  useEffect(() => {
    if (modalId == null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closePost();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalId]);

  const writeFilterParams = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, val] of Object.entries(patch)) {
      const drop =
        val === null ||
        val === "" ||
        (key === "sort" && val === "date") ||
        (key === "when" && val === "all") ||
        ((key === "saved" || key === "fav") && val !== "1");
      if (drop) next.delete(key);
      else next.set(key, val);
    }
    next.delete("fav");
    setSearchParams(next, { replace: true });
  };

  const setSearchQ = (v: string) => {
    setSearch(v);
    writeFilterParams({ q: v.trim() || null });
  };
  const setCategoryQ = (v: string) => { setCategory(v); writeFilterParams({ cat: v || null }); };
  const setFormatQ = (v: string) => { setFormat(v); writeFilterParams({ format: v || null }); };
  const setCityQ = (v: string) => { setCity(v); writeFilterParams({ city: v || null }); };
  const setSortQ = (v: string) => { setSort(v); writeFilterParams({ sort: v }); };
  const setWhenQ = (v: WhenFilter) => { setWhen(v); writeFilterParams({ when: v }); };
  const setSavedOnlyQ = (v: boolean) => { setSavedOnly(v); writeFilterParams({ saved: v ? "1" : null }); };

  const setTab = (mine: boolean) => {
    setModalId(null);
    const next = new URLSearchParams(searchParams);
    next.delete("a");
    if (mine) next.set("mine", "1");
    else next.delete("mine");
    const q = next.toString();
    if (routePostId) navigate({ pathname: feedPath, search: q ? `?${q}` : "" });
    else setSearchParams(next);
  };

  const patchLists = (id: number, patch: Partial<Announcement>) => {
    const apply = (list: Announcement[]) => list.map((a) => (a.id === id ? { ...a, ...patch } : a));
    setItems((prev) => apply(prev));
    setMineItems((prev) => apply(prev));
  };

  /** Location only — meeting (Zoom etc.) links are no longer shown; use registration link instead. */
  const renderMeetingAccess = (a: Pick<Announcement, "meetingAccess" | "city">) => {
    const access = (a.meetingAccess || "").trim();
    if (access && isHttpUrl(access)) return null;
    const fallback = access || a.city;
    if (!fallback) return null;
    return (
      <div className="meeting-access">
        <Pin size={15} />
        <div>
          <span>{t("ლოკაცია", "Location")}</span>
          <b>{fallback}</b>
        </div>
      </div>
    );
  };

  const openRegistrationLink = (a: Announcement) => {
    const link = (a.paymentLink || "").trim();
    if (link && isHttpUrl(link)) {
      window.open(link, "_blank", "noopener,noreferrer");
      return true;
    }
    return false;
  };

  const registerForTraining = async (a: Announcement) => {
    if (busyId === a.id) return;
    openRegistrationLink(a);
    if (a.isInterested) return;

    setBusyId(a.id);
    const nextCount = a.interestedCount + 1;
    patchLists(a.id, { isInterested: true, interestedCount: nextCount });

    try {
      const res = await api.post<InterestResponse>(`/announcements/${a.id}/interest`);
      const merged: Partial<Announcement> = {
        isInterested: true,
        interestedCount: nextCount,
        meetingAccess: res.data.meetingAccess ?? a.meetingAccess,
        city: res.data.city ?? a.city,
        format: res.data.format ?? a.format,
      };
      patchLists(a.id, merged);
      const updated = { ...a, ...merged, isInterested: true, interestedCount: nextCount };
      setMineItems((prev) => {
        if (prev.some((x) => x.id === a.id)) {
          return prev.map((x) => (x.id === a.id ? updated : x));
        }
        return [updated, ...prev];
      });
      setFlash({
        kind: "ok",
        text: t(`დარეგისტრირდი: ${a.title}`, `Registered: ${a.title}`),
        actionMine: true,
        meetingAccess: res.data.meetingAccess,
        meetingCity: res.data.city ?? a.city,
        meetingFormat: res.data.format ?? a.format,
      });
      void load({ soft: true });
    } catch {
      patchLists(a.id, { isInterested: a.isInterested, interestedCount: a.interestedCount });
      setFlash({
        kind: "err",
        text: t("რეგისტრაცია ვერ მოხერხდა. სცადე თავიდან.", "Registration failed. Please try again."),
      });
    } finally {
      setBusyId(null);
    }
  };

  const toggleSaved = async (a: Announcement) => {
    const next = !a.isFavorite;
    patchLists(a.id, { isFavorite: next });
    try {
      if (a.isFavorite) await api.delete(`/announcements/${a.id}/favorite`);
      else await api.post(`/announcements/${a.id}/favorite`);
    } catch {
      patchLists(a.id, { isFavorite: a.isFavorite });
    }
  };

  const toggleLike = async (a: Announcement) => {
    const next = !a.isLiked;
    const nextCount = Math.max(0, (a.likeCount ?? 0) + (next ? 1 : -1));
    patchLists(a.id, { isLiked: next, likeCount: nextCount });
    try {
      if (a.isLiked) await api.delete(`/announcements/${a.id}/like`);
      else await api.post(`/announcements/${a.id}/like`);
    } catch {
      patchLists(a.id, { isLiked: a.isLiked, likeCount: a.likeCount });
    }
  };

  const stopCard = (e: React.MouseEvent | React.KeyboardEvent) => {
    e.stopPropagation();
  };

  const registeredCount = mineItems.length;
  const savedCount = items.filter((a) => a.isFavorite).length;
  const railSpotlight = useMemo(() => {
    const today = startOfDay(new Date());
    return [...items]
      .filter((a) => !a.startDate || new Date(a.startDate).getTime() >= today)
      .sort((a, b) => (b.interestedCount - a.interestedCount) || (b.likeCount ?? 0) - (a.likeCount ?? 0))
      .slice(0, 4);
  }, [items]);
  const railCategories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of items) {
      for (const cat of splitCategories(a.category)) {
        counts.set(cat, (counts.get(cat) || 0) + 1);
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [items]);
  const source = mineTab ? mineItems : items;

  const categories = useMemo(() => [...new Set(source.flatMap((a) => splitCategories(a.category)))], [source]);
  const cities = useMemo(() => [...new Set(source.map((a) => a.city).filter(Boolean))] as string[], [source]);

  const visible = useMemo(() => {
    let list = source.filter((a) => {
      if (!matchesSearch(search, [a.title, a.centerName, a.category, a.city, a.shortDescription, a.description, a.type, a.format])) {
        return false;
      }
      if (category && !splitCategories(a.category).includes(category)) return false;
      if (format && a.format !== format) return false;
      if (city && a.city !== city) return false;
      if (!mineTab && savedOnly && !a.isFavorite) return false;
      if (!mineTab && !matchesWhen(a.startDate, when)) return false;
      return true;
    });
    if (sort === "points") list = [...list].sort((a, b) => b.points - a.points);
    else if (sort === "interested") list = [...list].sort((a, b) => b.interestedCount - a.interestedCount);
    else if (sort === "likes") list = [...list].sort((a, b) => (b.likeCount ?? 0) - (a.likeCount ?? 0) || b.id - a.id);
    else if (when === "past") {
      list = [...list].sort((a, b) => new Date(b.startDate ?? 0).getTime() - new Date(a.startDate ?? 0).getTime() || b.id - a.id);
    } else if (when === "all") {
      const today = startOfDay(new Date());
      list = [...list].sort((a, b) => {
        const at = a.startDate ? new Date(a.startDate).getTime() : Number.POSITIVE_INFINITY;
        const bt = b.startDate ? new Date(b.startDate).getTime() : Number.POSITIVE_INFINITY;
        const aPast = at < today;
        const bPast = bt < today;
        if (aPast !== bPast) return aPast ? 1 : -1;
        if (aPast) return bt - at || b.id - a.id;
        return at - bt || b.id - a.id;
      });
    } else {
      list = [...list].sort((a, b) => new Date(a.startDate ?? Number.MAX_SAFE_INTEGER).getTime() - new Date(b.startDate ?? Number.MAX_SAFE_INTEGER).getTime() || b.id - a.id);
    }
    return list;
  }, [source, search, category, format, city, savedOnly, sort, when, mineTab]);

  const grouped = useMemo(() => {
    const map = new Map<string, Announcement[]>();
    for (const a of visible) {
      const key = dayKey(a.startDate);
      const bucket = map.get(key);
      if (bucket) bucket.push(a);
      else map.set(key, [a]);
    }
    return [...map.entries()];
  }, [visible]);

  const hasFilters = Boolean(search || category || format || city || when !== "all");

  const clearFilters = () => {
    setSearch(""); setCategory(""); setFormat(""); setCity(""); setWhen("all");
    writeFilterParams({ q: null, cat: null, format: null, city: null, when: null });
  };

  const whenLabel = (w: WhenFilter) => {
    if (w === "week") return t("ამ კვირაში", "This week");
    if (w === "month") return t("ამ თვეში", "This month");
    if (w === "past") return t("გასული", "Past");
    if (w === "all") return t("ყველა", "All");
    return t("მომავალი", "Upcoming");
  };

  const activeChips: FilterChip[] = [
    search ? { id: "q", label: `\u201C${search.trim()}\u201D`, onClear: () => setSearchQ("") } : null,
    when !== "all" ? { id: "when", label: whenLabel(when), onClear: () => setWhenQ("all") } : null,
    category ? { id: "cat", label: category, onClear: () => setCategoryQ("") } : null,
    format ? {
      id: "format",
      label: format === "ონლაინ" ? t("ონლაინ", "Online") : t("დასწრებით", "In person"),
      onClear: () => setFormatQ(""),
    } : null,
    city ? { id: "city", label: city, onClear: () => setCityQ("") } : null,
    savedOnly && !mineTab ? { id: "saved", label: t("შენახული", "Saved"), onClear: () => setSavedOnlyQ(false) } : null,
  ].filter(Boolean) as FilterChip[];

  const placeLabel = (a: Announcement) => {
    const online = a.format === "ონლაინ";
    return online ? t("ონლაინ", "Online") : (a.city || t("დასწრებით", "In person"));
  };

  let feedIndex = 0;

  return (
    <div className="social-feed">
      <aside className="social-nav">
        <button type="button" className={!mineTab && !savedOnly ? "on" : ""} onClick={() => { setTab(false); setSavedOnlyQ(false); }}>
          <Home size={16} /> {t("მთავარი", "Home")}
        </button>
        <Link to="/centers"><Users size={16} /> {t("ცენტრები", "Centers")}</Link>
        {isDoctor && (
          <button type="button" className={mineTab ? "on" : ""} onClick={() => { setSavedOnlyQ(false); setTab(true); }}>
            <Cap size={16} /> {t("ჩემი ტრენინგები", "My trainings")}
            <em>{registeredCount}</em>
          </button>
        )}
        {isCenter && (
          <button type="button" className={mineTab ? "on" : ""} onClick={() => { setSavedOnlyQ(false); setTab(true); }}>
            <Cap size={16} /> {t("ჩემი განცხადებები", "My listings")}
            <em>{registeredCount}</em>
          </button>
        )}
        {isDoctor && (
          <button type="button" className={!mineTab && savedOnly ? "on" : ""} onClick={() => { setTab(false); setSavedOnlyQ(true); }}>
            <Bookmark size={16} /> {t("შენახული", "Saved")}
            <em>{savedCount}</em>
          </button>
        )}
        {isGuest && (
          <Link to="/register" className="social-nav-cta">
            <Cap size={16} /> {t("რეგისტრაცია", "Register")}
          </Link>
        )}
      </aside>

      <div className="social-main">
        {isGuest && (
          <div className="guest-feed-banner">
            <div>
              <strong>{t("ტრენინგები სტუმრად", "Browse as a guest")}</strong>
              <p>{t("დეტალების ნახვა უფასოა. რეგისტრაციისთვის შექმენი ანგარიში.", "Viewing details is free. Create an account to register.")}</p>
            </div>
            <div className="guest-feed-banner-actions">
              <Link className="btn btn-primary btn-sm" to="/register">{t("რეგისტრაცია", "Register")}</Link>
              <Link className="btn btn-ghost btn-sm" to="/login">{t("შესვლა", "Sign in")}</Link>
            </div>
          </div>
        )}
        {flash && (
          <div className={`train-flash train-flash--${flash.kind}`} role="status">
            <div className="train-flash-icon">
              {flash.kind === "ok" ? <Check size={16} /> : <X size={16} />}
            </div>
            <div className="train-flash-body">
              <p>{flash.text}</p>
              {flash.kind === "ok" && renderMeetingAccess({
                meetingAccess: flash.meetingAccess,
                city: flash.meetingCity,
              })}
              {flash.actionMine && isDoctor && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTab(true)}>
                  {t("ჩემი ტრენინგები", "My trainings")}
                </button>
              )}
            </div>
            <button type="button" className="act" aria-label="Close" onClick={() => setFlash(null)}>
              <X size={16} />
            </button>
          </div>
        )}

        {isCenter && (
          <div className="social-compose" style={{ alignItems: "center" }}>
            <span className="dir-av social-me">{(user?.displayName || "?").charAt(0)}</span>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <div>
                <strong style={{ color: "var(--text)", display: "block", marginBottom: 2 }}>{t("ახალი ტრენინგი", "New training")}</strong>
                <span style={{ color: "var(--muted)", fontSize: 13, lineHeight: 1.4 }}>
                  {t("გამოაქვეყნე ტრენინგები ან შეინახე მონახაზად.", "Publish trainings or save them as drafts.")}
                </span>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setAddOpen(true)}>
                  <Cap size={15} /> {t("ტრენინგის დამატება", "Add training")}
                </button>
              </div>
            </div>
          </div>
        )}

        <FilterBar
          collapsible
          filtersLabel={t("ფილტრები", "Filters")}
          activeCount={activeChips.filter((c) => c.id !== "q" && c.id !== "when" && c.id !== "saved").length + (sort !== "date" ? 1 : 0)}
          quick={
            <FilterSelect
              className="fb-select--period"
              value={when}
              onChange={(v) => setWhenQ(v as WhenFilter)}
              defaultValue="all"
              options={[
                { value: "all", label: t("პერიოდი", "Period") },
                { value: "upcoming", label: t("მომავალი", "Upcoming") },
                { value: "week", label: t("ამ კვირაში", "This week") },
                { value: "month", label: t("ამ თვეში", "This month") },
                { value: "past", label: t("გასული", "Past") },
              ]}
              aria-label={t("პერიოდი", "Period")}
            />
          }
          filters={
            <>
              <FilterSelect
                value={category}
                onChange={setCategoryQ}
                allLabel={t("სპეციალობა", "Specialty")}
                options={categories.map((c) => ({ value: c, label: c }))}
                aria-label={t("სპეციალობა", "Specialty")}
              />
              <FilterSelect
                value={format}
                onChange={setFormatQ}
                allLabel={t("ფორმატი", "Format")}
                options={[
                  { value: "ონლაინ", label: t("ონლაინ", "Online") },
                  { value: "დასწრებით", label: t("დასწრებით", "In person") },
                ]}
                aria-label={t("ფორმატი", "Format")}
              />
              <FilterSelect
                value={city}
                onChange={setCityQ}
                allLabel={t("ქალაქი", "City")}
                options={cities.map((c) => ({ value: c, label: c }))}
                aria-label={t("ქალაქი", "City")}
              />
              <FilterSelect
                value={sort}
                onChange={setSortQ}
                defaultValue="date"
                options={[
                  { value: "date", label: t("თარიღით", "By date") },
                  { value: "points", label: t("ქულით", "By points") },
                  { value: "interested", label: t("პოპულარობით", "By popularity") },
                  { value: "likes", label: t("ლაიქებით", "By likes") },
                ]}
                aria-label={t("დალაგება", "Sort")}
              />
            </>
          }
          chips={
            <FilterChips
              chips={activeChips.filter((c) => c.id !== "saved")}
              clearLabel={t("გასუფთავება", "Clear")}
              onClearAll={clearFilters}
            />
          }
          meta={
            !loading ? (
              <ResultMeta
                shown={visible.length}
                total={source.length}
                hasFilters={hasFilters}
                label={(shown, total) =>
                  hasFilters
                    ? t(`${shown} / ${total} შედეგი`, `${shown} of ${total} results`)
                    : t(`${total} ტრენინგი`, `${total} trainings`)
                }
              />
            ) : null
          }
        />

        {loading ? (
          <div className="events-feed fb-events" aria-busy="true">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="event-row--skel" />
            ))}
          </div>
        ) : mineTab && mineItems.length === 0 ? (
          <EmptyState
            icon={<Cap size={42} sw={1.6} />}
            title={isCenter
              ? t("ჯერ არ გაქვს განცხადება", "No listings yet")
              : t("ჯერ არ გაქვს რეგისტრაცია", "No registrations yet")}
            text={isCenter
              ? t("დაამატე ტრენინგი და აქ გამოჩნდება მონაწილეების მართვა.", "Add a training to manage participants here.")
              : t("ტრენინგზე რეგისტრაციის შემდეგ ის აქ გამოჩნდება.", "After you register, it will appear here.")}
            action={
              isCenter ? (
                <button className="btn btn-primary btn-sm" onClick={() => setAddOpen(true)}>
                  {t("ტრენინგის დამატება", "Add training")}
                </button>
              ) : (
                <button className="btn btn-primary btn-sm" onClick={() => setTab(false)}>
                  {t("ტრენინგების ნახვა", "Browse trainings")}
                </button>
              )
            }
          />
        ) : source.length === 0 ? (
          <EmptyState
            icon={<Calendar size={42} sw={1.6} />}
            title={t("ჯერ არ არის ტრენინგები", "No trainings yet")}
            text={t("როგორც კი ცენტრები გამოაქვეყნებენ, აქ დაინახავ.", "Once centers publish, you'll see them here.")}
          />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={<Search size={42} sw={1.6} />}
            title={t("ვერაფერი მოიძებნა", "Nothing found")}
            text={t("შეცვალე ფილტრები.", "Try different filters.")}
            action={
              <button className="btn btn-ghost btn-sm" onClick={clearFilters}>
                {t("გასუფთავება", "Clear")}
              </button>
            }
          />
        ) : (
          <div className="events-feed fb-events">
            {grouped.map(([key, list]) => (
              <section key={key} className="events-day">
                <div className="events-day-list">
                  {list.flatMap((a) => {
                    const place = placeLabel(a);
                    const going = mineTab || a.isInterested;
                    const bannerUrl = pickCardBanner(a.id, a.imageUrl);
                    const time = fmtTime(a.startDate);
                    const specs = splitCategories(a.category);
                    const copy = (a.description || a.shortDescription || "").trim();

                    const card = (
                      <PostTranslate key={a.id} title={a.title} body={copy}>
                        {({ title, body, note, canTranslate, translateBusy, showTranslated, toggleTranslate }) => (
                      <article
                        className="social-post"
                        onClick={() => openPost(a.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            openPost(a.id);
                          }
                        }}
                        role="button"
                        tabIndex={0}
                      >
                        <header>
                          <span className="dir-av" style={{ background: "#3b82f6" }}>
                            {(a.centerName.match(/[A-Z]/g) || [a.centerName.slice(0, 1)]).slice(0, 2).join("")}
                          </span>
                          <div>
                            <b>
                              {a.centerUserId ? (
                                <Link to={`/centers/${a.centerUserId}`} onClick={stopCard}>{a.centerName}</Link>
                              ) : a.centerName}
                              <Check size={13} />
                            </b>
                            <span>
                              <Link to={postPath(a.id)} onClick={stopCard}>
                                {a.createdAt
                                  ? `${t("გამოქვეყნდა", "Published")} ${fmtDate(a.createdAt)}`
                                  : t("საჯარო განცხადება", "Public post")}
                              </Link>
                            </span>
                          </div>
                          <div className="social-post-more-wrap" onClick={stopCard}>
                            <PostMenu
                              className="social-post-more"
                              deleteBusy={deleteBusyId === a.id}
                              translateBusy={translateBusy}
                              showOriginal={showTranslated}
                              onTranslate={canTranslate ? toggleTranslate : undefined}
                              onCopyLink={() => void copyPostLink(a.title, a.id)}
                              onEdit={isOwnPost(a) ? () => setEditId(a.id) : undefined}
                              onManage={isOwnPost(a) ? () => setManageId(a.id) : undefined}
                              onDelete={isOwnPost(a) ? () => void deleteOwnPost(a.id) : undefined}
                            />
                          </div>
                        </header>
                        {copy ? (
                          <div onClick={stopCard}>
                            <ExpandableText
                              text={body}
                              className="social-copy"
                              lines={4}
                              stopPropagation
                            />
                            {note}
                          </div>
                        ) : note ? (
                          <div onClick={stopCard}>{note}</div>
                        ) : null}
                        {specs.length > 0 && (
                          <div onClick={stopCard}>
                            <SpecChips specs={specs} max={2} />
                          </div>
                        )}
                        <div className="social-media">
                          <img src={bannerUrl} alt="" />
                        </div>
                        <div className="social-post-body">
                          <div className="social-kicker">{t("ტრენინგი", "Training")}</div>
                          <h3 className="social-post-title">
                            <Link to={postPath(a.id)} onClick={stopCard}>{title}</Link>
                          </h3>
                          <p className="social-post-meta">
                            {[
                              fmtDate(a.startDate),
                              time,
                              a.duration,
                              a.points > 0 ? `${a.points} ${t("ქულა", "pts")}` : null,
                              a.price > 0 ? `${a.price} ₾` : t("უფასო", "Free"),
                              typeof a.seats === "number" && a.seats > 0
                                ? `${a.seats} ${t("ადგილი", "seats")}`
                                : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                          <p className="social-post-place">
                            <Pin size={13} />
                            <span>{place}</span>
                          </p>
                        </div>
                        <div className="social-stats">
                          <span className="social-like-count">
                            <Heart size={14} filled />
                            {a.likeCount ?? 0}
                          </span>
                        </div>
                        <div className="social-actions" onClick={stopCard}>
                          <button
                            type="button"
                            className={a.isLiked ? "liked" : undefined}
                            aria-label={a.isLiked ? t("მოგწონს", "Liked") : t("ლაიქი", "Like")}
                            title={a.isLiked ? t("მოგწონს", "Liked") : t("ლაიქი", "Like")}
                            onClick={() => { if (isGuest) { askLogin(); return; } void toggleLike(a); }}
                          >
                            <Heart size={18} filled={a.isLiked} />
                            <span className="social-action-label">{a.isLiked ? t("მოგწონს", "Liked") : t("ლაიქი", "Like")}</span>
                          </button>
                          <ShareMenu title={a.title} url={postShareUrl(a.id)} label={t("გაზიარება", "Share")} />
                          {(isDoctor || isGuest) && (
                            <button
                              type="button"
                              className={a.isFavorite ? "saved" : undefined}
                              aria-label={a.isFavorite ? t("შენახული", "Saved") : t("შენახვა", "Save")}
                              title={a.isFavorite ? t("შენახული", "Saved") : t("შენახვა", "Save")}
                              onClick={() => { if (isGuest) { askLogin(); return; } void toggleSaved(a); }}
                              disabled={busyId === a.id}
                            >
                              <Bookmark size={18} filled={a.isFavorite} />
                              <span className="social-action-label">{a.isFavorite ? t("შენახული", "Saved") : t("შენახვა", "Save")}</span>
                            </button>
                          )}
                          {(isDoctor || isGuest) && (
                            <button
                              type="button"
                              className={`social-action-primary${going ? " registered" : ""}`}
                              disabled={busyId === a.id}
                              aria-label={going ? t("დარეგისტრირებული", "Registered") : t("რეგისტრაცია", "Register")}
                              title={going ? t("დარეგისტრირებული", "Registered") : t("რეგისტრაცია", "Register")}
                              onClick={() => { if (isGuest) { askLogin(); return; } void registerForTraining(a); }}
                            >
                              {going ? <Check size={18} /> : <UserPlus size={18} />}
                              <span className="social-action-label">{t("რეგისტრაცია", "Register")}</span>
                            </button>
                          )}
                        </div>
                        {going && a.meetingAccess && (
                          <div className="fb-event-access" onClick={stopCard}>{renderMeetingAccess(a)}</div>
                        )}
                      </article>
                        )}
                      </PostTranslate>
                    );

                    const nodes = [card];
                    feedIndex += 1;
                    if (!mineTab && sponsored.length > 0 && feedIndex % 5 === 0) {
                      const ad = sponsored[(Math.floor(feedIndex / 5) - 1) % sponsored.length];
                      nodes.push(
                        <SponsoredEventCard key={`sponsored-${key}-${a.id}-${ad.id}`} item={ad} />
                      );
                    }
                    return nodes;
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      <aside className="social-rail">
        <section className="social-rail-ad">
          <header>
            <b>{t("პარტნიორები", "Partners")}</b>
            <span className="social-rail-tag">{t("რეკლამა", "Ad")}</span>
          </header>
          {sponsored.length === 0 ? (
            <p>{t("პარტნიორული შეთავაზებები მალე გამოჩნდება.", "Partner offers will appear here soon.")}</p>
          ) : (
            <>
              <div className="social-rail-sponsored">
                <SponsoredEventCard item={sponsored[Math.min(railAdIndex, sponsored.length - 1)]} />
              </div>
              {sponsored.length > 1 && (
                <div className="social-rail-dots" role="tablist" aria-label={t("პარტნიორები", "Partners")}>
                  {sponsored.map((item, i) => (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={i === railAdIndex}
                      className={i === railAdIndex ? "on" : undefined}
                      onClick={() => setRailAdIndex(i)}
                      aria-label={item.brand}
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </section>

        <section>
          <header>
            <b>{t("პოპულარული ახლა", "Popular now")}</b>
          </header>
          {railSpotlight.length === 0 ? (
            <p>{t("მალე აქ გამოჩნდება ტრენდული ტრენინგები.", "Trending trainings will show up here soon.")}</p>
          ) : railSpotlight.map((a) => (
            <button key={a.id} type="button" className="social-mini" onClick={() => openPost(a.id)}>
              <span className="dir-av">{(a.centerName.match(/[A-Z]/g) || [a.centerName.slice(0, 1)]).slice(0, 2).join("")}</span>
              <span>
                <b>{a.title}</b>
                <em>
                  {[fmtDate(a.startDate), a.city || a.format]
                    .filter(Boolean)
                    .join(" · ")}
                </em>
              </span>
            </button>
          ))}
        </section>

        {railCategories.length > 0 && (
          <section>
            <header>
              <b>{t("კატეგორიები", "Categories")}</b>
            </header>
            <div className="social-rail-chips">
              {railCategories.map(([cat, count]) => (
                <button
                  key={cat}
                  type="button"
                  className={category === cat ? "on" : undefined}
                  onClick={() => {
                    setTab(false);
                    setCategoryQ(category === cat ? "" : cat);
                  }}
                >
                  {cat}
                  <em>{count}</em>
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="social-rail-cta">
          {isGuest ? (
            <>
              <b>{t("შემოგვიერთდი MedTer-ზე", "Join MedTer")}</b>
              <p>{t("დარეგისტრირდი ტრენინგებზე, დააგროვე უპგ ქულები და ჩაერთე ჩატში.", "Register for trainings, earn CPD points and join group chat.")}</p>
              <div className="social-rail-cta-actions">
                <Link className="btn btn-primary btn-sm" to="/register">{t("რეგისტრაცია", "Register")}</Link>
                <Link className="btn btn-ghost btn-sm" to="/login">{t("შესვლა", "Sign in")}</Link>
              </div>
            </>
          ) : isCenter ? (
            <>
              <b>MedTer</b>
              <p>{t("გამოაქვეყნე ტრენინგები და მართე მონაწილეები ერთ ადგილას.", "Publish trainings and manage participants in one place.")}</p>
              <div className="social-rail-cta-actions">
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setAddOpen(true)}>
                  {t("დამატება", "Add")}
                </button>
              </div>
            </>
          ) : (
            <>
              <b>{t("აღმოაჩინე ცენტრები", "Discover centers")}</b>
              <p>{t("შეაფასე ტრენინგ ცენტრები და იპოვე შენი სპეციალობის პროგრამები.", "Rate centers and find programs for your specialty.")}</p>
              <div className="social-rail-cta-actions">
                <Link className="btn btn-primary btn-sm" to="/centers">{t("ცენტრები", "Centers")}</Link>
              </div>
            </>
          )}
        </section>
      </aside>

      {modalAnnouncement && (
        <EventDetailModal
          a={modalAnnouncement}
          isDoctor={isDoctor || isGuest}
          mineTab={mineTab}
          busyId={busyId}
          whenFull={
            modalAnnouncement.startDate
              ? fmtDateTime(modalAnnouncement.startDate)
              : t("თარიღი მითითებული არ არის", "Date not set")
          }
          placeLabel={placeLabel(modalAnnouncement)}
          dateParts={dateParts(modalAnnouncement.startDate)}
          fmtDate={fmtDate}
          meetingAccess={(mineTab || modalAnnouncement.isInterested)
            ? renderMeetingAccess(modalAnnouncement)
            : null}
          onClose={closePost}
          onStop={stopCard}
          onLike={() => { if (isGuest) { askLogin(); return; } void toggleLike(modalAnnouncement); }}
          onGoing={() => { if (isGuest) { askLogin(); return; } void registerForTraining(modalAnnouncement); }}
          onChat={() => { if (isGuest) { askLogin(); return; } navigate("/chat"); }}
          isOwner={isOwnPost(modalAnnouncement)}
          deleteBusy={deleteBusyId === modalAnnouncement.id}
          onEdit={() => { closePost(); setEditId(modalAnnouncement.id); }}
          onManage={() => { closePost(); setManageId(modalAnnouncement.id); }}
          onDelete={() => void deleteOwnPost(modalAnnouncement.id)}
        />
      )}
      {addOpen && (
        <AddTrainingModal
          onClose={() => setAddOpen(false)}
          onSaved={() => { void load({ soft: true }); setTab(true); }}
        />
      )}
      {editId != null && (() => {
        const a = findAnnouncement(editId);
        if (!a) return null;
        return (
          <AddTrainingModal
            initial={a}
            onClose={() => setEditId(null)}
            onSaved={() => { setEditId(null); void load({ soft: true }); setTab(true); }}
          />
        );
      })()}
      {manageId != null && (() => {
        const a = findAnnouncement(manageId);
        if (!a) return null;
        return (
          <ManageTrainingModal
            training={{
              id: a.id,
              title: a.title,
              status: a.status || "Published",
              interestedCount: a.interestedCount,
              points: a.points,
              startDate: a.startDate,
            }}
            onClose={() => setManageId(null)}
            onChanged={() => { void load({ soft: true }); }}
            onEdit={() => {
              setManageId(null);
              setEditId(a.id);
            }}
          />
        );
      })()}
    </div>
  );
}
