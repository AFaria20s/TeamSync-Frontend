import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../services/api";
import PageHeader from "../components/ui/PageHeader";
import Alert from "../components/ui/Alert";
import Loading from "../components/ui/Loading";
import Icon from "../components/ui/Icon";
import { useLanguage } from "../context/LanguageContext";

export default function GroupsPage() {
  const { t, language } = useLanguage();
  const [competitions, setCompetitions] = useState([]);
  const [athletes, setAthletes] = useState([]);
  const [groups, setGroups] = useState([]);
  const [competitionId, setCompetitionId] = useState("");
  const [query, setQuery] = useState("");
  const [regexMode, setRegexMode] = useState(false);
  const [dateFilter, setDateFilter] = useState("all");
  const [rosterFilter, setRosterFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editor, setEditor] = useState(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const [cs, as, gs] = await Promise.all([api.list("competitions"), api.list("athletes"), api.groups.list()]);
      setCompetitions(cs || []); setAthletes(as || []); setGroups(gs || []);
      setCompetitionId((current) => current && cs?.some((item) => item.id === current) ? current : "");
    } catch (reason) { setError(reason.message || t("resource.backendError", { status: "" })); }
    finally { setLoading(false); }
  }, [t]);
  useEffect(() => { load(); }, [load]);

  const competition = competitions.find((item) => item.id === competitionId);
  const athleteById = useMemo(() => new Map(athletes.map((item) => [item.id, item])), [athletes]);
  const competitionById = useMemo(() => new Map(competitions.map((item) => [item.id, item])), [competitions]);
  const searchMatcher = useMemo(() => {
    const term = query.trim();
    if (!term) return { matches: () => true, error: "" };
    if (regexMode) {
      try {
        const pattern = new RegExp(term, "i");
        return { matches: (value) => pattern.test(String(value || "")), error: "" };
      } catch {
        return { matches: () => false, error: t("groups.invalidRegex") };
      }
    }
    const normalized = term.toLocaleLowerCase();
    return { matches: (value) => String(value || "").toLocaleLowerCase().includes(normalized), error: "" };
  }, [query, regexMode, t]);
  const matchingCompetitions = useMemo(() => {
    if (!query.trim() || searchMatcher.error) return [];
    return competitions.filter((event) => [event.name, event.location, event.competitionDate].some(searchMatcher.matches));
  }, [competitions, query, searchMatcher]);
  const visibleGroups = useMemo(() => groups.filter((group) => {
    if (competitionId && group.competitionId !== competitionId) return false;
    const event = competitionById.get(group.competitionId);
    if (!event) return false;
    const eventDate = event.competitionDate ? new Date(event.competitionDate + "T00:00:00") : null;
    const isUpcoming = eventDate && eventDate >= new Date(new Date().setHours(0, 0, 0, 0));
    if (dateFilter === "upcoming" && !isUpcoming) return false;
    if (dateFilter === "past" && isUpcoming) return false;
    const members = (group.athleteIds || []).map((id) => athleteById.get(id)).filter(Boolean);
    if (rosterFilter === "assigned" && !members.length) return false;
    if (rosterFilter === "empty" && members.length) return false;
    const searchable = [event.name, event.location, event.competitionDate, group.name,
      ...members.flatMap((athlete) => [athlete.name, athlete.email, athlete.nationality, athlete.license])];
    return searchable.some(searchMatcher.matches);
  }), [groups, competitionId, competitionById, athleteById, dateFilter, rosterFilter, searchMatcher]);
  const createGroup = () => setEditor({ id: null, name: "", competitionId, athleteIds: [] });
  const editGroup = (group) => setEditor({ ...group, athleteIds: group.athleteIds || [] });

  async function save(event) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    const payload = { name: editor.name.trim(), competitionId: editor.competitionId, athleteIds: editor.athleteIds };
    try {
      if (editor.id) await api.groups.update(editor.id, payload); else await api.groups.create(payload);
      setEditor(null); setNotice(editor.id ? t("groups.updated") : t("groups.created")); await load();
    } catch (reason) { setError(reason.message || t("resource.backendError", { status: "" })); }
    finally { setSaving(false); }
  }
  async function remove(group) {
    if (!window.confirm(t("groups.deleteConfirm", { name: group.name }))) return;
    try { await api.groups.remove(group.id); setNotice(t("groups.deleted")); await load(); }
    catch (reason) { setError(reason.message || t("resource.backendError", { status: "" })); }
  }
  function toggle(id) {
    setEditor((current) => {
      const ids = new Set(current.athleteIds);
      if (ids.has(id)) ids.delete(id); else ids.add(id);
      return { ...current, athleteIds: [...ids] };
    });
  }
  const formatDate = (date) => date ? new Intl.DateTimeFormat(language, { dateStyle: "medium" }).format(new Date(date + "T12:00:00")) : "";

  return <div className="page groups-page">
    <PageHeader eyebrow={t("groups.eyebrow")} title={t("groups.title")} description={t("groups.description")}
      action={<button className="primary-button" onClick={createGroup} disabled={!competitions.length}><Icon name="plus" size={16} /> {t("groups.create")}</button>} />
    <Alert message={error} />{notice && <Alert message={notice} tone="success" />}
    {loading ? <Loading /> : !competitions.length ? <section className="content-card groups-empty">
      <div className="groups-empty-mark"><Icon name="calendar" size={22} /></div><h2>{t("groups.noCompetitions")}</h2><p>{t("groups.noCompetitionsHint")}</p>
      <a className="secondary-button" href="/competitions">{t("groups.manageCompetitions")}</a>
    </section> : <>
      <section className="groups-filter-panel" aria-label={t("groups.filters")}>
        <div className="groups-search-row">
          <label className="groups-search-box">
            <Icon name="search" size={17} />
            <span className="groups-visually-hidden">{t("groups.search")}</span>
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("groups.searchPlaceholder")} />
            {query && <button type="button" className="groups-clear-search" onClick={() => setQuery("")} aria-label={t("groups.clearSearch")}>×</button>}
          </label>
          <button type="button" className={"groups-regex-toggle" + (regexMode ? " active" : "")} aria-pressed={regexMode} onClick={() => setRegexMode((value) => !value)} title={t("groups.regexHint")}>.* <span>{t("groups.regex")}</span></button>
        </div>
        {searchMatcher.error && <p className="groups-filter-error">{searchMatcher.error}</p>}
        <div className="groups-filter-controls">
          <label><span>{t("groups.competition")}</span><select value={competitionId} onChange={(event) => setCompetitionId(event.target.value)}>
            <option value="">{t("groups.allCompetitions")}</option>
            {competitions.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
          </select></label>
          <label><span>{t("groups.dateFilter")}</span><select value={dateFilter} onChange={(event) => setDateFilter(event.target.value)}>
            <option value="all">{t("groups.allDates")}</option><option value="upcoming">{t("groups.upcoming")}</option><option value="past">{t("groups.past")}</option>
          </select></label>
          <label><span>{t("groups.rosterFilter")}</span><select value={rosterFilter} onChange={(event) => setRosterFilter(event.target.value)}>
            <option value="all">{t("groups.allGroups")}</option><option value="assigned">{t("groups.withAthletes")}</option><option value="empty">{t("groups.withoutAthletes")}</option>
          </select></label>
        </div>
        {matchingCompetitions.length > 0 && <div className="groups-search-results">
          <span>{t("groups.matchingCompetitions")}</span>
          {matchingCompetitions.map((event) => <button type="button" className={competitionId === event.id ? "active" : ""} key={event.id} onClick={() => setCompetitionId(event.id)}>{event.name}</button>)}
        </div>}
      </section>
      <section className="groups-competition-bar">
        <strong>{competition?.name || t("groups.allCompetitions")}</strong>
        <span className="groups-competition-meta">{competition ? formatDate(competition.competitionDate) + (competition.location ? " · " + competition.location : "") : t("groups.allCompetitionsHint", { count: competitions.length })}</span>
      </section>
      <div className="groups-summary"><div className="groups-summary-icon"><Icon name="users" size={20} /></div>
        <div><strong>{competition?.name || t("groups.allCompetitions")}</strong><span>{visibleGroups.length} {t(visibleGroups.length === 1 ? "groups.groupSingular" : "groups.groupPlural")}<i>·</i>{visibleGroups.reduce((sum, item) => sum + (item.athleteIds?.length || 0), 0)} {t("groups.assignedAthletes")}</span></div>
        <button className="secondary-button groups-summary-action" onClick={createGroup}><Icon name="plus" size={15} /> {t("groups.addGroup")}</button>
      </div>
      {!visibleGroups.length ? <section className="content-card groups-empty groups-empty-compact"><div className="groups-empty-mark"><Icon name="users" size={22} /></div>
        <h2>{query ? t("groups.noMatches") : t("groups.emptyTitle")}</h2><p>{query ? t("groups.noMatchesHint") : t("groups.emptyDescription")}</p><button className="primary-button" onClick={createGroup}><Icon name="plus" size={15} /> {t("groups.createFirst")}</button>
      </section> : <section className="groups-grid">
        {visibleGroups.map((group) => {
          const event = competitionById.get(group.competitionId);
          const members = (group.athleteIds || []).map((id) => athleteById.get(id)).filter(Boolean);
          return <article className="content-card group-card" key={group.id}>
            <div className="group-card-top"><div className="group-card-icon"><Icon name="users" size={19} /></div><div className="group-card-actions">
              <button className="icon-action" aria-label={t("common.edit")} onClick={() => editGroup(group)}><Icon name="edit" size={16} /></button>
              <button className="icon-action danger" aria-label={t("common.delete")} onClick={() => remove(group)}><Icon name="trash" size={16} /></button>
            </div></div>
            <h2>{group.name}</h2>
            {!competitionId && <div className="group-competition-label">{event?.name}<small>{formatDate(event?.competitionDate)}</small></div>}
            <div className="group-member-count"><strong>{members.length}</strong><span>{t(members.length === 1 ? "groups.athleteSingular" : "groups.athletePlural")}</span></div>
            <div className="group-member-list">{members.length ? members.map((athlete) => <div className="group-member" key={athlete.id}><span className="group-member-avatar">{athlete.name?.[0]?.toUpperCase() || "A"}</span><span>{athlete.name}</span></div>) : <p className="group-no-members">{t("groups.noAthletes")}</p>}</div>
            <button className="group-manage-button" onClick={() => editGroup(group)}>{t("groups.manageAthletes")} <Icon name="arrow" size={14} /></button>
          </article>;
        })}
      </section>}
    </>}
    {editor && <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setEditor(null)}>
      <section className="modal group-modal" role="dialog" aria-modal="true" aria-labelledby="group-form-title">
        <button className="modal-close" aria-label={t("common.cancel")} onClick={() => setEditor(null)}>×</button>
        <span className="eyebrow">{editor.id ? t("groups.editEyebrow") : t("groups.createEyebrow")}</span><h2 id="group-form-title">{editor.id ? t("groups.editTitle") : t("groups.createTitle")}</h2>
        <form onSubmit={save}>
          <div className="group-form-fields">
            <label>{t("groups.name")}<input autoFocus required maxLength={150} value={editor.name} placeholder={t("groups.namePlaceholder")} onChange={(event) => setEditor({ ...editor, name: event.target.value })} /></label>
            <label>{t("groups.competition")}<select required value={editor.competitionId} onChange={(event) => setEditor({ ...editor, competitionId: event.target.value })}><option value="" disabled>{t("common.select")}</option>{competitions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          </div>
          <div className="group-athlete-picker-heading"><div><h3>{t("groups.associateAthletes")}</h3><p>{t("groups.associateHint")}</p></div><span>{editor.athleteIds.length} {t("groups.selected")}</span></div>
          <div className="group-athlete-picker">{athletes.length ? athletes.map((athlete) => {
            const checked = editor.athleteIds.includes(athlete.id);
            return <label className={"group-athlete-option" + (checked ? " selected" : "")} key={athlete.id}>
              <input type="checkbox" checked={checked} onChange={() => toggle(athlete.id)} /><span className="group-member-avatar">{athlete.name?.[0]?.toUpperCase() || "A"}</span>
              <span className="group-athlete-option-copy"><strong>{athlete.name}</strong><small>{athlete.email}</small></span><span className="group-check-mark">✓</span>
            </label>;
          }) : <p className="group-no-athletes-available">{t("groups.noAthletesAvailable")}</p>}</div>
          <div className="group-modal-actions"><button type="button" className="secondary-button" onClick={() => setEditor(null)}>{t("common.cancel")}</button>
            <button type="submit" className="primary-button" disabled={saving || !editor.name.trim()}>{saving ? t("groups.saving") : editor.id ? t("common.save") : t("groups.create")}</button>
          </div>
        </form>
      </section>
    </div>}
  </div>;
}
