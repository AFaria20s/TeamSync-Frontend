import { useTheme } from "../../context/ThemeContext";
import { useLanguage } from "../../context/LanguageContext";
import Icon from "./Icon";

export default function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const { t } = useLanguage();
  const isDark = theme === "dark";

  return (
    <button
      className="theme-toggle"
      type="button"
      onClick={toggleTheme}
      aria-label={t(isDark ? "common.switchToLight" : "common.switchToDark")}
      aria-pressed={isDark}
      title={t(isDark ? "common.switchToLight" : "common.switchToDark")}
    >
      <Icon name={isDark ? "sun" : "moon"} size={16} />
    </button>
  );
}
