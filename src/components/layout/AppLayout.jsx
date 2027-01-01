import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import Icon from "../ui/Icon";
import LanguageSelector from "../ui/LanguageSelector";
import ThemeToggle from "../ui/ThemeToggle";
import Alert from "../ui/Alert";
import { useLanguage } from "../../context/LanguageContext";
import SiteFooter from "./SiteFooter";

const links = [
  ["/dashboard", "nav.overview", "grid"],
  ["/athletes", "nav.athletes", "user"],
  ["/competitions", "nav.competitions", "calendar"],
  ["/results", "nav.results", "activity"],
  ["/groups", "nav.groups", "users"],
  ["/staff", "nav.staff", "briefcase"],
  ["/sponsors", "nav.sponsors", "star"],
  ["/disciplines", "nav.disciplines", "target"],
  ["/roles", "nav.roles", "award"],
  ["/addresses", "nav.addresses", "pin"],
];

export default function AppLayout() {
  const { manager, team, teamError, signOut } = useAuth();
  const { t } = useLanguage();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef(null);
  const pageLabel =
    pathname === "/settings"
      ? "nav.settings"
      : links.find(([to]) => to === pathname)?.[1] || "nav.overview";

  useEffect(() => {
    if (!menuOpen) return undefined;
    function closeOnEscape(event) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [menuOpen]);

  useEffect(() => {
    if (!accountMenuOpen) return undefined;
    function closeOutside(event) {
      if (!accountMenuRef.current?.contains(event.target)) {
        setAccountMenuOpen(false);
      }
    }
    function closeOnEscape(event) {
      if (event.key === "Escape") {
        setAccountMenuOpen(false);
        accountMenuRef.current?.querySelector("button")?.focus();
      }
    }
    document.addEventListener("pointerdown", closeOutside);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [accountMenuOpen]);

  return (
    <div className="app-shell">
      <aside
        id="app-navigation"
        className={`sidebar${menuOpen ? " is-open" : ""}`}
        aria-label={t("nav.teamManagement")}
      >
        <NavLink
          to="/dashboard"
          className="brand"
          onClick={() => setMenuOpen(false)}
        >
          <img src="/logo_teamsync.png" alt="TeamSync" />
          <span>
            Team<span>Sync</span>
          </span>
        </NavLink>
        <div className="sidebar-nav">
          <nav aria-label={t("nav.teamManagement")}>
            <p className="nav-caption">{t("nav.teamManagement")}</p>
            {links.map(([to, label, icon]) => (
              <NavLink
                key={to}
                to={to}
                end={to === "/dashboard"}
                className={({ isActive }) =>
                  isActive ? "nav-item active" : "nav-item"
                }
                onClick={() => setMenuOpen(false)}
              >
                <Icon name={icon} />
                <span>{t(label)}</span>
              </NavLink>
            ))}
          </nav>
        </div>
      </aside>
      {menuOpen && (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label={t("nav.closeNavigation")}
          onClick={() => setMenuOpen(false)}
        />
      )}
      <main className="main-content">
      <header className="topbar">
          <div className="topbar-leading">
            <button
              type="button"
              className="navigation-toggle"
              aria-label={t(
                menuOpen ? "nav.closeNavigation" : "nav.openNavigation",
              )}
              aria-expanded={menuOpen}
              aria-controls="app-navigation"
              onClick={() => setMenuOpen((open) => !open)}
            >
              <Icon name={menuOpen ? "close" : "menu"} size={19} />
            </button>
            <div className="topbar-context">
              <strong>{t(pageLabel)}</strong>
              {team?.name && <span>{team.name}</span>}
            </div>
          </div>
          <div className="topbar-actions">
            <ThemeToggle />
            <LanguageSelector compact />
            <div className="manager-menu" ref={accountMenuRef}>
              <button
                type="button"
                className="manager-chip"
                aria-label={manager?.name || t("nav.team")}
                aria-expanded={accountMenuOpen}
                aria-controls="manager-menu-panel"
                onClick={() => setAccountMenuOpen((open) => !open)}
              >
                <span className="avatar">
                  {manager?.profilePicUrl ? (
                    <img src={manager.profilePicUrl} alt="" />
                  ) : (
                    manager?.name?.slice(0, 2).toUpperCase() || "TM"
                  )}
                </span>
                <span>{manager?.name || t("nav.team")}</span>
                <Icon name="chevronDown" size={14} />
              </button>
              <div
                id="manager-menu-panel"
                className="manager-menu-panel"
                hidden={!accountMenuOpen}
              >
                <div className="manager-menu-heading">
                  <strong>{manager?.name || t("nav.team")}</strong>
                  {manager?.email && <span>{manager.email}</span>}
                </div>
                <NavLink
                  to="/settings"
                  className="manager-menu-item"
                  onClick={() => setAccountMenuOpen(false)}
                >
                  <Icon name="settings" size={16} />
                  <span>{t("nav.settings")}</span>
                </NavLink>
                <button
                  type="button"
                  className="manager-menu-item"
                  onClick={signOut}
                >
                  <Icon name="logout" size={16} />
                  <span>{t("nav.logout")}</span>
                </button>
              </div>
            </div>
          </div>
        </header>
        {teamError && (
          <Alert message={t("resource.backendError", { status: "" })} />
        )}
        <Outlet />
        <SiteFooter />
      </main>
    </div>
  );
}
