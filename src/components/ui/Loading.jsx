import { useLanguage } from "../../context/LanguageContext";

export default function Loading() {
  const { t } = useLanguage();
  return (
    <div className="loading">
      <span /> {t("common.loading")}
    </div>
  );
}
