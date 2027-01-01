import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../services/api";
import PageHeader from "../components/ui/PageHeader";
import Icon from "../components/ui/Icon";
import Alert from "../components/ui/Alert";
import Loading from "../components/ui/Loading";
import ResourceForm from "../components/ui/ResourceForm";
import ResultRegistrationModal from "../components/results/ResultRegistrationModal";
import { useLanguage } from "../context/LanguageContext";
import {
  formatDuration,
  formatDurationInput,
  parseDurationSeconds,
} from "../utils/resultTime";

const fields = [
  { name: "name", label: "fields.competitionName" },
  { name: "location", label: "settings.location", required: false },
  { name: "competitionDate", label: "fields.competitionDate", type: "date" },
  {
    name: "disciplineId",
    label: "fields.discipline",
    type: "select",
    source: "disciplines",
  },
];

function getRegisteredAthleteIds(competition, groups) {
  const ids = new Set();
  const addIds = (athletes) => {
    if (!Array.isArray(athletes)) return;
    athletes.forEach((athlete) => {
      const id = getAthleteId(athlete);
      if (id !== null && id !== undefined) ids.add(String(id));
    });
  };

  addIds(competition.athleteIds);
  addIds(competition.athletes);
  if (Array.isArray(competition.groups)) {
    competition.groups.forEach((group) => {
      addIds(group.athleteIds);
      addIds(group.athletes);
    });
  }
  groups
    .filter((group) => String(group.competitionId) === String(competition.id))
    .forEach((group) => {
      addIds(group.athleteIds);
      addIds(group.athletes);
    });

  return ids;
}

function getAthleteId(athlete) {
  return typeof athlete === "object" && athlete !== null ? athlete.id : athlete;
}

function getRequestError(reason, t) {
  return t("resource.backendError", {
    status: reason.status ? ` (HTTP ${reason.status})` : "",
  });
}

function formatAddress(address) {
  if (typeof address === "string") return address;
  if (!address || typeof address !== "object") return "";
  return [
    address.street,
    address.city,
    address.district,
    address.postalCode,
    address.country,
  ]
    .filter(Boolean)
    .join(", ");
}

function CompetitionAthleteCard({ athlete, addressById, language, t }) {
  const address =
    formatAddress(athlete.address) ||
    formatAddress(addressById.get(String(athlete.addressId)));
  const birthDay = athlete.birthDay
    ? new Intl.DateTimeFormat(language, { dateStyle: "medium" }).format(
        new Date(`${String(athlete.birthDay).slice(0, 10)}T12:00:00`),
      )
    : "";
  const details = [
    [t("fields.email"), athlete.email],
    [t("fields.phone"), athlete.phone],
    [t("fields.license"), athlete.license],
    [t("fields.nationality"), athlete.nationality],
    [t("fields.dateOfBirth"), birthDay],
    [t("fields.address"), address],
  ].filter(([, value]) => value);

  return (
    <article className="competition-athlete-card">
      <strong>{athlete.name || athlete.email || t("fields.athlete")}</strong>
      {details.length > 0 && (
        <div className="competition-athlete-details">
          {details.map(([label, value]) => (
            <span key={label}>
              <b>{label}:</b> {value}
            </span>
          ))}
        </div>
      )}
    </article>
  );
}

function CompetitionSearchFilters({
  query,
  onQueryChange,
  regexMode,
  onRegexModeChange,
  searchError,
  competitionFilter,
  onCompetitionFilterChange,
  registrationFilter,
  onRegistrationFilterChange,
  visibleCount,
  onAdd,
  t,
}) {
  return (
    <section
      className="groups-filter-panel competition-search-panel"
      aria-label={t("competition.searchLabel")}
    >
      <div className="groups-search-row">
        <label className="groups-search-box">
          <Icon name="search" size={17} />
          <span className="groups-visually-hidden">
            {t("competition.searchLabel")}
          </span>
          <input
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder={t("competition.searchPlaceholder")}
          />
          {query && (
            <button
              type="button"
              className="groups-clear-search"
              onClick={() => onQueryChange("")}
              aria-label={t("competition.clearSearch")}
            >
              ×
            </button>
          )}
        </label>
        <button
          type="button"
          className={`groups-regex-toggle${regexMode ? " active" : ""}`}
          aria-pressed={regexMode}
          aria-label={t("competition.regexHint")}
          onClick={onRegexModeChange}
          title={t("competition.regexHint")}
        >
          .* <span>{t("competition.regex")}</span>
        </button>
        {onAdd && (
          <button
            className="primary-button competition-add-button"
            onClick={onAdd}
          >
            <Icon name="plus" size={16} />{" "}
            {t("resource.add", { item: t("resource.competition") })}
          </button>
        )}
      </div>
      {searchError && (
        <p className="groups-filter-error" role="alert">
          {searchError}
        </p>
      )}
      <div className="groups-filter-controls competition-filter-controls">
        <label>
          <span>{t("calendar.filterLabel")}</span>
          <select
            value={competitionFilter}
            onChange={(event) => onCompetitionFilterChange(event.target.value)}
          >
            <option value="upcoming">{t("calendar.filterUpcoming")}</option>
            <option value="all">{t("calendar.filterAll")}</option>
            <option value="past">{t("calendar.filterPast")}</option>
          </select>
        </label>
        <label>
          <span>{t("competition.registrationFilter")}</span>
          <select
            value={registrationFilter}
            onChange={(event) => onRegistrationFilterChange(event.target.value)}
          >
            <option value="all">{t("competition.allRegistrations")}</option>
            <option value="registered">
              {t("competition.withRegistrations")}
            </option>
            <option value="unregistered">
              {t("competition.withoutRegistrations")}
            </option>
          </select>
        </label>
        <div className="competition-results-count" aria-live="polite">
          <strong>{visibleCount}</strong> {t("common.records")}
        </div>
      </div>
    </section>
  );
}

