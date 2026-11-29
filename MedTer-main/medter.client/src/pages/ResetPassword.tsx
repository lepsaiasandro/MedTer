import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import api from "../api";
import { usePrefs } from "../i18n";

export default function ResetPassword() {
  const { t } = usePrefs();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState(() => params.get("email") ?? "");
  const [token, setToken] = useState(() => params.get("token") ?? "");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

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
        token,
        newPassword: password,
      });
      setDone(true);
      setTimeout(() => {
        window.dispatchEvent(new Event("medter:open-login"));
        navigate("/");
      }, 1500);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg || t("პაროლის შეცვლა ვერ მოხერხდა", "Could not reset password"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page" style={{ maxWidth: 420, margin: "40px auto", padding: "0 16px" }}>
      <h1 style={{ fontSize: 24, fontWeight: 800, marginBottom: 8 }}>
        {t("ახალი პაროლი", "New password")}
      </h1>
      <p style={{ color: "var(--muted)", marginBottom: 20, lineHeight: 1.5 }}>
        {t("აირჩიე ახალი პაროლი ანგარიშისთვის.", "Choose a new password for your account.")}
      </p>

      {done ? (
        <div className="plans-note">
          {t("პაროლი განახლდა. ახლა შეგიძლია შეხვიდე.", "Password updated. You can sign in now.")}
        </div>
      ) : (
        <form onSubmit={submit}>
          {error && <div className="auth-error" style={{ marginBottom: 12 }}>{error}</div>}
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
          {!params.get("token") && (
            <div className="field">
              <label>{t("აღდგენის კოდი", "Reset token")}</label>
              <input
                className="control"
                value={token}
                onChange={(e) => setToken(e.target.value)}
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
            />
          </div>
          <button className="btn btn-primary btn-block" disabled={busy || !token.trim()}>
            {busy ? "…" : t("პაროლის შენახვა", "Save password")}
          </button>
          <p className="auth-foot" style={{ marginTop: 16 }}>
            <Link to="/forgot-password">{t("ახალი ბმულის მოთხოვნა", "Request a new link")}</Link>
          </p>
        </form>
      )}
    </div>
  );
}
