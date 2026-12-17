import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import api from "../api";
import { useAuth } from "../auth";
import { usePrefs } from "../i18n";
import { Sun, Moon, ArrowLeft, Check } from "../components/icons";
import logoIcon from "../assets/medter-icon.png";

function AuthPrefs() {
  const { lang, setLang, theme, toggleTheme, t } = usePrefs();
  return (
    <div className="auth-prefs">
      <button type="button" className="icon-btn" style={{ fontWeight: 800, fontSize: 12.5 }} onClick={() => setLang(lang === "ka" ? "en" : "ka")} title="Language">
        {lang === "ka" ? "EN" : "ქა"}
      </button>
      <button type="button" className="icon-btn" onClick={toggleTheme} title={t("თემა", "Theme")}>
        {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
      </button>
    </div>
  );
}

export default function Login() {
  const { t } = usePrefs();
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [blockedModal, setBlockedModal] = useState<{
    status: "Rejected" | "Suspended";
    reason?: string;
    appealEmail: string;
  } | null>(null);

  const nextPath = (() => {
    const raw = (searchParams.get("next") || "/").trim();
    return raw.startsWith("/") ? raw : "/";
  })();

  if (user) return <Navigate to={nextPath} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const { data } = await api.post("/auth/login", { email, password });
      login({
        token: data.token,
        userId: data.userId,
        displayName: data.displayName,
        role: data.role,
        profilePhotoUrl: data.profilePhotoUrl ?? null,
      });
      navigate(nextPath, { replace: true });
    } catch (err: unknown) {
      const ax = err as { response?: { status?: number; data?: { status?: string; message?: string; rejectionReason?: string; appealEmail?: string } } };
      const http = ax?.response?.status;
      const body = ax?.response?.data;
      const accountStatus = body?.status;
      if (http === 403 && (accountStatus === "Rejected" || accountStatus === "Suspended")) {
        setBlockedModal({
          status: accountStatus,
          reason: body?.rejectionReason || undefined,
          appealEmail: body?.appealEmail || "info.medter@gmail.com",
        });
      } else if (http === 403 && accountStatus === "EmailUnconfirmed") {
        setError(t(
          "ჯერ დაადასტურე ელფოსტა რეგისტრაციისას გამოგზავნილი კოდით",
          "Confirm your email with the code sent during registration"
        ));
      } else if (http === 403) {
        setError(t("ანგარიში ადმინის დამტკიცებას ელოდება", "Your account is pending administrator approval"));
      } else {
        setError(body?.message || t("ელფოსტა ან პაროლი არასწორია", "Invalid email or password"));
      }
    } finally {
      setLoading(false);
    }
  };

  const appealMailto = blockedModal
    ? `mailto:${blockedModal.appealEmail}?subject=${encodeURIComponent(
        blockedModal.status === "Rejected"
          ? t("რეგისტრაციის უარის გასაჩივრება", "Appeal registration rejection")
          : t("ანგარიშის შეჩერების გასაჩივრება", "Appeal account suspension")
      )}&body=${encodeURIComponent(
        t(
          `გამარჯობა,\n\nმინდა გავასაჩივრო ჩემი ანგარიშის სტატუსი.\nელფოსტა: ${email}\n\nმადლობა.`,
          `Hello,\n\nI would like to appeal my account status.\nEmail: ${email}\n\nThank you.`
        )
      )}`
    : "#";

  const leave = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx;
    if (typeof idx === "number" && idx > 0) navigate(-1);
    else navigate("/");
  };

  return (
    <div className="auth-shell">
      <aside className="auth-brand-panel">
        <button type="button" className="auth-page-back" onClick={leave}>
          <ArrowLeft size={16} />
          {t("უკან", "Back")}
        </button>
        <div className="auth-brand-top">
          <img src={logoIcon} alt="" className="auth-brand-logo" />
          <div className="logo-name" style={{ fontSize: 26, color: "#fff" }}>Med<span style={{ color: "#93c5fd" }}>Ter</span></div>
        </div>
        <h1 className="auth-brand-headline">
          {t("შედი შენს ანგარიშზე", "Sign in to your account")}
        </h1>
        <p className="auth-brand-copy">
          {t(
            "ტრენინგები, უპგ ქულები და პროფესიული კომუნიკაცია ერთ სივრცეში.",
            "Trainings, CPD points and professional communication in one place."
          )}
        </p>
        <ul className="auth-brand-features">
          <li><Check size={16} /> {t("ტრენინგ ცენტრები ერთ ადგილას", "Training centers in one place")}</li>
          <li><Check size={16} /> {t("უპგ ქულების თვალყური", "Track CPD points")}</li>
          <li><Check size={16} /> {t("პროგრამები სპეციალობის მიხედვით", "Programs by specialty")}</li>
        </ul>
        <p className="auth-brand-foot">© MedTer</p>
      </aside>

      <div className="auth-wrap auth-wrap--panel">
        <div className="auth-side-head">
          <button type="button" className="auth-page-back auth-page-back--side" onClick={leave}>
            <ArrowLeft size={16} />
            {t("უკან", "Back")}
          </button>
          <AuthPrefs />
        </div>
        <div className="auth-panel-col">
          <div className="auth-card">
            <div className="auth-logo auth-logo--mobile">
              <img src={logoIcon} alt="" className="logo-mark-img" />
              <span className="logo-name">Med<span>Ter</span></span>
            </div>
            <div className="auth-title">{t("შესვლა", "Sign in")}</div>
            <div className="auth-sub">
              {t("შეიყვანე ელფოსტა და პაროლი.", "Enter your email and password.")}
            </div>

            {error && <div className="auth-error">{error}</div>}

            <form onSubmit={submit}>
              <div className="field">
                <label>{t("ელფოსტა", "Email")}</label>
                <input
                  className="control"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                  autoFocus
                  autoComplete="email"
                />
              </div>
              <div className="field">
                <label>{t("პაროლი", "Password")}</label>
                <input
                  className="control"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  autoComplete="current-password"
                />
              </div>
              <button className="btn btn-primary btn-block" disabled={loading}>
                {loading ? "…" : t("შესვლა", "Sign in")}
              </button>
              <p className="auth-foot">
                <Link to="/forgot-password">{t("დაგავიწყდა პაროლი?", "Forgot password?")}</Link>
              </p>
              <p className="auth-foot" style={{ marginTop: 8 }}>
                {t("არ გაქვს ანგარიში?", "No account?")}{" "}
                <Link to="/register">{t("რეგისტრაცია", "Register")}</Link>
              </p>
            </form>
          </div>
        </div>
      </div>

      {blockedModal && (
        <div className="modal" onClick={() => setBlockedModal(null)}>
          <div className="box" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div className="mhead">
              <div>
                <h3>
                  {blockedModal.status === "Rejected"
                    ? t("რეგისტრაცია უარყოფილია", "Registration rejected")
                    : t("ანგარიში შეჩერებულია", "Account suspended")}
                </h3>
                <p>
                  {blockedModal.status === "Rejected"
                    ? t("ადმინისტრატორმა უარი თქვა თქვენს განაცხადზე", "An administrator declined your application")
                    : t("თქვენი ანგარიში დროებით შეჩერებულია", "Your account has been temporarily suspended")}
                </p>
              </div>
              <button className="xbtn" type="button" onClick={() => setBlockedModal(null)}>×</button>
            </div>
            <p style={{ fontSize: 14, color: "var(--text-body)", lineHeight: 1.55, marginBottom: 12 }}>
              {blockedModal.status === "Rejected"
                ? t(
                    "თქვენი რეგისტრაცია უარყოფილია. თუ ფიქრობთ, რომ ეს შეცდომაა, შეგიძლიათ გაასაჩივროთ ელფოსტით.",
                    "Your registration was rejected. If you believe this is a mistake, you can appeal by email."
                  )
                : t(
                    "ანგარიში შეჩერებულია. შეგიძლიათ გაასაჩივროთ ელფოსტით ადმინისტრატორთან.",
                    "The account is suspended. You can appeal by emailing the administrator."
                  )}
            </p>
            {blockedModal.reason && (
              <div style={{
                background: "var(--surface-2)", borderRadius: 10, padding: "12px 14px",
                fontSize: 13.5, color: "var(--muted)", marginBottom: 16, lineHeight: 1.45,
              }}>
                <b style={{ color: "var(--text)" }}>{t("მიზეზი", "Reason")}:</b> {blockedModal.reason}
              </div>
            )}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "flex-end" }}>
              <button className="btn btn-text" type="button" onClick={() => setBlockedModal(null)}>
                {t("დახურვა", "Close")}
              </button>
              <a className="btn btn-primary" href={appealMailto}>
                {t("გასაჩივრება მეილით", "Appeal by email")}
              </a>
            </div>
            <p style={{ marginTop: 12, fontSize: 12.5, color: "var(--soft)", textAlign: "right" }}>
              {blockedModal.appealEmail}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
