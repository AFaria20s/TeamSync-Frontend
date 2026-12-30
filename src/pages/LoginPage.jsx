import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Alert from "../components/ui/Alert";
import LanguageSelector from "../components/ui/LanguageSelector";
import ThemeToggle from "../components/ui/ThemeToggle";
import { useLanguage } from "../context/LanguageContext";
import SiteFooter from "../components/layout/SiteFooter";
import { api } from "../services/api";

export default function LoginPage() {
  const { token, signIn } = useAuth();
  const { t } = useLanguage();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [notice, setNotice] = useState("");
  if (token) return <Navigate to="/dashboard" replace />;
  async function submit(event) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setNotice("");
    const form = new FormData(event.currentTarget);
    try {
      await signIn({
        email: form.get("email"),
        password: form.get("password"),
      });
    } catch (reason) {
      setError(
        reason.status === 401 ? t("login.invalidCredentials") : t("login.error"),
      );
    } finally {
      setLoading(false);
    }
  }
  return (
    <>
      <div className="login-shell">
        <div className="login-visual">
          <div className="brand">
            <img src="/logo_teamsync.png" alt="TeamSync" />
            <span>
              Team<span>Sync</span>
            </span>
          </div>
          <div className="visual-content">
            <span className="eyebrow light">{t("login.eyebrow")}</span>
            <h1 dangerouslySetInnerHTML={{ __html: t("login.title") }} />
            <p>{t("login.description")}</p>
          </div>
        </div>
        <div className="login-form-area">
          <div className="login-tools">
            <ThemeToggle />
            <LanguageSelector />
          </div>
          <form className="login-form" onSubmit={submit}>
            <span className="eyebrow">{t("login.welcome")}</span>
            <h2>{t("login.heading")}</h2>
            <p>{t("login.subheading")}</p>
            <Alert message={error} />
            {notice && <p className="auth-message">{notice}</p>}
            <label>
              {t("login.email")}
              <input
                name="email"
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@team.com"
              />
            </label>
            <label>
              {t("login.password")}
              <input
                name="password"
                type="password"
                required
                placeholder="••••••••"
              />
            </label>
            <button className="primary-button login-button" disabled={loading}>
              {loading ? t("login.validating") : t("login.submit")}
            </button>
            <p className="auth-switch">
              <button type="button" className="auth-link-button" onClick={async () => {
                setError("");
                try {
                  await api.resendVerification(email);
                  setNotice(t("auth.verificationSent"));
                } catch (reason) {
                  setError(t("auth.resendError"));
                }
              }}>{t("auth.resendVerification")}</button>
            </p>
            <p className="auth-switch">
              {t("login.noAccount")}{" "}
              <Link to="/register">{t("login.register")}</Link>
            </p>
          </form>
        </div>
      </div>
      <SiteFooter />
    </>
  );
}
