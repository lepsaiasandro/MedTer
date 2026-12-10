import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../api";
import { usePrefs } from "../i18n";
import { Sun, Moon, ArrowLeft } from "../components/icons";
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

function passwordError(message: string | undefined, t: (ka: string, en: string) => string) {
  if (!message) return t("პაროლის აღდგენა ვერ მოხერხდა", "Could not reset password");
  if (/at least 6/i.test(message)) return t("პაროლი მინიმუმ 6 სიმბოლოა", "Password must be at least 6 characters");
  if (/invalid or expired reset code/i.test(message)) return t("კოდი არასწორია ან ვადაგასულია", "The code is invalid or expired");
  if (/invalid or expired reset link/i.test(message)) return t("ბმული არასწორია ან ვადაგასულია", "The reset link is invalid or expired");
  return message;
}

export default function ForgotPassword() {
  const { t } = usePrefs();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<"email" | "reset" | "done">("email");
  const [error, setError] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [devToken, setDevToken] = useState<string | null>(null);

  const requestCode = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { data } = await api.post<{
        message?: string;
        resetToken?: string | null;
        devCode?: string | null;
      }>("/auth/forgot-password", { email: email.trim() });
      setDevCode(data.devCode ?? null);
      setDevToken(data.resetToken ?? null);
      if (data.devCode) setCode(data.devCode);
      setStep("reset");
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg || t("მოთხოვნა ვერ გაიგზავნა", "Could not send the request"));
    } finally {
      setBusy(false);
    }
  };

  const submitReset = async (e: FormEvent) => {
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
        code: code.trim(),
        newPassword: password,
      });
      setStep("done");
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
        <Link to="/" className="auth-page-back">
          <ArrowLeft size={16} />
          {t("უკან", "Back")}
        </Link>
        <div className="auth-brand-top">
          <img src={logoIcon} alt="" className="auth-brand-logo" />
          <div className="logo-name" style={{ fontSize: 26, color: "#fff" }}>Med<span style={{ color: "#93c5fd" }}>Ter</span></div>
        </div>
        <h1 className="auth-brand-headline">
          {t("პაროლის აღდგენა", "Reset your password")}
        </h1>
        <p className="auth-brand-copy">
          {t(
            "შეიყვანე ელფოსტა, შემდეგ კოდი და ახალი პაროლი.",
            "Enter your email, then the code and a new password."
          )}
        </p>
        <p className="auth-brand-foot">© MedTer</p>
      </aside>

      <div className="auth-wrap auth-wrap--panel">
        <div className="auth-side-head">
          <Link to="/" className="auth-page-back auth-page-back--side">
            <ArrowLeft size={16} />
            {t("უკან", "Back")}
          </Link>
          <AuthPrefs />
        </div>
        <div className="auth-panel-col">
          <div className="auth-card">
            <div className="auth-logo auth-logo--mobile">
              <img src={logoIcon} alt="" className="logo-mark-img" />
              <span className="logo-name">Med<span>Ter</span></span>
            </div>
            <div className="auth-title">{t("დაგავიწყდა პაროლი?", "Forgot password?")}</div>
            <div className="auth-sub">
              {step === "email"
                ? t("შეიყვანე ანგარიშის ელფოსტა. გამოგიგზავნით 6-ნიშნა კოდს.", "Enter your account email. We will send a 6-digit code.")
                : step === "reset"
                  ? t("შეიყვანე კოდი და აირჩიე ახალი პაროლი.", "Enter the code and choose a new password.")
                  : t("პაროლი განახლდა. ახლა შეგიძლია შეხვიდე.", "Password updated. You can sign in now.")}
            </div>

            {error && <div className="auth-error">{error}</div>}

            {step === "done" && (
              <div className="plans-note">
                {t("პაროლი განახლდა. ახლა შეგიძლია შეხვიდე.", "Password updated. You can sign in now.")}
              </div>
            )}

            {step === "email" && (
              <form onSubmit={requestCode}>
                <div className="field">
                  <label>{t("ელფოსტა", "Email")}</label>
                  <input
                    className="control"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoFocus
                    placeholder="you@example.com"
                  />
                </div>
                <button className="btn btn-primary btn-block" disabled={busy || !email.trim()}>
                  {busy ? "…" : t("კოდის გაგზავნა", "Send code")}
                </button>
                <p className="auth-foot">
                  <Link to="/">{t("შესვლაზე დაბრუნება", "Back to sign in")}</Link>
                </p>
              </form>
            )}

            {step === "reset" && (
              <form onSubmit={submitReset}>
                <p style={{ fontSize: 13.5, color: "var(--muted)", marginBottom: 14 }}>
                  {t("ელფოსტა", "Email")}: <b style={{ color: "var(--text)" }}>{email.trim()}</b>
                </p>
                {devCode && (
                  <p style={{ fontSize: 13.5, marginBottom: 14 }}>
                    {t("აღდგენის კოდი", "Reset code")}: <b>{devCode}</b>
                  </p>
                )}
                {devToken && (
                  <p style={{ marginBottom: 14, fontSize: 13.5 }}>
                    <Link to={`/reset-password?email=${encodeURIComponent(email.trim())}&token=${encodeURIComponent(devToken)}`}>
                      {t("აღდგენის ბმულით გაგრძელება", "Continue with the reset link")}
                    </Link>
                  </p>
                )}
                <div className="field">
                  <label>{t("კოდი", "Code")}</label>
                  <input
                    className="control"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="000000"
                    required
                    autoFocus={!devCode}
                  />
                </div>
                <div className="field">
                  <label>{t("ახალი პაროლი", "New password")}</label>
                  <input
                    className="control"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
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
                <button className="btn btn-primary btn-block" disabled={busy || code.length !== 6}>
                  {busy ? "…" : t("პაროლის შენახვა", "Save password")}
                </button>
                <button
                  type="button"
                  className="btn btn-text btn-sm"
                  style={{ marginTop: 10 }}
                  disabled={busy}
                  onClick={() => {
                    setStep("email");
                    setError("");
                    setCode("");
                    setPassword("");
                    setConfirm("");
                  }}
                >
                  {t("სხვა ელფოსტა", "Use a different email")}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