export default function CompetitionsPage() {
  const [view, setView] = useState("list");
  const [events, setEvents] = useState([]);
  const [groups, setGroups] = useState([]);
  const [groupsLoaded, setGroupsLoaded] = useState(false);
  const [athletes, setAthletes] = useState([]);
  const [athletesLoaded, setAthletesLoaded] = useState(false);
  const [addresses, setAddresses] = useState([]);
  const [addressesLoaded, setAddressesLoaded] = useState(false);
  const [results, setResults] = useState([]);
  const [resultsLoaded, setResultsLoaded] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [relatedErrors, setRelatedErrors] = useState({});
  const [disciplines, setDisciplines] = useState([]);
  const [modal, setModal] = useState(null);
  const [resultModal, setResultModal] = useState(null);
  const [resultError, setResultError] = useState("");
  const [resultSaving, setResultSaving] = useState(false);
  const [selectedCompetitionId, setSelectedCompetitionId] = useState(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [competitionFilter, setCompetitionFilter] = useState("upcoming");
  const [registrationFilter, setRegistrationFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [regexMode, setRegexMode] = useState(false);
  const [monthCursor, setMonthCursor] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const [selectedDate, setSelectedDate] = useState(null);
  const { t, language } = useLanguage();

  const load = useCallback(async () => {
    setLoading(true);
    const [
      competitionResult,
      groupResult,
      disciplineResult,
    ] =
      await Promise.allSettled([
        api.list("competitions"),
        api.groups.list(),
        api.list("disciplines"),
      ]);

    if (competitionResult.status === "fulfilled") {
      setEvents(competitionResult.value);
    }
    if (groupResult.status === "fulfilled") {
      setGroups(groupResult.value);
      setGroupsLoaded(true);
    } else {
      setGroups([]);
      setGroupsLoaded(false);
    }
    if (disciplineResult.status === "fulfilled") {
      setDisciplines(disciplineResult.value);
    } else {
      setDisciplines([]);
    }
    setRelatedErrors({
      groups:
        groupResult.status === "rejected"
          ? getRequestError(groupResult.reason, t)
          : "",
      disciplines:
        disciplineResult.status === "rejected"
          ? getRequestError(disciplineResult.reason, t)
          : "",
    });
    const listFailure = [
      competitionResult,
      groupResult,
      disciplineResult,
    ].find((result) => result.status === "rejected");
    setError(listFailure ? getRequestError(listFailure.reason, t) : "");
    setLoading(false);
  }, [t]);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    if (!selectedCompetitionId) return undefined;
    let active = true;
    setDetailLoading(true);
    setAthletesLoaded(false);
    setAddressesLoaded(false);
    setResultsLoaded(false);
    setAthletes([]);
    setAddresses([]);
    setResults([]);

    Promise.allSettled([
      api.list("athletes"),
      api.list("addresses"),
      api.list("results"),
    ]).then(([athleteResult, addressResult, resultsResult]) => {
      if (!active) return;
      if (athleteResult.status === "fulfilled") {
        setAthletes(athleteResult.value);
        setAthletesLoaded(true);
      }
      if (addressResult.status === "fulfilled") {
        setAddresses(addressResult.value);
        setAddressesLoaded(true);
      }
      if (resultsResult.status === "fulfilled") {
        setResults(resultsResult.value);
        setResultsLoaded(true);
      }
      setRelatedErrors((current) => ({
        ...current,
        athletes:
          athleteResult.status === "rejected"
            ? getRequestError(athleteResult.reason, t)
            : "",
        addresses:
          addressResult.status === "rejected"
            ? getRequestError(addressResult.reason, t)
            : "",
        results:
          resultsResult.status === "rejected"
            ? getRequestError(resultsResult.reason, t)
            : "",
      }));
      setDetailLoading(false);
    });

    return () => {
      active = false;
    };
  }, [selectedCompetitionId, t]);

  const disciplineById = useMemo(
    () =>
      new Map(
        disciplines.map((discipline) => [String(discipline.id), discipline]),
      ),
    [disciplines],
  );
  const athleteById = useMemo(
    () => new Map(athletes.map((athlete) => [String(athlete.id), athlete])),
    [athletes],
  );
  const addressById = useMemo(
    () => new Map(addresses.map((address) => [String(address.id), address])),
    [addresses],
  );
  const selectedCompetition = events.find(
    (event) => String(event.id) === String(selectedCompetitionId),
  );
  const selectedGroups = selectedCompetition
    ? [
        ...new Map(
          [
            ...(Array.isArray(selectedCompetition.groups)
              ? selectedCompetition.groups
              : []),
            ...groups.filter(
              (group) =>
                String(group.competitionId) ===
                String(selectedCompetition.id),
            ),
          ].map((group) => [String(group.id ?? group.name), group]),
        ).values(),
      ]
    : [];
  const athletesForGroup = (group) => {
    const members = new Map();
    [...(group.athleteIds || []), ...(group.athletes || [])].forEach(
      (athlete) => {
        const id = getAthleteId(athlete);
        if (id === null || id === undefined) return;
        const key = String(id);
        members.set(
          key,
          athleteById.get(key) ||
            (typeof athlete === "object"
              ? athlete
              : {
                  id,
                  name: t("competition.athleteUnavailable", { id }),
                }),
        );
      },
    );
    return [...members.values()];
  };
  const selectedAthleteIds = selectedCompetition
    ? getRegisteredAthleteIds(selectedCompetition, selectedGroups)
    : new Set();
  const embeddedCompetitionAthletes = Array.isArray(
    selectedCompetition?.athletes,
  )
    ? selectedCompetition.athletes
    : [];
  const selectedAthletes = [...selectedAthleteIds].map(
    (id) =>
      athleteById.get(id) ||
      embeddedCompetitionAthletes.find(
        (athlete) => String(getAthleteId(athlete)) === id,
      ) ||
      { id, name: t("competition.athleteUnavailable", { id }) },
  );
  const groupedAthleteIds = new Set(
    selectedGroups.flatMap((group) =>
      athletesForGroup(group).map((athlete) => String(athlete.id)),
    ),
  );
  const ungroupedAthletes = selectedAthletes.filter(
    (athlete) => !groupedAthleteIds.has(String(athlete.id)),
  );
  const resultAthletes = selectedAthletes
    .filter((athlete) => athleteById.has(String(athlete.id)))
    .map((athlete) => ({
      ...athlete,
      groupNames: selectedGroups
        .filter((group) =>
          athletesForGroup(group).some(
            (member) => String(member.id) === String(athlete.id),
          ),
        )
        .map((group) => group.name)
        .filter(Boolean),
    }))
    .sort((left, right) =>
      String(left.name || left.email || "").localeCompare(
        String(right.name || right.email || ""),
        language,
      ),
    );
  const editingAthleteId = resultModal?.item
    ? getAthleteId(resultModal.item.athlete ?? resultModal.item.athleteId)
    : null;
  const resultModalAthletes =
    editingAthleteId !== null &&
    !resultAthletes.some(
      (athlete) => String(athlete.id) === String(editingAthleteId),
    )
      ? [
          ...resultAthletes,
          {
            id: editingAthleteId,
            name:
              resultModal.item.athleteName ||
              resultModal.item.athlete?.name ||
              t("competition.athleteUnavailable", {
                id: editingAthleteId,
              }),
          },
        ]
      : resultAthletes;
  const sortedResultModalAthletes = [...resultModalAthletes].sort(
    (left, right) =>
      String(left.name || left.email || "").localeCompare(
        String(right.name || right.email || ""),
        language,
      ),
  );
  const selectedResults = selectedCompetition
    ? results.filter(
        (result) => {
          const resultCompetitionId =
            result.competitionId ??
            (typeof result.competition === "object"
              ? result.competition?.id
              : result.competition);
          return String(resultCompetitionId) === String(selectedCompetition.id);
        },
      )
    : [];
  const embeddedResults = Array.isArray(selectedCompetition?.results)
    ? selectedCompetition.results
    : [];
  const linkedResults = [
    ...new Map(
      [...embeddedResults, ...selectedResults].map((result, index) => [
        String(
          result.id ??
            `${getAthleteId(result.athlete ?? result.athleteId)}-${result.position ?? index}`,
        ),
        result,
      ]),
    ).values(),
  ];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const localizedDate = (date, options) =>
    date
      ? new Intl.DateTimeFormat(language, options).format(
          new Date(`${date}T12:00:00`),
        )
      : "";
  const relativeDate = (date) => {
    if (!date) return "";
    const eventDay = new Date(`${date}T00:00:00`);
    const dayDifference = Math.round((eventDay - today) / 86400000);
    return new Intl.RelativeTimeFormat(language, { numeric: "auto" }).format(
      dayDifference,
      "day",
    );
  };
  const dateDetails = (competition) =>
    competition?.competitionDate
      ? localizedDate(competition.competitionDate, {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        })
      : t("competition.noDate");
  const registeredCount = (competition) =>
    groupsLoaded ||
    Array.isArray(competition.groups) ||
    Array.isArray(competition.athleteIds) ||
    Array.isArray(competition.athletes)
      ? getRegisteredAthleteIds(competition, groups).size
      : null;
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
          error: t("competition.invalidRegex"),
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
  const visibleEvents = events
    .filter((event) => {
      if (event.competitionDate) {
        const date = new Date(`${event.competitionDate}T00:00:00`);
        if (competitionFilter === "past" && date >= today) return false;
        if (competitionFilter === "upcoming" && date < today) return false;
      } else if (competitionFilter !== "all") {
        return false;
      }

      const count = registeredCount(event);
      if (
        registrationFilter === "registered" &&
        (count === null || count === 0)
      )
        return false;
      if (registrationFilter === "unregistered" && count !== 0) return false;

      const discipline =
        event.discipline?.name ||
        disciplineById.get(String(event.disciplineId))?.name;
      const searchable = [
        event.name,
        event.location,
        event.competitionDate,
        event.competitionDate
          ? localizedDate(event.competitionDate, {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })
          : "",
        discipline,
        count,
      ];
      return searchMatcher.matches(searchable.join(" "));
    })
    .sort((left, right) => {
      if (!left.competitionDate) return 1;
      if (!right.competitionDate) return -1;
      const order = left.competitionDate.localeCompare(right.competitionDate);
      return competitionFilter === "past" ? -order : order;
    });
  const grouped = events.reduce((acc, event) => {
    if (event.competitionDate)
      acc[event.competitionDate] = [
        ...(acc[event.competitionDate] || []),
        event,
      ];
    return acc;
  }, {});
  const detailFields = selectedCompetition
    ? Object.entries(selectedCompetition).filter(
        ([key, value]) =>
          key !== "id" &&
          key !== "name" &&
          key !== "competitionDate" &&
          key !== "location" &&
          key !== "discipline" &&
          key !== "athletes" &&
          key !== "athleteIds" &&
          key !== "disciplineId" &&
          key !== "groups" &&
          key !== "results" &&
          !key.toLowerCase().endsWith("id") &&
          !["createdAt", "updatedAt"].includes(key) &&
          value !== null &&
          value !== undefined &&
          typeof value !== "object",
      )
    : [];
  const formFields = fields.map((field) => ({
    ...field,
    label: t(field.label),
    ...(field.source
      ? {
          options: disciplines.map((discipline) => ({
            value: discipline.id,
            label: discipline.name || discipline.id,
          })),
        }
      : {}),
  }));
  const initialValues = modal?.item
    ? Object.fromEntries(
        fields.map((field) => [
          field.name,
          modal.item[field.name] ??
            modal.item[field.name.replace("Id", "")]?.id ??
            "",
        ]),
      )
    : {};

  async function save(values) {
    setSaving(true);
    setError("");
    try {
      if (modal?.id) await api.update("competitions", modal.id, values);
      else await api.create("competitions", values);
      setModal(null);
      await load();
    } catch (reason) {
      setError(
        t("resource.backendError", {
          status: reason.status ? ` (HTTP ${reason.status})` : "",
        }),
      );
    } finally {
      setSaving(false);
    }
  }

  async function saveResult({ athleteResults, description }) {
    if (!selectedCompetition) return;
    setResultSaving(true);
    setResultError("");
    const cleanDescription = description.trim() || null;
    try {
      let saved;
      if (resultModal?.id) {
        const existing = resultModal.item;
        const athleteResult = athleteResults[0];
        saved = await api.update("results", resultModal.id, {
          athleteId: athleteResult.athleteId,
          competitionId: selectedCompetition.id,
          position: athleteResult.position,
          finishTime: athleteResult.finishTime,
          points: athleteResult.points,
          dnf: athleteResult.dnf,
          description: cleanDescription,
        });
      } else {
        saved = await api.create("results/batch", {
          athleteResults,
          competitionId: selectedCompetition.id,
          description: cleanDescription,
        });
      }
      setResults((current) =>
        resultModal?.id
          ? current.map((result) =>
              String(result.id) === String(saved.id) ? saved : result,
            )
          : [...current, ...saved],
      );
      setResultModal(null);
    } catch (reason) {
      setResultError(getRequestError(reason, t));
    } finally {
      setResultSaving(false);
    }
  }

  async function removeResult(result) {
    if (
      !result.id ||
      !window.confirm(
        t("results.deleteConfirm", {
          name:
            result.athleteName ||
            result.athlete?.name ||
            t("fields.athlete"),
        }),
      )
    )
      return;
    setResultError("");
    try {
      await api.remove("results", result.id);
      setResults((current) =>
        current.filter((entry) => String(entry.id) !== String(result.id)),
      );
    } catch (reason) {
      setResultError(getRequestError(reason, t));
    }
  }

  async function removeCompetition() {
    if (!selectedCompetition) return;
    setSaving(true);
    setError("");
    try {
      await api.remove("competitions", selectedCompetition.id);
      setEvents((current) =>
        current.filter((event) => event.id !== selectedCompetition.id),
      );
      setSelectedCompetitionId(null);
      setConfirmingDelete(false);
    } catch (reason) {
      setError(
        t("resource.backendError", {
          status: reason.status ? ` (HTTP ${reason.status})` : "",
        }),
      );
    } finally {
      setSaving(false);
    }
  }

  if (view === "list")
    return (
      <div className="page competitions-page">
        <PageHeader
          title={t("nav.competitions")}
          action={
            <div className="view-toggle">
              <button className="active" onClick={() => setView("list")}>
                {t("common.list")}
              </button>
              <button onClick={() => setView("calendar")}>
                <Icon name="calendar" size={14} /> {t("common.calendar")}
              </button>
            </div>
          }
        />
        {error && !modal && !confirmingDelete && <Alert message={error} />}
        {loading ? (
          <Loading />
        ) : (
          <>
            <CompetitionSearchFilters
              query={query}
              onQueryChange={setQuery}
              regexMode={regexMode}
              onRegexModeChange={() =>
                setRegexMode((current) => !current)
              }
              searchError={searchMatcher.error}
              competitionFilter={competitionFilter}
              onCompetitionFilterChange={setCompetitionFilter}
              registrationFilter={registrationFilter}
              onRegistrationFilterChange={setRegistrationFilter}
              visibleCount={visibleEvents.length}
              onAdd={() => setModal({})}
              t={t}
            />
            <section className="content-card competition-list-card">
              <div className="competition-list">
                {visibleEvents.length === 0 ? (
                  <div className="empty-state">
                    {query || competitionFilter !== "upcoming" || registrationFilter !== "all"
                      ? t("competition.noMatches")
                      : t("common.noRecords")}
                  </div>
                ) : (
                  visibleEvents.map((competition) => {
                    const date = competition.competitionDate
                      ? new Date(`${competition.competitionDate}T00:00:00`)
                      : null;
                    const count = registeredCount(competition);
                    const discipline =
                      competition.discipline?.name ||
                      disciplineById.get(String(competition.disciplineId))
                        ?.name;
                    return (
                      <button
                        type="button"
                        className="competition-list-item"
                        key={competition.id}
                        onClick={() =>
                          setSelectedCompetitionId(competition.id)
                        }
                      >
                        <span className="competition-date-mark">
                          <strong>
                            {date
                              ? localizedDate(competition.competitionDate, {
                                  day: "numeric",
                                })
                              : "—"}
                          </strong>
                          <small>
                            {date
                              ? localizedDate(competition.competitionDate, {
                                  month: "short",
                                })
                              : ""}
                          </small>
                        </span>
                        <span className="competition-list-copy">
                          <span className="competition-list-date">
                            {dateDetails(competition)}
                            {date && (
                              <span className="competition-relative-date">
                                {relativeDate(competition.competitionDate)}
                              </span>
                            )}
                          </span>
                          <strong>{competition.name}</strong>
                          <span className="competition-list-meta">
                            <span>
                              <Icon name="pin" size={14} />
                              {competition.location ||
                                t("dashboard.locationUnknown")}
                            </span>
                            {discipline && <span>{discipline}</span>}
                          </span>
                        </span>
                        <span className="competition-registration-count">
                          <Icon name="users" size={16} />
                          <strong>{count ?? "—"}</strong>
                          <small>
                            {t(
                              count === 1
                                ? "competition.athlete"
                                : "competition.athletes",
                            )}
                          </small>
                        </span>
                        <Icon name="arrow" size={17} />
                      </button>
                    );
                  })
                )}
              </div>
            </section>
          </>
        )}
        {selectedCompetition && (
          <div
            className="modal-backdrop competition-details-backdrop"
            onMouseDown={(event) =>
              event.target === event.currentTarget &&
              setSelectedCompetitionId(null)
            }
          >
            <section
              className="modal competition-details-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="competition-details-title"
            >
              <button
                type="button"
                className="modal-close"
                aria-label={t("common.close")}
                onClick={() => setSelectedCompetitionId(null)}
              >
                ×
              </button>
              <h2 id="competition-details-title">
                {selectedCompetition.name}
              </h2>
              <div className="competition-details-grid">
                <div className="competition-detail">
                  <span>{t("fields.competitionDate")}</span>
                  <strong>{dateDetails(selectedCompetition)}</strong>
                  {selectedCompetition.competitionDate && (
                    <small>
                      {relativeDate(selectedCompetition.competitionDate)}
                    </small>
                  )}
                </div>
                <div className="competition-detail">
                  <span>{t("settings.location")}</span>
                  <strong>
                    {selectedCompetition.location ||
                      t("dashboard.locationUnknown")}
                  </strong>
                </div>
                <div className="competition-detail">
                  <span>{t("fields.discipline")}</span>
                  <strong>
                    {selectedCompetition.discipline?.name ||
                      disciplineById.get(
                        String(selectedCompetition.disciplineId),
                      )?.name ||
                      "—"}
                  </strong>
                </div>
                <div className="competition-detail">
                  <span>{t("competition.registeredAthletes")}</span>
                  <strong>
                    {registeredCount(selectedCompetition) ?? "—"}
                  </strong>
                </div>
                {detailFields.map(([key, value]) => (
                  <div className="competition-detail" key={key}>
                    <span>
                      {t(`fields.${key}`) === `fields.${key}`
                        ? key
                            .replace(/([A-Z])/g, " $1")
                            .replace(/^./, (letter) => letter.toUpperCase())
                        : t(`fields.${key}`)}
                    </span>
                    <strong>{String(value)}</strong>
                  </div>
                ))}
              </div>
              {relatedErrors.disciplines && (
                <Alert message={relatedErrors.disciplines} />
              )}
              {detailLoading && (
                <div
                  className="competition-related-loading"
                  aria-live="polite"
                >
                  <span />
                  {t("common.loading")}
                </div>
              )}
              <div className="competition-related-sections">
                <section className="competition-related-section">
                  <div className="competition-related-heading">
                    <h3>{t("groups.title")}</h3>
                    <span>{selectedGroups.length}</span>
                  </div>
                  {!groupsLoaded && relatedErrors.groups && (
                    <Alert message={relatedErrors.groups} />
                  )}
                  {!athletesLoaded && relatedErrors.athletes && (
                    <Alert message={relatedErrors.athletes} />
                  )}
                  {!addressesLoaded &&
                    relatedErrors.addresses &&
                    selectedAthletes.some((athlete) => athlete.addressId) && (
                      <Alert message={relatedErrors.addresses} />
                    )}
                  {selectedGroups.length ? (
                    <div className="competition-group-list">
                      {selectedGroups.map((group) => {
                        const members = athletesForGroup(group);
                        return (
                          <article
                            className="competition-group-detail"
                            key={group.id ?? group.name}
                          >
                            <div className="competition-group-heading">
                              <strong>{group.name}</strong>
                              <span>
                                {members.length}{" "}
                                {t(
                                  members.length === 1
                                    ? "groups.athleteSingular"
                                    : "groups.athletePlural",
                                )}
                              </span>
                            </div>
                            {members.length ? (
                              <div className="competition-athlete-list">
                                {members.map((athlete) => (
                                  <CompetitionAthleteCard
                                    key={athlete.id}
                                    athlete={athlete}
                                    addressById={addressById}
                                    language={language}
                                    t={t}
                                  />
                                ))}
                              </div>
                            ) : (
                              <p className="competition-empty-related">
                                {t("groups.noAthletes")}
                              </p>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  ) : groupsLoaded ? (
                    <p className="competition-empty-related">
                      {t("groups.emptyTitle")}
                    </p>
                  ) : (
                    null
                  )}
                  {ungroupedAthletes.length > 0 && (
                    <div className="competition-ungrouped">
                      <div className="competition-group-heading">
                        <strong>{t("competition.ungroupedAthletes")}</strong>
                        <span>{ungroupedAthletes.length}</span>
                      </div>
                      <div className="competition-athlete-list">
                        {ungroupedAthletes.map((athlete) => (
                          <CompetitionAthleteCard
                            key={athlete.id}
                            athlete={athlete}
                            addressById={addressById}
                            language={language}
                            t={t}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </section>
                <section className="competition-related-section">
                  <div className="competition-related-heading">
                    <h3>{t("results.competitionResults")}</h3>
                    <div className="competition-results-heading-actions">
                      <span>{linkedResults.length}</span>
                      <button
                        type="button"
                        className="secondary-button competition-add-result"
                        disabled={
                          !athletesLoaded || resultAthletes.length === 0
                        }
                        onClick={() => {
                          setResultError("");
                          setResultModal({});
                        }}
                      >
                        <Icon name="plus" size={14} />
                        {t("results.addResult")}
                      </button>
                    </div>
                  </div>
                  {resultError && <Alert message={resultError} />}
                  {!resultsLoaded &&
                  relatedErrors.results &&
                  !embeddedResults.length ? (
                    <Alert message={relatedErrors.results} />
                  ) : linkedResults.length ? (
                    <div className="competition-result-list">
                      {linkedResults.map((result, index) => {
                        const resultAthlete =
                          result.athlete ||
                          athleteById.get(
                            String(getAthleteId(result.athleteId)),
                          );
                        const resultKey =
                          result.id ??
                          `${getAthleteId(result.athlete ?? result.athleteId)}-${index}`;
                        const finishTimeSeconds = parseDurationSeconds(
                          result.finishTime,
                        );
                        return (
                          <article
                            className="competition-result-row"
                            key={resultKey}
                          >
                            <div className="competition-result-athlete">
                              <strong>
                                {result.athleteName ||
                                  resultAthlete?.name ||
                                  resultAthlete?.email ||
                                  t("competition.athleteUnavailable", {
                                    id: getAthleteId(
                                      result.athlete ?? result.athleteId,
                                    ),
                                  })}
                              </strong>
                              {result.description && (
                                <p>{result.description}</p>
                              )}
                            </div>
                            <div className="competition-result-values">
                              {result.position !== null &&
                                result.position !== undefined && (
                                  <span>
                                    {t("fields.position")}: {result.position}
                                  </span>
                                )}
                              {result.finishTime && (
                                <span>
                                  {t("fields.finishTime")}:{" "}
                                  {finishTimeSeconds === null
                                    ? result.finishTime
                                    : formatDuration(
                                        finishTimeSeconds,
                                        language,
                                      )}
                                </span>
                              )}
                              {result.points !== null &&
                                result.points !== undefined && (
                                  <span>
                                    {t("fields.points")}: {result.points}
                                  </span>
                                )}
                              {result.dnf && (
                                <span className="competition-result-dnf">
                                  {t("fields.dnf")}
                                </span>
                              )}
                            </div>
                            {result.id && (
                              <div className="competition-result-actions">
                                <button
                                  type="button"
                                  className="edit-button"
                                  aria-label={t("results.editResult")}
                                  onClick={() => {
                                    setResultError("");
                                    setResultModal({ id: result.id, item: result });
                                  }}
                                >
                                  <Icon name="edit" size={13} />
                                </button>
                                <button
                                  type="button"
                                  className="danger-button"
                                  aria-label={t("common.delete")}
                                  onClick={() => removeResult(result)}
                                >
                                  <Icon name="trash" size={13} />
                                </button>
                              </div>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  ) : resultsLoaded ? (
                    <p className="competition-empty-related">
                      {t("common.noRecords")}
                    </p>
                  ) : (
                    <Alert
                      message={
                        relatedErrors.results ||
                        t("resource.backendError", { status: "" })
                      }
                    />
                  )}
                </section>
              </div>
              <div className="competition-detail-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() =>
                    setModal({
                      id: selectedCompetition.id,
                      item: selectedCompetition,
                    })
                  }
                >
                  <Icon name="edit" size={15} /> {t("common.edit")}
                </button>
                <button
                  type="button"
                  className="danger-button"
                  onClick={() => setConfirmingDelete(true)}
                >
                  <Icon name="trash" size={15} /> {t("common.delete")}
                </button>
              </div>
            </section>
          </div>
        )}
        {confirmingDelete && selectedCompetition && (
          <div className="modal-backdrop competition-confirm-backdrop">
            <section
              className="modal competition-confirm-modal"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="competition-delete-title"
            >
              <span className="eyebrow">{t("common.delete")}</span>
              <h2 id="competition-delete-title">
                {t("competition.confirmDeleteTitle")}
              </h2>
              <Alert message={error} />
              <p>
                {t("competition.deleteConfirm", {
                  name: selectedCompetition.name,
                })}
              </p>
              <div className="competition-detail-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setConfirmingDelete(false)}
                  disabled={saving}
                >
                  {t("common.cancel")}
                </button>
                <button
                  type="button"
                  className="danger-button"
                  onClick={removeCompetition}
                  disabled={saving}
                >
                  {saving
                    ? t("common.loading")
                    : t("competition.confirmDelete")}
                </button>
              </div>
            </section>
          </div>
        )}
        {modal && (
          <ResourceForm
            fields={formFields}
            initial={initialValues}
            submitLabel={
              modal.id
                ? t("resource.save", {
                    item: t("resource.competition"),
                  })
                : t("resource.create", {
                    item: t("resource.competition"),
                  })
            }
            onSubmit={save}
            onClose={() => setModal(null)}
            error={error}
          />
        )}
        {resultModal && selectedCompetition && (
          <ResultRegistrationModal
            athletes={sortedResultModalAthletes}
            initialAthleteIds={
              editingAthleteId !== null ? [editingAthleteId] : []
            }
            initialDescription={resultModal.item?.description || ""}
            initialMetrics={{
              position: resultModal.item?.position ?? "",
              finishTime: formatDurationInput(
                resultModal.item?.finishTime,
              ),
              points: resultModal.item?.points ?? "",
              dnf: Boolean(resultModal.item?.dnf),
            }}
            singleSelection={Boolean(resultModal.id)}
            submitLabel={
              resultModal.id
                ? t("results.editResult")
                : t("results.addResult")
            }
            onSubmit={saveResult}
            onClose={() => {
              setResultModal(null);
              setResultError("");
            }}
            error={resultError}
            submitting={resultSaving}
          />
        )}
      </div>
    );
  const year = monthCursor.getFullYear();
  const monthNumber = monthCursor.getMonth();
  const days = new Date(year, monthNumber + 1, 0).getDate();
  const firstDay = (new Date(year, monthNumber, 1).getDay() + 6) % 7;
  const monthFormatter = new Intl.DateTimeFormat(language, {
    month: "long",
    year: "numeric",
  });
  const weekdayFormatter = new Intl.DateTimeFormat(language, {
    weekday: "short",
  });
  const todayKey = new Date().toISOString().slice(0, 10);
  const selectedEvents = selectedDate ? grouped[selectedDate] || [] : [];
  const changeMonth = (offset) => {
    setMonthCursor(new Date(year, monthNumber + offset, 1));
    setSelectedDate(null);
  };
  const goToday = () => {
    const today = new Date();
    setMonthCursor(new Date(today.getFullYear(), today.getMonth(), 1));
    setSelectedDate(todayKey);
  };
  const weekdays = Array.from({ length: 7 }, (_, index) =>
    weekdayFormatter.format(new Date(2024, 0, index + 1)),
  );
  return (
    <div className="page">
      <PageHeader
        title={t("calendar.title")}
        action={
          <div className="view-toggle">
            <button onClick={() => setView("list")}>{t("common.list")}</button>
            <button className="active" onClick={() => setView("calendar")}>
              <Icon name="calendar" size={14} /> {t("common.calendar")}
            </button>
          </div>
        }
      />
      {error && <Alert message={error} />}
      <section className="content-card calendar-card">
        <div className="calendar-title">
          <button
            aria-label={t("calendar.previous")}
            onClick={() => changeMonth(-1)}
          >
            ‹
          </button>
          <div>
            <h2>{monthFormatter.format(monthCursor)}</h2>
            <button className="calendar-today" onClick={goToday}>
              {t("calendar.today")}
            </button>
          </div>
          <button
            aria-label={t("calendar.next")}
            onClick={() => changeMonth(1)}
          >
            ›
          </button>
        </div>
        <div
          className={`calendar-layout${selectedDate ? " has-selection" : ""}`}
        >
          {selectedDate && (
            <aside className="calendar-selection">
              <div className="calendar-selection-heading">
                <div>
                  <span className="eyebrow">{t("calendar.selectedDay")}</span>
                  <h3>
                    {new Intl.DateTimeFormat(language, {
                      dateStyle: "full",
                    }).format(new Date(`${selectedDate}T12:00:00`))}
                  </h3>
                </div>
                <button
                  className="text-button"
                  onClick={() => setSelectedDate(null)}
                >
                  {t("common.cancel")}
                </button>
              </div>
              {selectedEvents.length ? (
                selectedEvents.map((event) => (
                  <div className="calendar-event-row" key={event.id}>
                    <div className="date-block">
                      <strong>{event.competitionDate?.slice(-2) || "—"}</strong>
                    </div>
                    <div>
                      <strong>{event.name}</strong>
                      <small>
                        {event.location || t("dashboard.locationUnknown")}
                      </small>
                    </div>
                  </div>
                ))
              ) : (
                <div className="empty-state">{t("calendar.noEvents")}</div>
              )}
            </aside>
          )}
          <div className="calendar-month">
            <div className="calendar-weekdays">
              {weekdays.map((day) => (
                <span key={day}>{day}</span>
              ))}
            </div>
            <div className="calendar-grid">
              {Array.from({ length: firstDay + days }, (_, index) => {
                const day = index - firstDay + 1;
                const date =
                  day > 0
                    ? `${year}-${String(monthNumber + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`
                    : null;
                const dayEvents = date ? grouped[date] || [] : [];
                return (
                  <button
                    type="button"
                    className={`calendar-day${dayEvents.length ? " has-events" : ""}${date === selectedDate ? " selected" : ""}${date === todayKey ? " today" : ""}`}
                    key={index}
                    disabled={!date}
                    onClick={() => date && setSelectedDate(date)}
                  >
                    {day > 0 && (
                      <>
                        <b>{day}</b>
                        {dayEvents.map((event) => (
                          <span title={event.name} key={event.id}>
                            {event.name}
                          </span>
                        ))}
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
