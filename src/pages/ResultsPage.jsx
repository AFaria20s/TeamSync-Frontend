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

function resultPosition(result) {
  if (result.dnf) return null;
  const position = Number(result.position);
  return Number.isFinite(position) && position > 0 ? position : null;
}

function ResultsTrendChart({ rows, language, t }) {
  const months = new Map();
  rows.forEach((row) => {
    const month = /^(\d{4}-(0[1-9]|1[0-2]))/.exec(
      String(row.competitionDate || ""),
    )?.[1];
    if (!month) return;
    const current = months.get(month) || {
      month,
      classified: 0,
      podiums: 0,
      dnfs: 0,
    };
    const position = resultPosition(row);
    if (position !== null) {
      current.classified += 1;
      if (position <= 3) current.podiums += 1;
    }
    if (row.dnf) current.dnfs += 1;
    months.set(month, current);
  });

  const data = [...months.values()].sort((left, right) =>
    left.month.localeCompare(right.month),
  );

  if (data.length === 0)
    return <div className="results-chart-empty">{t("results.noChartData")}</div>;

  const width = 760;
  const height = 265;
  const left = 54;
  const right = 18;
  const top = 18;
  const bottom = 44;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const maximum = Math.max(
    1,
    ...data.flatMap((month) => [
      month.classified,
      month.podiums,
      month.dnfs,
    ]),
  );
  const yStep = Math.max(1, Math.ceil(maximum / 4));
  const yMaximum = Math.ceil(maximum / yStep) * yStep;
  const yTicks = Array.from(
    { length: yMaximum / yStep + 1 },
    (_, index) => yMaximum - index * yStep,
  );
  const monthFormatter = new Intl.DateTimeFormat(language, {
    month: "short",
    year: "2-digit",
  });
  const labelStep = Math.max(1, Math.ceil(data.length / 6));
  const chartSeries = [
    {
      key: "classified",
      label: t("results.classifiedResults"),
      color: "#3965ff",
    },
    { key: "podiums", label: t("results.podiums"), color: "#1f9d72" },
    { key: "dnfs", label: t("fields.dnf"), color: "#d8545c" },
  ];

  return (
    <div>
      <div
        className="results-chart-legend"
        role="list"
        aria-label={t("results.chartLegend")}
      >
        {chartSeries.map((entry) => (
          <span key={entry.key} role="listitem">
            <i style={{ backgroundColor: entry.color }} />
            {entry.label}
          </span>
        ))}
      </div>
      <div className="results-chart-wrap">
        <svg
          className="results-chart"
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={t("results.trendChart")}
        >
          {yTicks.map((value, tick) => {
            const y = top + (tick / (yTicks.length - 1)) * plotHeight;
            return (
              <g key={tick}>
                <line x1={left} x2={width - right} y1={y} y2={y} />
                <text x={left - 9} y={y + 4} textAnchor="end">
                  {Math.round(value)}
                </text>
              </g>
            );
          })}
          {chartSeries.map((entry) => {
            const points = data.map((month, index) => ({
              x:
                data.length === 1
                  ? left + plotWidth / 2
                  : left + (index / (data.length - 1)) * plotWidth,
              y:
                top +
                plotHeight -
                (month[entry.key] / yMaximum) * plotHeight,
              value: month[entry.key],
              month: month.month,
            }));
            const path = points
              .map(
                (point, index) =>
                  `${index === 0 ? "M" : "L"}${point.x},${point.y}`,
              )
              .join(" ");
            return (
              <g key={entry.key} className="results-chart-series">
                <path d={path} style={{ stroke: entry.color }} />
                {points.map((point) => (
                  <circle
                    key={point.month}
                    cx={point.x}
                    cy={point.y}
                    r="4"
                    style={{ stroke: entry.color }}
                  >
                    <title>
                      {`${monthFormatter.format(
                        new Date(`${point.month}-01T12:00:00`),
                      )} · ${entry.label}: ${point.value}`}
                    </title>
                  </circle>
                ))}
              </g>
            );
          })}
          {data.map((month, index) => {
            if (index % labelStep !== 0 && index !== data.length - 1)
              return null;
            const x =
              data.length === 1
                ? left + plotWidth / 2
                : left + (index / (data.length - 1)) * plotWidth;
            return (
              <text
                key={month.month}
                className="results-chart-date"
                x={x}
                y={height - 13}
                textAnchor="middle"
              >
                {monthFormatter.format(
                  new Date(`${month.month}-01T12:00:00`),
                )}
              </text>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export default function ResultsPage() {
  const [results, setResults] = useState([]);
  const [athletes, setAthletes] = useState([]);
  const [competitions, setCompetitions] = useState([]);
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [groupsError, setGroupsError] = useState("");
  const [athleteId, setAthleteId] = useState("all");
  const [disciplineId, setDisciplineId] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [query, setQuery] = useState("");
  const [regexMode, setRegexMode] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(12);
  const [selectedResult, setSelectedResult] = useState(null);
  const { t, language } = useLanguage();

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.allSettled([
      api.list("results"),
      api.list("athletes"),
      api.list("results/competitions"),
      api.groups.list(),
    ]).then(
      ([resultResponse, athleteResponse, competitionResponse, groupResponse]) => {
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
        if (groupResponse.status === "fulfilled") {
          setGroups(groupResponse.value);
          setGroupsError("");
        } else {
          setGroups([]);
          setGroupsError(
            t("resource.backendError", {
              status: groupResponse.reason.status
                ? ` (HTTP ${groupResponse.reason.status})`
                : "",
            }),
          );
        }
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
      },
    );
    return () => {
      active = false;
    };
  }, [t]);
  useEffect(() => {
    if (!selectedResult) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setSelectedResult(null);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [selectedResult]);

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
              row.description,
              row.dnf
                ? t("fields.dnf")
                : resultPosition(row) !== null
                  ? t("results.classifiedStatus")
                  : t("results.unclassifiedStatus"),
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
  const classifiedRows = filteredRows.filter(
    (row) => resultPosition(row) !== null,
  );
  const wins = classifiedRows.filter(
    (row) => resultPosition(row) === 1,
  ).length;
  const podiums = classifiedRows.filter(
    (row) => resultPosition(row) <= 3,
  ).length;
  const dnfCount = filteredRows.filter((row) => row.dnf).length;
  const athletesRepresented = new Set(
    filteredRows
      .map((row) => row.athleteId)
      .filter((id) => id !== null && id !== undefined && id !== "")
      .map(String),
  ).size;
  const disciplineSummaries = useMemo(() => {
    const summary = new Map();
    filteredRows.forEach((row) => {
      const key = String(row.disciplineId ?? "unknown");
      const value = summary.get(key) || {
        id: key,
        name: row.disciplineName,
        competitions: new Set(),
        athletes: new Set(),
        results: 0,
        classified: 0,
        wins: 0,
        podiums: 0,
        dnfs: 0,
      };
      value.results += 1;
      if (
        row.competitionId !== null &&
        row.competitionId !== undefined &&
        row.competitionId !== ""
      )
        value.competitions.add(String(row.competitionId));
      if (
        row.athleteId !== null &&
        row.athleteId !== undefined &&
        row.athleteId !== ""
      )
        value.athletes.add(String(row.athleteId));
      const position = resultPosition(row);
      if (position !== null) {
        value.classified += 1;
        if (position === 1) value.wins += 1;
        if (position <= 3) value.podiums += 1;
      }
      if (row.dnf) value.dnfs += 1;
      summary.set(key, value);
    });
    return [...summary.values()].sort(
      (left, right) =>
        right.results - left.results ||
        left.name.localeCompare(right.name, language),
    );
  }, [filteredRows, language]);
  const latestResults = filteredRows.slice(0, visibleLimit);
  const resultCompetition = selectedResult
    ? competitionById.get(String(selectedResult.competitionId))
    : null;
  const resultAthlete = selectedResult
    ? athleteById.get(String(selectedResult.athleteId))
    : null;
  const resultGroups = selectedResult
    ? groups.filter((group) => {
        const groupCompetitionId = relationId(
          group.competitionId ?? group.competition,
        );
        if (String(groupCompetitionId) !== String(selectedResult.competitionId))
          return false;
        return [
          ...(Array.isArray(group.athleteIds) ? group.athleteIds : []),
          ...(Array.isArray(group.athletes) ? group.athletes : []),
        ].some(
          (id) => String(relationId(id)) === String(selectedResult.athleteId),
        );
      })
    : [];
  const resultDate = selectedResult?.competitionDate || "";
  const resultCreatedAt = selectedResult?.createdAt
    ? new Date(selectedResult.createdAt)
    : null;
  const numberFormat = new Intl.NumberFormat(language, {
    maximumFractionDigits: 2,
  });

  if (loading) return <Loading />;

  return (
    <div className="page results-page">
      <PageHeader
        title={t("nav.results")}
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

      <div className="results-summary-heading">
        <div>
          <span className="eyebrow">{t("results.metrics")}</span>
          <h2>{t("results.periodSummary")}</h2>
        </div>
        <span>{t("results.inSelectedPeriod")}</span>
      </div>
      <section className="results-metric-grid" aria-label={t("results.metrics")}>
        <article className="results-metric-card">
          <span>{t("results.totalResults")}</span>
          <strong>{filteredRows.length}</strong>
          <small>{t("results.recordCountNote")}</small>
        </article>
        <article className="results-metric-card">
          <span>{t("results.athletes")}</span>
          <strong>{athletesRepresented}</strong>
          <small>{t("results.withRecordedResults")}</small>
        </article>
        <article className="results-metric-card">
          <span>{t("results.classifiedResults")}</span>
          <strong>{numberFormat.format(classifiedRows.length)}</strong>
          <small>{t("results.recordedPositionNote")}</small>
        </article>
        <article className="results-metric-card">
          <span>{t("results.wins")}</span>
          <strong>{numberFormat.format(wins)}</strong>
          <small>{t("results.rawCountNote")}</small>
        </article>
        <article className="results-metric-card">
          <span>{t("results.podiums")}</span>
          <strong>{numberFormat.format(podiums)}</strong>
          <small>{t("results.rawCountNote")}</small>
        </article>
        <article className="results-metric-card">
          <span>{t("results.dnfCount")}</span>
          <strong>{numberFormat.format(dnfCount)}</strong>
          <small>{t("results.explicitDnfNote")}</small>
        </article>
      </section>
      <p className="results-data-note">{t("results.metricCaveat")}</p>

      <section className="content-card results-chart-card">
        <div className="results-section-heading">
          <div>
            <span className="eyebrow">{t("results.progress")}</span>
            <h2>
              {athleteId === "all"
                ? t("results.teamActivity")
                : t("results.athleteActivity", {
                    name:
                      athleteById.get(athleteId)?.name ||
                      t("fields.athlete"),
                  })}
            </h2>
          </div>
        </div>
        <p className="results-chart-description">
          {t("results.chartExplanation")}
        </p>
        <ResultsTrendChart
          rows={filteredRows}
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
                  <th>{t("results.athletes")}</th>
                  <th>{t("results.classifiedResults")}</th>
                  <th>{t("results.wins")}</th>
                  <th>{t("results.podiums")}</th>
                  <th>{t("results.dnfCount")}</th>
                </tr>
              </thead>
              <tbody>
                {disciplineSummaries.map((summary) => (
                  <tr key={summary.id}>
                    <th scope="row">{summary.name}</th>
                    <td>{summary.competitions.size}</td>
                    <td>{summary.results}</td>
                    <td>{summary.athletes.size}</td>
                    <td>{summary.classified}</td>
                    <td>{summary.wins}</td>
                    <td>{summary.podiums}</td>
                    <td>{summary.dnfs}</td>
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
            <h2>{t("results.latestResults", { count: filteredRows.length })}</h2>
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
                  <th>{t("results.status")}</th>
                </tr>
              </thead>
              <tbody>
                {latestResults.map((row, index) => (
                  <tr key={row.id || `${row.competitionId}-${row.athleteId}-${index}`}>
                    <th scope="row">
                      <button
                        type="button"
                        className="results-detail-trigger"
                        aria-label={t("results.openDetails", {
                          name: row.athleteName,
                        })}
                        onClick={() => setSelectedResult(row)}
                      >
                        {row.athleteName}
                      </button>
                      {row.description && (
                        <small className="results-row-description">
                          {row.description}
                        </small>
                      )}
                    </th>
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
                    <td>
                      {resultPosition(row) === null
                        ? "—"
                        : resultPosition(row)}
                    </td>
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
                      ) : resultPosition(row) !== null ? (
                        t("results.classifiedStatus")
                      ) : (
                        t("results.unclassifiedStatus")
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {latestResults.length < filteredRows.length && (
              <button
                type="button"
                className="secondary-button results-show-more"
                onClick={() =>
                  setVisibleLimit((current) =>
                    Math.min(current + 12, filteredRows.length),
                  )
                }
              >
                {t("results.showMore", {
                  count: filteredRows.length - latestResults.length,
                })}
              </button>
            )}
          </div>
        ) : (
          <div className="results-chart-empty">{t("results.noResults")}</div>
        )}
      </section>
      {selectedResult && (
        <div
          className="modal-backdrop results-detail-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedResult(null);
          }}
        >
          <section
            className="modal results-detail-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="results-detail-title"
          >
            <button
              type="button"
              className="modal-close"
              onClick={() => setSelectedResult(null)}
              aria-label={t("common.cancel")}
            >
              ×
            </button>
            <span className="eyebrow">{t("results.resultDetails")}</span>
            <h2 id="results-detail-title">{selectedResult.competitionName}</h2>
            <p className="results-detail-athlete">
              {resultAthlete?.name ||
                selectedResult.athleteName ||
                t("fields.athlete")}
            </p>
            {groupsError && <Alert message={groupsError} />}
            <div className="results-detail-grid">
              <article className="results-detail-card results-detail-description">
                <span>{t("results.descriptionLabel")}</span>
                <p>
                  {selectedResult.description || t("results.noDescription")}
                </p>
              </article>
              <article className="results-detail-card">
                <span>{t("fields.competitionDate")}</span>
                <strong>
                  {resultDate
                    ? new Intl.DateTimeFormat(language, {
                        dateStyle: "medium",
                      }).format(
                        new Date(`${String(resultDate).slice(0, 10)}T12:00:00`),
                      )
                    : "—"}
                </strong>
              </article>
              <article className="results-detail-card">
                <span>{t("settings.location")}</span>
                <strong>{selectedResult.competitionLocation || "—"}</strong>
              </article>
              <article className="results-detail-card">
                <span>{t("fields.discipline")}</span>
                <strong>{selectedResult.disciplineName}</strong>
              </article>
              <article className="results-detail-card">
                <span>{t("groups.title")}</span>
                <strong>
                  {groupsError
                    ? "—"
                    : resultGroups.length
                      ? resultGroups
                          .map((group) => group.name)
                          .filter(Boolean)
                          .join(", ") || t("results.noGroup")
                      : t("results.noGroup")}
                </strong>
              </article>
              <article className="results-detail-card">
                <span>{t("fields.position")}</span>
                <strong>
                  {resultPosition(selectedResult) === null
                    ? "—"
                    : resultPosition(selectedResult)}
                </strong>
              </article>
              <article className="results-detail-card">
                <span>{t("fields.finishTime")}</span>
                <strong>
                  {parseDurationSeconds(selectedResult.finishTime) === null
                    ? "—"
                    : formatDuration(
                        parseDurationSeconds(selectedResult.finishTime),
                        language,
                      )}
                </strong>
              </article>
              <article className="results-detail-card">
                <span>{t("fields.points")}</span>
                <strong>
                  {selectedResult.points == null
                    ? "—"
                    : numberFormat.format(Number(selectedResult.points))}
                </strong>
              </article>
              <article className="results-detail-card">
                <span>{t("results.status")}</span>
                <strong>
                  {selectedResult.dnf
                    ? t("fields.dnf")
                    : resultPosition(selectedResult) !== null
                      ? t("results.classifiedStatus")
                      : t("results.unclassifiedStatus")}
                </strong>
              </article>
              <article className="results-detail-card">
                <span>{t("results.recordedAt")}</span>
                <strong>
                  {resultCreatedAt && !Number.isNaN(resultCreatedAt.getTime())
                    ? new Intl.DateTimeFormat(language, {
                        dateStyle: "medium",
                        timeStyle: "short",
                      }).format(resultCreatedAt)
                    : "—"}
                </strong>
              </article>
            </div>
            {resultCompetition?.description && (
              <p className="results-detail-competition-description">
                {resultCompetition.description}
              </p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
