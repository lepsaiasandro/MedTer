import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import api from "../api";
import { usePrefs } from "../i18n";
import { Sun, Moon, ArrowLeft } from "../components/icons";
import logoIcon from "../assets/medter-icon.png";

function readToken(params: URLSearchParams) {
  const match = window.location.search.match(/[?&]token=([^&]*)/);
  if (match) {
    try {
      return decodeURIComponent(match[1].replace(/\+/g, "%2B"));
    } catch {
      return match[1];
    }
  }
  return (params.get("token") ?? "").replace(/ /g, "+");
}

function passwordError(message: string | undefined, t: (ka: string, en: string) => string) {
  if (!message) return t("პაროლის შეცვლა ვერ მოხერხდა", "Could not reset password");
  if (/at least 6/i.test(message)) return t("პაროლი მინიმუმ 6 სიმბოლოა", "Password must be at least 6 characters");
  if (/invalid or expired reset code/i.test(message)) return t("კოდი არასწორია ან ვადაგასულია", "The code is invalid or expired");
  if (/invalid or expired reset link/i.test(message)) return t("ბმული არასწორია ან ვადაგასულია", "The reset link is invalid or expired");
  return message;
}

export default function ResetPassword() {
  const { t, lang, setLang, theme, toggleTheme } = usePrefs();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState(() => params.get("email") ?? "");
  const [token] = useState(() => readToken(params));
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const hasToken = token.trim().length > 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== confirm) {
      setError(t("პაროლები არ ემთხვევა", "Passwords do not match"));
      return;
    }
    if (password.length < 6) {
      setError(t("პაროლი მინიმუმ 6 სიმბოლოა", "Password must be at least 6 characters"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api.post("/auth/reset-password", {
        email: email.trim(),
        token: hasToken ? token : undefined,
        code: hasToken ? undefined : code.trim(),
        newPassword: password,
      });
      setDone(true);
      setTimeout(() => {
        window.dispatchEvent(new Event("medter:open-login"));
        navigate("/");
      }, 1500);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(passwordError(msg, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-shell">
      <aside className="auth-brand-panel">
        <Link to="/forgot-password" className="auth-page-back">
          <ArrowLeft size={16} />
          {t("უკან", "Back")}
        </Link>
        <div className="auth-brand-top">
          <img src={logoIcon} alt="" className="auth-brand-logo" />
          <div className="logo-name" style={{ fontSize: 26, color: "#fff" }}>Med<span style={{ color: "#93c5fd" }}>Ter</span></div>
        </div>
        <h1 className="auth-brand-headline">{t("ახალი პაროლი", "New password")}</h1>
        <p className="auth-brand-copy">
          {t("აირჩიე ახალი პაროლი ანგარიშისთვის.", "Choose a new password for your account.")}
        </p>
        <p className="auth-brand-foot">© MedTer</p>
      </aside>

      <div className="auth-wrap auth-wrap--panel">
        <div className="auth-side-head">
          <div className="auth-prefs">
            <button type="button" className="icon-btn" style={{ fontWeight: 800, fontSize: 12.5 }} onClick={() => setLang(lang === "ka" ? "en" : "ka")} title="Language">
              {lang === "ka" ? "EN" : "ქა"}
            </button>
            <button type="button" className="icon-btn" onClick={toggleTheme} title={t("თემა", "Theme")}>
              {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
        </div>
        <div className="auth-panel-col">
          <div className="auth-card">
            <div className="auth-title">{t("ახალი პაროლი", "New password")}</div>
            <div className="auth-sub">
              {t("აირჩიე ახალი პაროლი ანგარიშისთვის.", "Choose a new password for your account.")}
            </div>

            {done ? (
              <div className="plans-note">
                {t("პაროლი განახლდა. ახლა შეგიძლია შეხვიდე.", "Password updated. You can sign in now.")}
              </div>
            ) : (
              <form onSubmit={submit}>
                {error && <div className="auth-error">{error}</div>}
                <div className="field">
                  <label>{t("ელფოსტა", "Email")}</label>
                  <input
                    className="control"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                {!hasToken && (
                  <div className="field">
                    <label>{t("აღდგენის კოდი", "Reset code")}</label>
                    <input
                      className="control"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      required
                    />
                  </div>
                )}
                <div className="field">
                  <label>{t("ახალი პაროლი", "New password")}</label>
                  <input
                    className="control"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
                    autoFocus
                    autoComplete="new-password"
                  />
                </div>
                <div className="field">
                  <label>{t("გაიმეორე პაროლი", "Confirm password")}</label>
                  <input
                    className="control"
                    type="password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    required
                    minLength={6}
                    autoComplete="new-password"
                  />
                </div>
                <button className="btn btn-primary btn-block" disabled={busy || (!hasToken && code.length !== 6)}>
                  {busy ? "…" : t("პაროლის შენახვა", "Save password")}
                </button>
                <p className="auth-foot">
                  <Link to="/forgot-password">{t("ახალი კოდის მოთხოვნა", "Request a new code")}</Link>
                </p>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
