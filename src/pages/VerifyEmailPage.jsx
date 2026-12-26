import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import LanguageSelector from "../components/ui/LanguageSelector";
import SiteFooter from "../components/layout/SiteFooter";
import { api } from "../services/api";

export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const [status, setStatus] = useState("Verifying your email…");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const token = params.get("token");
    if (!token) {
      setFailed(true);
      setStatus("This verification link is missing its token.");
      return;
    }
    api.verifyEmail(token)
      .then((result) => setStatus(result.message || "Email verified. You can now sign in."))
      .catch((error) => {
        setFailed(true);
        setStatus(error.message || "This verification link is invalid or expired.");
      });
  }, [params]);

  return <>
    <div className="login-shell">
      <div className="login-visual">
        <div className="brand"><img src="/logo_teamsync.png" alt="TeamSync" /><span>Team<span>Sync</span></span></div>
        <div className="visual-content"><span className="eyebrow light">ACCOUNT SECURITY</span><h1>Verify your<br /><em>email.</em></h1><p>One quick step to open your TeamSync workspace.</p></div>
      </div>
      <div className="login-form-area">
        <div className="login-language"><LanguageSelector /></div>
        <div className="login-form">
          <span className="eyebrow">EMAIL VERIFICATION</span>
          <h2>{failed ? "Verification link issue" : "Check complete"}</h2>
          <p className="auth-message">{status}</p>
          <p className="auth-switch"><Link to="/login">Continue to sign in</Link></p>
        </div>
      </div>
    </div>
    <SiteFooter />
  </>;
}
