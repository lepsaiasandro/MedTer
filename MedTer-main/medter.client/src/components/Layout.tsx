import { useEffect, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { usePrefs } from "../i18n";
import api from "../api";
import { Bell, Chat, ChevronDown, Home, Cap, Sun, Moon, Menu, X } from "./icons";
import GlobalSearch from "./GlobalSearch";
import LinearAdBanner from "./LinearAdBanner";
import ChatDock from "./ChatDock";
import { CHAT_ENABLED } from "../features";
import logoIcon from "../assets/medter-icon.png";

interface Notif { id: number; text: string; isRead: boolean; createdAt: string; linkUrl?: string | null; }

export default function Layout() {
  const { user, logout } = useAuth();
  const { t, lang, setLang, theme, toggleTheme } = usePrefs();
  const location = useLocation();
  const navigate = useNavigate();

  const isGuest = !user;
  const isCenter = user?.role === "TrainingCenter";
  const isAdmin = user?.role === "Admin";
  const roleLabel = isCenter ? t("ტრენინგ ცენტრი", "Training Center") : isAdmin ? t("ადმინისტრატორი", "Administrator") : t("ექიმი", "Doctor");
  const initial = user?.displayName?.charAt(0) ?? "?";

  type NavItem = { to: string; label: string; full?: string };
  const nav: NavItem[] = isGuest
    ? [
        { to: "/", label: t("მთავარი", "Home") },
        { to: "/announcements", label: t("ტრენინგები", "Trainings") },
        { to: "/centers", label: t("ცენტრები", "Centers") },
        { to: "/about", label: t("ჩვენს შესახებ", "About") },
      ]
    : isAdmin
      ? [
          { to: "/", label: t("ადმინი", "Admin"), full: t("ადმინ პანელი", "Admin Panel") },
          { to: "/announcements", label: t("ტრენინგები", "Trainings") },
          { to: "/centers", label: t("ცენტრები", "Centers") },
        ]
      : [
          { to: "/", label: t("მთავარი", "Home") },
          { to: "/centers", label: t("ცენტრები", "Centers") },
        ];

  const [unreadMsgs, setUnreadMsgs] = useState(0);
  const [notifCount, setNotifCount] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifs, setNotifs] = useState<Notif[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);

  const refreshBadges = async () => {
    if (!user) return;
    try {
      if (CHAT_ENABLED) {
        const [m, n] = await Promise.all([
          api.get<{ count: number }>("/chat/unread/count"),
          api.get<{ count: number }>("/notifications/unread-count"),
        ]);
        setUnreadMsgs(m.data.count);
        setNotifCount(n.data.count);
      } else {
        setUnreadMsgs(0);
        const n = await api.get<{ count: number }>("/notifications/unread-count");
        setNotifCount(n.data.count);
      }
    } catch { /* ignore */ }
  };

  useEffect(() => { refreshBadges(); }, [location.pathname, user]);
  useEffect(() => { setNavOpen(false); setMenuOpen(false); setNotifOpen(false); }, [location.pathname]);
  useEffect(() => {
    const openLogin = () => {
      setNavOpen(false);
      setMenuOpen(false);
      setNotifOpen(false);
      const next = `${location.pathname}${location.search}${location.hash}`;
      navigate(next && next !== "/" ? `/login?next=${encodeURIComponent(next)}` : "/login");
    };
    window.addEventListener("medter:open-login", openLogin);
    return () => window.removeEventListener("medter:open-login", openLogin);
  }, [location.pathname, location.search, location.hash, navigate]);
  useEffect(() => {
    if (!navOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setNavOpen(false); };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [navOpen]);
  useEffect(() => {
    if (!user) return;
    const timer = setInterval(refreshBadges, 20000);
    return () => clearInterval(timer);
  }, [user]);

  const loadNotifs = async () => {
    const { data } = await api.get<Notif[]>("/notifications");
    setNotifs(data);
    if (notifCount > 0) { await api.post("/notifications/read-all"); setNotifCount(0); }
  };

  const openNotifs = async () => {
    if (notifOpen) { setNotifOpen(false); return; }
    setMenuOpen(false);
    await loadNotifs();
    setNotifOpen(true);
  };

  const openNotif = (n: Notif) => {
    const raw = (n.linkUrl ?? "").trim();
    if (!raw.startsWith("/")) return;
    setNotifOpen(false);
    setNavOpen(false);
    const hashIdx = raw.indexOf("#");
    const pathAndQuery = hashIdx >= 0 ? raw.slice(0, hashIdx) : raw;
    const hash = hashIdx >= 0 ? raw.slice(hashIdx) : "";
    navigate(pathAndQuery + hash);
  };

  const doLogout = () => { logout(); navigate("/"); };

  const homeTo = "/";
  const shell = null;
  const navItems = nav;
  const footerLinks = isGuest
    ? [
        { to: "/", label: t("მთავარი", "Home"), icon: <Home size={16} /> },
        { to: "/announcements", label: t("ტრენინგები", "Trainings"), icon: <Cap size={16} /> },
        { to: "/about", label: t("ჩვენს შესახებ", "About"), icon: <Cap size={16} /> },
      ]
    : isAdmin
      ? [
          { to: "/", label: t("ადმინი", "Admin"), icon: <Home size={16} /> },
          { to: "/announcements", label: t("ტრენინგები", "Trainings"), icon: <Cap size={16} /> },
        ]
      : [
          { to: "/", label: t("მთავარი", "Home"), icon: <Home size={16} /> },
          ...(CHAT_ENABLED
            ? [{ to: "/chat", label: t("შეტყობინებები", "Messages"), icon: <Chat size={16} /> }]
            : [{ to: "/centers", label: t("ცენტრები", "Centers"), icon: <Cap size={16} /> }]),
        ];
  return (
    <div className={`app${shell ? ` shell-${shell}` : ""}`}>
      <header className="topbar">
        <div className="topbar-inner">
          <button
            type="button"
            className="menu-btn"
            aria-label={navOpen ? t("მენიუს დახურვა", "Close menu") : t("მენიუ", "Menu")}
            aria-expanded={navOpen}
            onClick={() => { setNavOpen((o) => !o); setMenuOpen(false); setNotifOpen(false); }}
          >
            {navOpen ? <X size={22} /> : <Menu size={22} />}
          </button>

          <Link to={homeTo} className="logo" onClick={() => setNavOpen(false)}>
            <img src={logoIcon} alt="" className="logo-mark-img" />
            <span className="logo-name">{shell ? "MedTer" : <>Med<span>Ter</span>.ge</>}</span>
          </Link>

          <nav className="nav" aria-label={t("ძირითადი ნავიგაცია", "Main navigation")}>
            {navItems.map((item) => {
              const hash = item.to.includes("#") ? item.to.split("#")[1] : "";
              const onFeed = location.pathname === "/" || location.pathname === "/announcements" || location.pathname.startsWith("/announcements/");
              const active = item.to === "/centers"
                ? location.pathname === "/centers" || location.pathname.startsWith("/centers/")
                : item.to === "/announcements"
                  ? location.pathname === "/announcements" || location.pathname.startsWith("/announcements/") || (!isGuest && !isAdmin && onFeed)
                  : item.to === "/" && isGuest
                    ? location.pathname === "/" && !location.hash
                    : item.to === "/" && !isAdmin
                      ? onFeed && !location.hash
                      : hash
                        ? location.pathname === "/" && location.hash === `#${hash}`
                        : location.pathname === item.to && !location.hash;
              return (
                <Link
                  key={`${item.to}-${item.label}`}
                  to={item.to}
                  className={active ? "active" : ""}
                  onClick={() => {
                    if (!hash || location.pathname !== "/") return;
                    requestAnimationFrame(() => {
                      document.getElementById(hash)?.scrollIntoView({ behavior: "smooth", block: "start" });
                    });
                  }}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <GlobalSearch />

          <div className="top-actions">
            {(!shell || shell === "feed") && (
              <button className="icon-btn lang-btn" style={{ fontWeight: 800, fontSize: 12.5 }} onClick={() => setLang(lang === "ka" ? "en" : "ka")} title="Language">
                {lang === "ka" ? "EN" : "ქა"}
              </button>
            )}
            {!shell && (
              <button className="icon-btn theme-btn" onClick={toggleTheme} title={t("თემა", "Theme")}>
                {theme === "dark" ? <Sun size={20} /> : <Moon size={20} />}
              </button>
            )}

            {user && (
              <div className="top-actions-mobile-hide">
                <div style={{ position: "relative" }}>
                  <button className="icon-btn" aria-label={t("ნოთიფიკაციები", "Notifications")} onClick={openNotifs}>
                    {notifCount > 0 && <span className="dot">{notifCount > 9 ? "9+" : notifCount}</span>}
                    <Bell size={21} />
                  </button>
                  {notifOpen && (
                    <>
                      <button type="button" className="dropdown-dismiss" aria-label={t("დახურვა", "Close")} onClick={() => setNotifOpen(false)} />
                      <div className="dropdown wide">
                        <div className="dd-title">{t("ნოთიფიკაციები", "Notifications")}</div>
                        {notifs.length === 0
                          ? <div className="dd-empty">{t("ცარიელია", "Empty")}</div>
                          : notifs.map((n) => (
                              <button
                                key={n.id}
                                type="button"
                                className={`dd-item${n.linkUrl ? " dd-item-link" : ""}`}
                                onClick={() => openNotif(n)}
                                disabled={!n.linkUrl}
                              >
                                {n.text}
                              </button>
                            ))}
                      </div>
                    </>
                  )}
                </div>

                {CHAT_ENABLED && (
                  <Link
                    to="/chat"
                    className={`icon-btn${location.pathname === "/chat" ? " active" : ""}`}
                    aria-label={t("შეტყობინებები", "Messages")}
                    aria-current={location.pathname === "/chat" ? "page" : undefined}
                  >
                    {unreadMsgs > 0 && <span className="dot">{unreadMsgs > 9 ? "9+" : unreadMsgs}</span>}
                    <Chat size={21} />
                  </Link>
                )}
              </div>
            )}

            {!shell && <div className="top-divider" />}

            {user ? (
              <div style={{ position: "relative" }}>
                <button className="profile" onClick={() => { setMenuOpen((o) => !o); setNotifOpen(false); }}>
                  <span className="avatar">
                    {user.profilePhotoUrl
                      ? <img src={user.profilePhotoUrl} alt="" />
                      : initial}
                  </span>
                  <span className="profile-meta">
                    <span className="name">{user.displayName}</span>
                    <span className="role">{roleLabel}</span>
                  </span>
                  {!shell && <ChevronDown size={16} />}
                </button>
                {menuOpen && (
                  <>
                    <button type="button" className="dropdown-dismiss" aria-label={t("დახურვა", "Close")} onClick={() => setMenuOpen(false)} />
                    <div className="dropdown">
                      <Link to="/profile" className="dd-item" onClick={() => setMenuOpen(false)}>
                        {t("პროფილი", "Profile")}
                      </Link>
                      <Link to="/profile#account" className="dd-item" onClick={() => setMenuOpen(false)}>
                        {t("პაროლის შეცვლა", "Change password")}
                      </Link>
                      <button className="dd-item" onClick={doLogout}>{t("გასვლა", "Log out")}</button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="guest-auth-actions">
                <Link to="/login" className="btn btn-text btn-sm">
                  {t("შესვლა", "Sign in")}
                </Link>
                <Link to="/register" className="btn btn-primary btn-sm">
                  {t("რეგისტრაცია", "Register")}
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      <button
        type="button"
        className={`mobile-nav-backdrop${navOpen ? " open" : ""}`}
        aria-label={t("მენიუს დახურვა", "Close menu")}
        onClick={() => setNavOpen(false)}
      />
      <nav
        className={`mobile-nav${navOpen ? " open" : ""}`}
        aria-label={t("მობილური ნავიგაცია", "Mobile navigation")}
        aria-hidden={!navOpen}
        inert={!navOpen ? true : undefined}
      >
        <div className="mobile-nav-head">
          <Link to={homeTo} className="logo" onClick={() => setNavOpen(false)}>
            <img src={logoIcon} alt="" className="logo-mark-img logo-mark-img-sm" />
            <span className="logo-name">Med<span>Ter</span></span>
          </Link>
          <button type="button" className="icon-btn" aria-label={t("დახურვა", "Close")} onClick={() => setNavOpen(false)}>
            <X size={20} />
          </button>
        </div>
        {navItems.map((item) => {
          const hash = item.to.includes("#") ? item.to.split("#")[1] : "";
          const onFeed = location.pathname === "/" || location.pathname === "/announcements" || location.pathname.startsWith("/announcements/");
          const active = item.to === "/centers"
            ? location.pathname === "/centers" || location.pathname.startsWith("/centers/")
            : item.to === "/announcements"
              ? location.pathname === "/announcements" || location.pathname.startsWith("/announcements/") || (!isGuest && !isAdmin && onFeed)
              : item.to === "/" && isGuest
                ? location.pathname === "/" && !location.hash
                : item.to === "/" && !isAdmin
                  ? onFeed && !location.hash
                  : hash
                    ? location.pathname === "/" && location.hash === `#${hash}`
                    : location.pathname === item.to && !location.hash;
          return (
            <Link
              key={`${item.to}-${item.label}`}
              to={item.to}
              className={active ? "active" : ""}
              onClick={() => {
                setNavOpen(false);
                if (!hash || location.pathname !== "/") return;
                requestAnimationFrame(() => {
                  document.getElementById(hash)?.scrollIntoView({ behavior: "smooth", block: "start" });
                });
              }}
            >
              {item.full ?? item.label}
            </Link>
          );
        })}
        {user && (
          <>
            <Link to="/profile" onClick={() => setNavOpen(false)}>
              {t("პროფილი", "Profile")}
            </Link>
            {CHAT_ENABLED && (
              <Link to="/chat" onClick={() => setNavOpen(false)}>
                {t("შეტყობინებები", "Messages")}
                {unreadMsgs > 0 ? ` (${unreadMsgs > 9 ? "9+" : unreadMsgs})` : ""}
              </Link>
            )}
            <button
              type="button"
              className="mobile-nav-action"
              onClick={() => { void loadNotifs(); setNotifOpen((o) => !o); }}
            >
              {t("ნოთიფიკაციები", "Notifications")}
              {notifCount > 0 ? ` (${notifCount > 9 ? "9+" : notifCount})` : ""}
            </button>
            {notifOpen && (
              <div className="mobile-nav-notifs">
                {notifs.length === 0
                  ? <div className="dd-empty">{t("ცარიელია", "Empty")}</div>
                  : notifs.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        className={`dd-item${n.linkUrl ? " dd-item-link" : ""}`}
                        onClick={() => openNotif(n)}
                        disabled={!n.linkUrl}
                      >
                        {n.text}
                      </button>
                    ))}
              </div>
            )}
            <button type="button" className="mobile-nav-action" onClick={() => { setNavOpen(false); doLogout(); }}>
              {t("გასვლა", "Log out")}
            </button>
          </>
        )}
        {!user && (
          <>
            <Link to="/login" onClick={() => setNavOpen(false)}>{t("შესვლა", "Sign in")}</Link>
            <Link to="/register" onClick={() => setNavOpen(false)}>{t("რეგისტრაცია", "Register")}</Link>
          </>
        )}
        <div className="mobile-nav-prefs">
          <button
            type="button"
            className="mobile-nav-action"
            onClick={() => setLang(lang === "ka" ? "en" : "ka")}
          >
            {lang === "ka" ? "English" : "ქართული"}
          </button>
          <button
            type="button"
            className="mobile-nav-action"
            onClick={toggleTheme}
          >
            {theme === "dark" ? t("ღია თემა", "Light theme") : t("მუქი თემა", "Dark theme")}
          </button>
        </div>
      </nav>

      {!(isGuest && (location.pathname === "/" || location.pathname === "/about")) && (
        <LinearAdBanner />
      )}

      <main className="page"><Outlet /></main>

      {CHAT_ENABLED && user && <ChatDock />}

      {!shell && (
      <footer className="footer">
        <div className="footer-inner">
          <div>
            <div className="foot-logo">
              <img src={logoIcon} alt="" className="logo-mark-img logo-mark-img-sm" />
              MedTer
            </div>
            <p>{t(
              "MedTer აერთიანებს ტრენინგ ცენტრებს ერთ სივრცეში. კონფერენციები, ტრენინგები და უპგ ქულები ქართველი პროფესიონალებისთვის.",
              "MedTer brings training centers together in one space. Conferences, trainings and CPD points for Georgian professionals."
            )}</p>
          </div>
          <div>
            <h4>{t("ბმულები", "Links")}</h4>
            <ul className="links">
              {footerLinks.map((f) => <li key={f.label}><Link to={f.to}>{f.icon} {f.label}</Link></li>)}
              <li><Link to="/privacy">{t("კონფიდენციალურობა", "Privacy")}</Link></li>
              <li><Link to="/terms">{t("პირობები", "Terms")}</Link></li>
            </ul>
          </div>
        </div>
        <div className="copyright">{t("© 2026 MedTer. ყველა უფლება დაცულია.", "© 2026 MedTer. All rights reserved.")}</div>
      </footer>
      )}
    </div>
  );
}
