import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import LanguageSelector from "../components/ui/LanguageSelector";
import ThemeToggle from "../components/ui/ThemeToggle";
import SiteFooter from "../components/layout/SiteFooter";
import { api } from "../services/api";
import { useLanguage } from "../context/LanguageContext";

export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const { t } = useLanguage();
  const [statusKey, setStatusKey] = useState("auth.verifyingEmail");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const token = params.get("token");
    if (!token) {
      setFailed(true);
      setStatusKey("auth.verificationMissingToken");
      return;
    }
    api.verifyEmail(token)
      .then(() => setStatusKey("auth.verificationSuccess"))
      .catch(() => {
        setFailed(true);
        setStatusKey("auth.verificationInvalid");
      });
  }, [params]);

  return <>
    <div className="login-shell">
      <div className="login-visual">
        <div className="brand"><img src="/logo_teamsync.png" alt="TeamSync" /><span>Team<span>Sync</span></span></div>
        <div className="visual-content"><span className="eyebrow light">{t("auth.securityEyebrow")}</span><h1 dangerouslySetInnerHTML={{ __html: t("auth.verifyTitle") }} /><p>{t("auth.verifyDescription")}</p></div>
      </div>
      <div className="login-form-area">
        <div className="login-tools"><ThemeToggle /><LanguageSelector /></div>
        <div className="login-form">
          <span className="eyebrow">{t("auth.emailVerification")}</span>
          <h2>
            {failed
              ? t("auth.verificationIssue")
              : statusKey === "auth.verifyingEmail"
                ? t("auth.verificationChecking")
                : t("auth.verificationComplete")}
          </h2>
          <p className="auth-message">{t(statusKey)}</p>
          <p className="auth-switch"><Link to="/login">{t("auth.continueSignIn")}</Link></p>
        </div>
      </div>
    </div>
    <SiteFooter />
  </>;
}
