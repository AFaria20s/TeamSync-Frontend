import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Alert from "../components/ui/Alert";
import LanguageSelector from "../components/ui/LanguageSelector";
import SiteFooter from "../components/layout/SiteFooter";
import { useLanguage } from "../context/LanguageContext";
import { api } from "../services/api";

// React StrictMode runs effects twice in development. Keep one request per token.
const verificationRequests = new Map();

export default function VerifyEmailPage() {
  const { t } = useLanguage();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const registeredEmail = searchParams.get("email") || "";
  const [status, setStatus] = useState(token ? "verifying" : "waiting");
  const [error, setError] = useState("");
  const [email, setEmail] = useState(registeredEmail);
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);

  useEffect(() => {
    if (!token) return;
    let active = true;
    if (!verificationRequests.has(token)) {
      verificationRequests.set(token, api.verifyEmail(token));
    }
    verificationRequests
      .get(token)
      .then(() => active && setStatus("verified"))
      .catch((reason) => {
        if (!active) return;
        setError(reason.message || t("verification.error"));
        setStatus("error");
      });
    return () => {
      active = false;
    };
  }, [token, t]);

  async function resend(event) {
    event.preventDefault();
    setError("");
    setResent(false);
    setResending(true);
    try {
      await api.resendVerification(email);
      setResent(true);
    } catch (reason) {
      setError(reason.message || t("verification.resendError"));
    } finally {
      setResending(false);
    }
  }

  const content = {
    verifying: [t("verification.loadingTitle"), t("verification.loadingDescription")],
    waiting: [t("verification.waitingTitle"), registeredEmail
      ? t("verification.waitingDescription", { email: registeredEmail })
      : t("verification.waitingDescriptionGeneric")],
    verified: [t("verification.successTitle"), t("verification.successDescription")],
    error: [t("verification.errorTitle"), t("verification.errorDescription")],
  }[status];

  return (
    <>
      <div className="login-shell">
        <div className="login-visual">
          <div className="brand"><img src="/logo_teamsync.png" alt="TeamSync" /><span>Team<span>Sync</span></span></div>
          <div className="visual-content">
            <span className="eyebrow light">{t("login.eyebrow")}</span>
            <h1 dangerouslySetInnerHTML={{ __html: t("login.title") }} />
            <p>{t("login.description")}</p>
          </div>
        </div>
        <div className="login-form-area">
          <div className="login-language"><LanguageSelector /></div>
          <div className="login-form">
            <span className="eyebrow">{t("verification.eyebrow")}</span>
            <h2>{content[0]}</h2>
            <p>{content[1]}</p>
            {error && <Alert message={error} />}
            {resent && <Alert message={t("verification.resent")} tone="success" />}
            {(status === "waiting" || status === "error") && (
              <form className="verification-resend" onSubmit={resend}>
                <label>
                  {t("login.email")}
                  <input value={email} onChange={(event) => setEmail(event.target.value)} type="email" required autoComplete="email" />
                </label>
                <button className="secondary-button" disabled={resending}>
                  {resending ? t("verification.resending") : t("verification.resend")}
                </button>
              </form>
            )}
            {status === "verified" && <Link className="primary-button login-button" to="/login">{t("verification.goToLogin")}</Link>}
          </div>
        </div>
      </div>
      <SiteFooter />
    </>
  );
}
