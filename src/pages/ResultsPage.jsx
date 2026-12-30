import { useEffect, useMemo, useState } from "react";
import Alert from "../components/ui/Alert";
import Icon from "../components/ui/Icon";
import Loading from "../components/ui/Loading";
import PageHeader from "../components/ui/PageHeader";
import { useLanguage } from "../context/LanguageContext";
import { api } from "../services/api";
import {
  formatDuration,
  parseDurationSeconds,
} from "../utils/resultTime";

function relationId(value) {
  return value && typeof value === "object" ? value.id : value;
}

function valueForMetric(result, metric) {
  if (metric === "position") {
    if (result.dnf) return null;
    const position = Number(result.position);
    return Number.isFinite(position) && position > 0 ? position : null;
  }
  if (metric === "points") {
    const points = Number(result.points);
    return result.points !== null &&
      result.points !== undefined &&
      Number.isFinite(points)
      ? points
      : null;
  }
  return result.dnf ? null : parseDurationSeconds(result.finishTime);
}

function formatMetric(value, metric, language) {
  if (value === null || value === undefined || !Number.isFinite(value))
    return "—";
  if (metric === "finishTime") return formatDuration(value, language);
  return new Intl.NumberFormat(language, {
    maximumFractionDigits: metric === "position" ? 1 : 2,
  }).format(value);
}

