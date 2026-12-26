import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Alert from "../components/ui/Alert";
import LanguageSelector from "../components/ui/LanguageSelector";
import { useLanguage } from "../context/LanguageContext";
import SiteFooter from "../components/layout/SiteFooter";
import { api } from "../services/api";

export default function RegisterPage() {
  const { token, signUp } = useAuth();
  const { t } = useLanguage();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState("");
  const [message, setMessage] = useState("");

  if (token) return <Navigate to="/dashboard" replace />;

  async function submit(event) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");
    const form = new FormData(event.currentTarget);
    try {
      const email = form.get("email");
      const result = await signUp({
        managerName: form.get("managerName"),
        email,
        password: form.get("password"),
        teamName: form.get("teamName"),
      });
      setRegisteredEmail(email);
      setMessage(result.message || "Check your email for a verification link.");
    } catch (reason) {
      setError(reason.message || t("register.error"));
    } finally {
      setLoading(false);
    }
  }

  async function resend() {
    setError("");
    try {
      const result = await api.resendVerification(registeredEmail);
      setMessage(result.message);
    } catch (reason) {
      setError(reason.message || "Could not resend the verification email.");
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
          <div className="login-language">
            <LanguageSelector />
          </div>
          <form className="login-form" onSubmit={submit}>
            <span className="eyebrow">{t("register.welcome")}</span>
            <h2>{t("register.heading")}</h2>
            <p>{t("register.subheading")}</p>
            <Alert message={error} />
            {message && <p className="auth-message">{message}</p>}
            {registeredEmail ? (
              <>
                <button type="button" className="primary-button login-button" onClick={resend}>
                  Resend verification email
                </button>
                <p className="auth-switch"><Link to="/login">Return to sign in</Link></p>
              </>
            ) : <>
            <label>
              {t("register.managerName")}
              <input
                name="managerName"
                type="text"
                required
                autoComplete="name"
              />
            </label>
            <label>
              {t("register.teamName")}
              <input
                name="teamName"
                type="text"
                required
                autoComplete="organization"
              />
            </label>
            <label>
              {t("login.email")}
              <input
                name="email"
                type="email"
                required
                placeholder="name@team.com"
                autoComplete="email"
              />
            </label>
            <label>
              {t("login.password")}
              <input
                name="password"
                type="password"
                required
                placeholder="••••••••"
                autoComplete="new-password"
              />
            </label>
            <button className="primary-button login-button" disabled={loading}>
              {loading ? t("register.creating") : t("register.submit")}
            </button>
            <p className="auth-switch">
              {t("register.hasAccount")}{" "}
              <Link to="/login">{t("register.signIn")}</Link>
            </p>
            </>}
          </form>
        </div>
      </div>
      <SiteFooter />
    </>
  );
}
