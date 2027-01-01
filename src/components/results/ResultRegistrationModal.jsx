import { useState } from "react";
import Alert from "../ui/Alert";
import Icon from "../ui/Icon";
import { useLanguage } from "../../context/LanguageContext";
import { durationInputToIso } from "../../utils/resultTime";

const emptyMetrics = {
  position: "",
  finishTime: "",
  points: "",
  dnf: false,
};

export default function ResultRegistrationModal({
  athletes,
  initialAthleteIds = [],
  initialDescription = "",
  initialMetrics = emptyMetrics,
  singleSelection = false,
  submitLabel,
  onSubmit,
  onClose,
  error = "",
  submitting = false,
}) {
  const [athleteIds, setAthleteIds] = useState(() =>
    initialAthleteIds.map(String),
  );
  const [metricsByAthlete, setMetricsByAthlete] = useState(() =>
    Object.fromEntries(
      initialAthleteIds.map((id) => [
        String(id),
        { ...emptyMetrics, ...initialMetrics },
      ]),
    ),
  );
  const [description, setDescription] = useState(initialDescription);
  const { t } = useLanguage();

  function toggleAthlete(id) {
    const athleteId = String(id);
    setMetricsByAthlete((current) => ({
      ...current,
      [athleteId]: current[athleteId] || { ...emptyMetrics },
    }));
    setAthleteIds((current) => {
      if (singleSelection) return [athleteId];
      return current.includes(athleteId)
        ? current.filter((selectedId) => selectedId !== athleteId)
        : [...current, athleteId];
    });
  }

  function updateMetric(athleteId, name, value) {
    setMetricsByAthlete((current) => ({
      ...current,
      [athleteId]: {
        ...emptyMetrics,
        ...current[athleteId],
        [name]: value,
      },
    }));
  }

  return (
    <div className="modal-backdrop">
      <form
        className="modal result-registration-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="result-registration-title"
        onSubmit={(event) => {
          event.preventDefault();
          const athleteResults = athleteIds.map((athleteId) => {
            const metrics = metricsByAthlete[athleteId] || emptyMetrics;
            return {
              athleteId,
              position:
                metrics.position === "" ? null : Number(metrics.position),
              finishTime: durationInputToIso(metrics.finishTime),
              points: metrics.points === "" ? null : Number(metrics.points),
              dnf: Boolean(metrics.dnf),
            };
          });
          onSubmit({ athleteResults, description });
        }}
      >
        <Alert message={error} />
        <button
          type="button"
          className="modal-close"
          onClick={onClose}
          aria-label={t("common.cancel")}
        >
          ×
        </button>
        <span className="eyebrow">{t("results.entryEyebrow")}</span>
        <h2 id="result-registration-title">{submitLabel}</h2>
        <fieldset className="result-athlete-fieldset">
          <legend>{t("results.selectRiders")}</legend>
          {athletes.length ? (
            <div className="result-athlete-options">
              {athletes.map((athlete) => {
                const id = String(athlete.id);
                return (
                  <label className="result-athlete-option" key={id}>
                    <input
                      type={singleSelection ? "radio" : "checkbox"}
                      name="result-athlete"
                      checked={athleteIds.includes(id)}
                      onChange={() => toggleAthlete(id)}
                    />
                    <span className="result-athlete-option-copy">
                      <strong>
                        {athlete.name || athlete.email || athlete.id}
                      </strong>
                      {athlete.groupNames?.length > 0 && (
                        <small>{athlete.groupNames.join(" · ")}</small>
                      )}
                    </span>
                  </label>
                );
              })}
            </div>
          ) : (
            <p className="result-athlete-empty">
              {t("results.noEligibleRiders")}
            </p>
          )}
        </fieldset>
        {athleteIds.length > 0 && (
          <fieldset className="result-metrics-fieldset">
            <legend>{t("results.metricsPerRider")}</legend>
            <div className="result-athlete-metrics-list">
              {athleteIds.map((athleteId) => {
                const athlete = athletes.find(
                  (candidate) => String(candidate.id) === athleteId,
                );
                const metrics =
                  metricsByAthlete[athleteId] || emptyMetrics;
                const name =
                  athlete?.name || athlete?.email || athleteId;
                return (
                  <section
                    className="result-athlete-metrics"
                    key={athleteId}
                    aria-label={t("results.metricsForRider", { name })}
                  >
                    <h3>{name}</h3>
                    <div className="result-metrics-grid">
                      <label>
                        <span>{t("fields.position")}</span>
                        <input
                          type="number"
                          min="1"
                          step="1"
                          value={metrics.position}
                          onChange={(event) =>
                            updateMetric(
                              athleteId,
                              "position",
                              event.target.value,
                            )
                          }
                        />
                      </label>
                      <label>
                        <span>{t("fields.finishTime")}</span>
                        <input
                          type="text"
                          pattern="\\d+:[0-5]\\d:[0-5]\\d(?:\\.\\d{1,9})?"
                          placeholder="HH:MM:SS"
                          value={metrics.finishTime}
                          onChange={(event) =>
                            updateMetric(
                              athleteId,
                              "finishTime",
                              event.target.value,
                            )
                          }
                        />
                      </label>
                      <label>
                        <span>{t("fields.points")}</span>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={metrics.points}
                          onChange={(event) =>
                            updateMetric(
                              athleteId,
                              "points",
                              event.target.value,
                            )
                          }
                        />
                      </label>
                      <label className="result-dnf-option">
                        <input
                          type="checkbox"
                          checked={Boolean(metrics.dnf)}
                          onChange={(event) =>
                            updateMetric(
                              athleteId,
                              "dnf",
                              event.target.checked,
                            )
                          }
                        />
                        {t("fields.dnf")}
                      </label>
                    </div>
                  </section>
                );
              })}
            </div>
          </fieldset>
        )}
        <label className="result-description-field">
          {t("results.descriptionLabel")}
          <textarea
            value={description}
            maxLength={2000}
            rows={4}
            onChange={(event) => setDescription(event.target.value)}
          />
          <small>
            {t("results.descriptionHint")} {description.length}/2000
          </small>
        </label>
        <button
          className="primary-button modal-submit"
          type="submit"
          disabled={submitting || athleteIds.length === 0}
        >
          {submitLabel} <Icon name="arrow" size={15} />
        </button>
      </form>
    </div>
  );
}