function ResultsTrendChart({ rows, metric, language, t }) {
  const competitions = new Map();
  rows.forEach((row) => {
    if (!row.competitionDate || !row.competitionId) return;
    const key = String(row.competitionId);
    const current = competitions.get(key) || {
      competitionId: key,
      competitionName: row.competitionName,
      competitionDate: row.competitionDate,
      values: [],
    };
    const value = valueForMetric(row, metric);
    if (value !== null) current.values.push(value);
    competitions.set(key, current);
  });

  const series = [...competitions.values()]
    .map((competition) => ({
      ...competition,
      value:
        competition.values.length === 0
          ? null
          : metric === "points"
            ? competition.values.reduce((total, value) => total + value, 0)
            : competition.values.reduce((total, value) => total + value, 0) /
              competition.values.length,
    }))
    .filter((point) => point.value !== null)
    .sort((left, right) =>
      left.competitionDate.localeCompare(right.competitionDate),
    );

  if (series.length === 0)
    return <div className="results-chart-empty">{t("results.noChartData")}</div>;

  const width = 760;
  const height = 265;
  const left = 54;
  const right = 18;
  const top = 18;
  const bottom = 44;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const visualValues = series.map((point) =>
    metric !== "points" ? -point.value : point.value,
  );
  const minimum = Math.min(...visualValues);
  const maximum = Math.max(...visualValues);
  const span = maximum - minimum || 1;
  const coordinates = series.map((point, index) => {
    const value = metric !== "points" ? -point.value : point.value;
    return {
      ...point,
      x:
        series.length === 1
          ? left + plotWidth / 2
          : left + (index / (series.length - 1)) * plotWidth,
      y: top + ((maximum - value) / span) * plotHeight,
    };
  });
  const path = coordinates
    .map((point, index) => `${index === 0 ? "M" : "L"}${point.x},${point.y}`)
    .join(" ");
  const dateFormatter = new Intl.DateTimeFormat(language, {
    day: "numeric",
    month: "short",
  });
  const labelStep = Math.max(1, Math.ceil(coordinates.length / 6));

  return (
    <div className="results-chart-wrap">
      <svg
        className="results-chart"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={t("results.trendChart")}
      >
        {[0, 1, 2, 3].map((tick) => {
          const ratio = tick / 3;
          const y = top + ratio * plotHeight;
          const value =
            maximum - ratio * span;
          const displayValue = metric !== "points" ? -value : value;
          return (
            <g key={tick}>
              <line x1={left} x2={width - right} y1={y} y2={y} />
              <text x={left - 9} y={y + 4} textAnchor="end">
                {formatMetric(displayValue, metric, language)}
              </text>
            </g>
          );
        })}
        <path className="results-chart-line" d={path} />
        {coordinates.map((point, index) => (
          <g key={point.competitionId}>
            <circle cx={point.x} cy={point.y} r="4.5">
              <title>
                {`${point.competitionName} · ${dateFormatter.format(
                  new Date(`${point.competitionDate}T12:00:00`),
                )} · ${formatMetric(point.value, metric, language)}`}
              </title>
            </circle>
            {(index % labelStep === 0 || index === coordinates.length - 1) && (
              <text
                className="results-chart-date"
                x={point.x}
                y={height - 13}
                textAnchor="middle"
              >
                {dateFormatter.format(
                  new Date(`${point.competitionDate}T12:00:00`),
                )}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}

export default function ResultsPage() {
  const [results, setResults] = useState([]);
  const [athletes, setAthletes] = useState([]);
  const [competitions, setCompetitions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [athleteId, setAthleteId] = useState("all");
  const [disciplineId, setDisciplineId] = useState("all");
  const [metric, setMetric] = useState("position");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [query, setQuery] = useState("");
  const [regexMode, setRegexMode] = useState(false);
  const { t, language } = useLanguage();

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.allSettled([
      api.list("results"),
      api.list("athletes"),
      api.list("results/competitions"),
    ]).then(([resultResponse, athleteResponse, competitionResponse]) => {
      if (!active) return;
      const failures = [];
      if (resultResponse.status === "fulfilled")
        setResults(resultResponse.value);
      else failures.push(resultResponse.reason);
      if (athleteResponse.status === "fulfilled")
        setAthletes(athleteResponse.value);
      else failures.push(athleteResponse.reason);
      if (competitionResponse.status === "fulfilled")
        setCompetitions(competitionResponse.value);
      else failures.push(competitionResponse.reason);
      setError(
        failures.length
          ? t("resource.backendError", {
              status: failures[0].status
                ? ` (HTTP ${failures[0].status})`
                : "",
            })
          : "",
      );
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [t]);

  const athleteById = useMemo(
    () => new Map(athletes.map((athlete) => [String(athlete.id), athlete])),
    [athletes],
  );
  const competitionById = useMemo(
    () =>
      new Map(
        competitions.map((competition) => [
          String(competition.id),
          competition,
        ]),
      ),
    [competitions],
  );
  const disciplineOptions = useMemo(
    () =>
      [
        ...new Map(
          competitions
            .map((competition) => {
              const discipline =
                competition.discipline ||
                (competition.disciplineId
                  ? { id: competition.disciplineId }
                  : null);
              return discipline?.id
                ? [String(discipline.id), discipline]
                : null;
            })
            .filter(Boolean),
        ).values(),
      ].sort((left, right) =>
        String(left.name || "").localeCompare(
          String(right.name || ""),
          language,
        ),
      ),
    [competitions, language],
  );
  const rows = useMemo(
    () =>
      results.map((result) => {
        const athleteId = relationId(result.athleteId ?? result.athlete);
        const competitionId = relationId(
          result.competitionId ?? result.competition,
        );
        const competition = competitionById.get(String(competitionId));
        const discipline =
          competition?.discipline ||
          (competition?.disciplineId
            ? { id: competition.disciplineId }
            : null);
        return {
          ...result,
          athleteId,
          athleteName:
            result.athleteName ||
            result.athlete?.name ||
            athleteById.get(String(athleteId))?.name ||
            t("fields.athlete"),
          competitionId,
          competitionName:
            result.competitionName ||
            result.competition?.name ||
            competition?.name ||
            "—",
          competitionDate:
            result.competitionDate || competition?.competitionDate || "",
          competitionLocation:
            typeof competition?.location === "string"
              ? competition.location
              : competition?.location?.name ||
                competition?.location?.city ||
                "",
          disciplineId: discipline?.id,
          disciplineName:
            discipline?.name || t("results.unknownDiscipline"),
        };
      }),
    [athleteById, competitionById, results, t],
  );
  const searchMatcher = useMemo(() => {
    const term = query.trim();
    if (!term) return { matches: () => true, error: "" };
    if (regexMode) {
      try {
        const expression = new RegExp(term, "i");
        return {
          matches: (value) => expression.test(String(value || "")),
          error: "",
        };
      } catch {
        return {
          matches: () => false,
          error: t("results.invalidRegex"),
        };
      }
    }

    const normalized = term.toLocaleLowerCase(language);
    return {
      matches: (value) =>
        String(value || "")
          .toLocaleLowerCase(language)
          .includes(normalized),
      error: "",
    };
  }, [language, query, regexMode, t]);
  const filteredRows = useMemo(
    () =>
      rows
        .filter((row) => athleteId === "all" || String(row.athleteId) === athleteId)
        .filter(
          (row) =>
            disciplineId === "all" ||
            String(row.disciplineId) === disciplineId,
        )
        .filter(
          (row) =>
            (!fromDate || (row.competitionDate && row.competitionDate >= fromDate)) &&
            (!toDate || (row.competitionDate && row.competitionDate <= toDate)),
        )
        .filter((row) => {
          const dateText = row.competitionDate
            ? new Intl.DateTimeFormat(language, {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
              }).format(new Date(`${row.competitionDate}T12:00:00`))
            : "";
          return searchMatcher.matches(
            [
              row.athleteName,
              row.competitionName,
              row.competitionLocation,
              row.disciplineName,
              row.competitionDate,
              dateText,
              row.position,
              row.finishTime,
              row.points,
              row.dnf ? t("fields.dnf") : t("results.finishedStatus"),
            ]
              .filter((value) => value !== null && value !== undefined && value !== "")
              .join(" "),
          );
        })
        .sort((left, right) =>
          String(right.competitionDate).localeCompare(
            String(left.competitionDate),
          ),
        ),
    [athleteId, disciplineId, fromDate, language, rows, searchMatcher, t, toDate],
  );
  const metricRows = filteredRows.filter((row) => !row.dnf);
  const positionedRows = metricRows.filter((row) => Number(row.position) > 0);
  const totalPoints = filteredRows.reduce(
    (total, row) => total + (Number(row.points) || 0),
    0,
  );
  const averagePosition = positionedRows.length
    ? positionedRows.reduce((total, row) => total + Number(row.position), 0) /
      positionedRows.length
    : null;
  const podiums = positionedRows.filter(
    (row) => Number(row.position) <= 3,
  ).length;
  const wins = positionedRows.filter((row) => Number(row.position) === 1).length;
  const finishRate = filteredRows.length
    ? (filteredRows.filter((row) => !row.dnf).length / filteredRows.length) *
      100
    : 0;
  const athletesRepresented = new Set(
    filteredRows.map((row) => String(row.athleteId)),
  ).size;
  const disciplineSummaries = useMemo(() => {
    const summary = new Map();
    filteredRows.forEach((row) => {
      const key = String(row.disciplineId || "unknown");
      const value = summary.get(key) || {
        name: row.disciplineName,
        competitions: new Set(),
        results: 0,
        points: 0,
        wins: 0,
        podiums: 0,
        positions: [],
        bestTimes: [],
      };
      value.results += 1;
      if (row.competitionId) value.competitions.add(String(row.competitionId));
      value.points += Number(row.points) || 0;
      if (!row.dnf && Number(row.position) === 1) value.wins += 1;
      if (!row.dnf && Number(row.position) > 0) {
        value.positions.push(Number(row.position));
        if (Number(row.position) <= 3) value.podiums += 1;
      }
      const finishTime = row.dnf
        ? null
        : parseDurationSeconds(row.finishTime);
      if (finishTime !== null) value.bestTimes.push(finishTime);
      summary.set(key, value);
    });
    return [...summary.values()]
      .map((value) => ({
        ...value,
        averagePosition: value.positions.length
          ? value.positions.reduce((total, position) => total + position, 0) /
            value.positions.length
          : null,
        bestTime: value.bestTimes.length
          ? Math.min(...value.bestTimes)
          : null,
      }))
      .sort((left, right) => left.name.localeCompare(right.name, language));
  }, [filteredRows, language]);
  const chartRows = useMemo(
    () => [...filteredRows].reverse(),
    [filteredRows],
  );
  const latestResults = filteredRows.slice(0, 12);
  const numberFormat = new Intl.NumberFormat(language, {
    maximumFractionDigits: 2,
  });

  if (loading) return <Loading />;

  return (
    <div className="page results-page">
      <PageHeader
        eyebrow={t("results.eyebrow")}
        title={t("nav.results")}
        description={t("results.description")}
      />
      {error && <Alert message={error} />}

      <section className="content-card results-filter-card">
        <div className="results-filter-heading">
          <div>
            <span className="eyebrow">{t("results.filtersEyebrow")}</span>
            <h2>{t("results.exploreResults")}</h2>
          </div>
          <button
            type="button"
            className="text-button"
            onClick={() => {
              setAthleteId("all");
              setDisciplineId("all");
              setMetric("position");
              setFromDate("");
              setToDate("");
              setQuery("");
              setRegexMode(false);
            }}
          >
            {t("results.resetFilters")}
          </button>
        </div>
        <div className="results-search">
          <div className="groups-search-row">
            <label className="groups-search-box">
              <Icon name="search" size={17} />
              <span className="groups-visually-hidden">
                {t("results.search")}
              </span>
              <input
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("results.searchPlaceholder")}
              />
              {query && (
                <button
                  type="button"
                  className="groups-clear-search"
                  onClick={() => setQuery("")}
                  aria-label={t("results.clearSearch")}
                >
                  ×
                </button>
              )}
            </label>
            <button
              type="button"
              className={`groups-regex-toggle${regexMode ? " active" : ""}`}
              aria-pressed={regexMode}
              aria-label={t("results.regexHint")}
              title={t("results.regexHint")}
              onClick={() => setRegexMode((current) => !current)}
            >
              .* <span>{t("results.regex")}</span>
            </button>
          </div>
          {searchMatcher.error && (
            <p className="groups-filter-error" role="alert">
              {searchMatcher.error}
            </p>
          )}
        </div>
        <div className="results-filter-grid">
          <label>
            {t("results.selectAthlete")}
            <select
              value={athleteId}
              onChange={(event) => setAthleteId(event.target.value)}
            >
              <option value="all">{t("results.allAthletes")}</option>
              {athletes.map((athlete) => (
                <option key={athlete.id} value={athlete.id}>
                  {athlete.name || athlete.email || athlete.id}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("fields.discipline")}
            <select
              value={disciplineId}
              onChange={(event) => setDisciplineId(event.target.value)}
            >
              <option value="all">{t("results.allDisciplines")}</option>
              {disciplineOptions.map((discipline) => (
                <option key={discipline.id} value={discipline.id}>
                  {discipline.name || t("results.unknownDiscipline")}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("results.chartMetric")}
            <select
              value={metric}
              onChange={(event) => setMetric(event.target.value)}
            >
              <option value="position">{t("results.positionMetric")}</option>
              <option value="points">{t("results.pointsMetric")}</option>
              <option value="finishTime">{t("results.timeMetric")}</option>
            </select>
          </label>
          <label>
            {t("results.fromDate")}
            <input
              type="date"
              value={fromDate}
              onChange={(event) => setFromDate(event.target.value)}
            />
          </label>
          <label>
            {t("results.toDate")}
            <input
              type="date"
              value={toDate}
              min={fromDate || undefined}
              onChange={(event) => setToDate(event.target.value)}
            />
          </label>
        </div>
      </section>

      <section className="results-metric-grid" aria-label={t("results.metrics")}>
        <article className="results-metric-card">
          <span>{t("results.totalResults")}</span>
          <strong>{filteredRows.length}</strong>
          <small>{t("results.inSelectedPeriod")}</small>
        </article>
        <article className="results-metric-card">
          <span>{t("results.athletes")}</span>
          <strong>{athletesRepresented}</strong>
          <small>{t("results.withRecordedResults")}</small>
        </article>
        <article className="results-metric-card">
          <span>{t("results.points")}</span>
          <strong>{numberFormat.format(totalPoints)}</strong>
          <small>{t("results.accumulatedPoints")}</small>
        </article>
        <article className="results-metric-card">
          <span>{t("results.podiums")}</span>
          <strong>{podiums}</strong>
          <small>{t("results.winsCount", { count: wins })}</small>
        </article>
        <article className="results-metric-card">
          <span>{t("results.averagePosition")}</span>
          <strong>
            {averagePosition === null ? "—" : numberFormat.format(averagePosition)}
          </strong>
          <small>
            {t("results.finishRate", {
              rate: `${numberFormat.format(finishRate)}%`,
            })}
          </small>
        </article>
      </section>

      <section className="content-card results-chart-card">
        <div className="results-section-heading">
          <div>
            <span className="eyebrow">{t("results.progress")}</span>
            <h2>
              {athleteId === "all"
                ? t("results.teamTrend")
                : t("results.athleteTrend", {
                    name:
                      athleteById.get(athleteId)?.name ||
                      t("fields.athlete"),
                  })}
            </h2>
          </div>
          <span className="results-chart-unit">
            {metric === "position"
              ? t("results.positionMetric")
              : metric === "points"
                ? t("results.pointsMetric")
                : t("results.timeMetric")}
          </span>
        </div>
        <ResultsTrendChart
          rows={chartRows}
          metric={metric}
          language={language}
          t={t}
        />
      </section>

      <section className="content-card results-discipline-card">
        <div className="results-section-heading">
          <div>
            <span className="eyebrow">{t("results.comparison")}</span>
            <h2>{t("results.byDiscipline")}</h2>
          </div>
        </div>
        {disciplineSummaries.length ? (
          <div className="results-table-wrap">
            <table className="results-table">
              <thead>
                <tr>
                  <th>{t("fields.discipline")}</th>
                  <th>{t("results.competitions")}</th>
                  <th>{t("results.totalResults")}</th>
                  <th>{t("results.points")}</th>
                  <th>{t("results.wins")}</th>
                  <th>{t("results.podiums")}</th>
                  <th>{t("results.averagePosition")}</th>
                  <th>{t("results.bestTime")}</th>
                </tr>
              </thead>
              <tbody>
                {disciplineSummaries.map((summary) => (
                  <tr key={summary.name}>
                    <th scope="row">{summary.name}</th>
                    <td>{summary.competitions.size}</td>
                    <td>{summary.results}</td>
                    <td>{numberFormat.format(summary.points)}</td>
                    <td>{summary.wins}</td>
                    <td>{summary.podiums}</td>
                    <td>
                      {summary.averagePosition === null
                        ? "—"
                        : numberFormat.format(summary.averagePosition)}
                    </td>
                    <td>
                      {summary.bestTime === null
                        ? "—"
                        : formatDuration(summary.bestTime, language)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="results-chart-empty">{t("results.noResults")}</div>
        )}
      </section>

      <section className="content-card results-history-card">
        <div className="results-section-heading">
          <div>
            <span className="eyebrow">{t("results.history")}</span>
            <h2>{t("results.latestResults", { count: latestResults.length })}</h2>
          </div>
        </div>
        {latestResults.length ? (
          <div className="results-table-wrap">
            <table className="results-table results-history-table">
              <thead>
                <tr>
                  <th>{t("fields.athlete")}</th>
                  <th>{t("fields.competition")}</th>
                  <th>{t("fields.discipline")}</th>
                  <th>{t("fields.competitionDate")}</th>
                  <th>{t("fields.position")}</th>
                  <th>{t("fields.finishTime")}</th>
                  <th>{t("fields.points")}</th>
                  <th>{t("fields.dnf")}</th>
                </tr>
              </thead>
              <tbody>
                {latestResults.map((row, index) => (
                  <tr key={row.id || `${row.competitionId}-${row.athleteId}-${index}`}>
                    <th scope="row">{row.athleteName}</th>
                    <td>{row.competitionName}</td>
                    <td>{row.disciplineName}</td>
                    <td>
                      {row.competitionDate
                        ? new Intl.DateTimeFormat(language, {
                            dateStyle: "medium",
                          }).format(
                            new Date(`${row.competitionDate}T12:00:00`),
                          )
                        : "—"}
                    </td>
                    <td>{row.position ?? "—"}</td>
                    <td>
                      {parseDurationSeconds(row.finishTime) === null
                        ? "—"
                        : formatDuration(
                            parseDurationSeconds(row.finishTime),
                            language,
                          )}
                    </td>
                    <td>
                      {row.points == null
                        ? "—"
                        : numberFormat.format(Number(row.points))}
                    </td>
                    <td>
                      {row.dnf ? (
                        <span className="results-dnf-badge">
                          {t("fields.dnf")}
                        </span>
                      ) : (
                        t("results.finishedStatus")
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="results-chart-empty">{t("results.noResults")}</div>
        )}
      </section>
    </div>
  );
}
