import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import api from "../api";
import { usePrefs } from "../i18n";

export default function ForgotPassword() {
  const { t } = usePrefs();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [devToken, setDevToken] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setDevToken(null);
    try {
      const { data } = await api.post<{ message?: string; resetToken?: string | null }>("/auth/forgot-password", {
        email: email.trim(),
      });
      setDone(true);
      if (data.resetToken) setDevToken(data.resetToken);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg || t("მოთხოვნა ვერ გაიგზავნა", "Could not send the request"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page" style={{ maxWidth: 420, margin: "40px auto", padding: "0 16px" }}>
      <h1 style={{ fontSize: 24, fontWeight: 800, marginBottom: 8 }}>
        {t("პაროლის აღდგენა", "Reset password")}
      </h1>
      <p style={{ color: "var(--muted)", marginBottom: 20, lineHeight: 1.5 }}>
        {t(
          "შეიყვანე ანგარიშის ელფოსტა. თუ ანგარიში არსებობს, გამოგიგზავნი აღდგენის ბმულს.",
          "Enter your account email. If it exists, we will send a reset link."
        )}
      </p>

      {done ? (
        <div className="plans-note">
          {t(
            "თუ ეს ელფოსტა რეგისტრირებულია, აღდგენის ინსტრუქცია გამოგზავნილია.",
            "If that email is registered, reset instructions were sent."
          )}
          {devToken && (
            <p style={{ marginTop: 12 }}>
              <Link to={`/reset-password?email=${encodeURIComponent(email.trim())}&token=${encodeURIComponent(devToken)}`}>
                {t("განვითარების ბმული", "Dev reset link")}
              </Link>
            </p>
          )}
          <p style={{ marginTop: 12 }}>
            <Link to="/">{t("მთავარზე დაბრუნება", "Back to home")}</Link>
          </p>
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
              autoFocus
              placeholder="you@example.com"
            />
          </div>
          <button className="btn btn-primary btn-block" disabled={busy || !email.trim()}>
            {busy ? "…" : t("ბმულის გაგზავნა", "Send reset link")}
          </button>
          <p className="auth-foot" style={{ marginTop: 16 }}>
            <Link to="/">{t("უკან", "Back")}</Link>
          </p>
        </form>
      )}
    </div>
  );
}
