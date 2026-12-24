import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, AlertTriangle, Archive, ArrowDownToLine, Bell, Boxes, CalendarDays, CheckCircle2,
  ChevronDown, CircleHelp, Cloud, Command, Database, LogOut, RefreshCw,
  RotateCcw, ShieldCheck, Sparkles, Trash2, TrendingUp
} from "lucide-react";
import { api, asArray } from "./api";
import type { Alarm, AuditResponse, BillingRecord, Dataset, ForecastResponse, Summary } from "./types";
import { AlarmChart, ForecastChart, ProviderChart } from "./components/ChartPanel";
import TracePanel, { type TraceMessage } from "./components/TracePanel";
import RecordsTable from "./components/RecordsTable";
import ManagementDialogs from "./components/ManagementDialogs";
import type { RecordTab } from "./components/RecordsTable";
import logoUrl from "../logo.svg";

const money = (value?: number) => Number(value ?? 0).toLocaleString(undefined, { style: "currency", currency: "USD" });
const number = (value?: number) => Number(value ?? 0).toLocaleString();

async function fetchRecordsForView(
  datasetId: string,
  period: string,
  tab: RecordTab,
  provider: string,
  page: number,
  topN: number
) {
  if (tab === "top") {
    const result = await api.topRecords(datasetId, topN);
    return { content: asArray(result), totalPages: 1 };
  }
  if (tab === "provider") {
    if (!provider) return { content: [], totalPages: 1 };
    return api.providerRecords(datasetId, provider, period, page);
  }
  return api.records(datasetId, period, page);
}

function useToast() {
  const [toast, setToast] = useState<{ message: string; kind: "success" | "error" } | null>(null);
  const notify = useCallback((message: string, kind: "success" | "error" = "error") => {
    setToast({ message, kind });
    window.setTimeout(() => setToast(null), 4200);
  }, []);
  return { toast, notify };
}

function StatCard({ label, value, detail, icon: Icon }: { label: string; value: string; detail?: string; icon: typeof Database }) {
  return <article className="stat-card"><div className="stat-top"><span>{label}</span><span className="stat-icon"><Icon size={16} /></span></div><strong>{value}</strong>{detail && <small>{detail}</small>}</article>;
}

export default function App() {
  const { toast, notify } = useToast();
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [showArchivedDatasets, setShowArchivedDatasets] = useState(false);
  const [datasetId, setDatasetId] = useState("");
  const [periods, setPeriods] = useState<string[]>([]);
  const [period, setPeriod] = useState("");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [alarms, setAlarms] = useState<Alarm[]>([]);
  const [records, setRecords] = useState<BillingRecord[]>([]);
  const [providers, setProviders] = useState<string[]>([]);
  const [provider, setProvider] = useState("");
  const [recordTab, setRecordTab] = useState<RecordTab>("all");
  const [topN, setTopN] = useState(10);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [selected, setSelected] = useState<BillingRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [recordsBusy, setRecordsBusy] = useState(false);
  const [traceMessages, setTraceMessages] = useState<TraceMessage[]>([]);
  const [traceBusy, setTraceBusy] = useState(false);
  const [forecast, setForecast] = useState<ForecastResponse | null>(null);
  const [forecastBusy, setForecastBusy] = useState(false);
  const [audit, setAudit] = useState<AuditResponse | null>(null);
  const [auditBusy, setAuditBusy] = useState(false);
  const [activePage, setActivePage] = useState<"overview" | "workflow">("overview");
  const [showAlarms, setShowAlarms] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  const [datasetMenuOpen, setDatasetMenuOpen] = useState(false);
  const [refreshBusy, setRefreshBusy] = useState(false);

  const refreshDatasets = useCallback(async () => {
    const data = showArchivedDatasets ? await api.archivedDatasets() : await api.datasets();
    setDatasets(data);
    if (datasetId && data.some(item => item.id === datasetId)) {
      return;
    }
    if (!showArchivedDatasets && data.length) {
      let latest: Dataset | undefined;
      try { latest = await api.latestDataset(); } catch { latest = data.find(item => item.status === "READY") ?? data[0]; }
      setDatasetId(latest?.id ?? data[0]?.id ?? "");
    } else {
      setDatasetId(data[0]?.id ?? "");
    }
    if (!data.length) {
      setPeriods([]);
      setPeriod("");
      setSummary(null);
      setAlarms([]);
      setRecords([]);
      setSelected(null);
      if (!showArchivedDatasets) setShowWelcome(true);
    } else if (showArchivedDatasets) {
      setShowWelcome(false);
    }
  }, [datasetId, showArchivedDatasets]);

  useEffect(() => {
    refreshDatasets().catch(() => setShowWelcome(true));
  }, [refreshDatasets]);

  useEffect(() => {
    if (!datasetId) return;
    let cancelled = false;
    (async () => {
      try {
        const raw = await api.periods(datasetId);
        const values = asArray(raw as string[] | { content?: string[] });
        if (cancelled) return;
        setPeriods(values);
        setPeriod(current => current && values.includes(current) ? current : values[values.length - 1] ?? "");
      } catch (error) {
        notify(error instanceof Error ? error.message : "Could not load billing periods.");
      }
    })();
    return () => { cancelled = true; };
  }, [datasetId, notify]);

  useEffect(() => {
    if (!datasetId || !period) return;
    let cancelled = false;
    setBusy(true);
    (async () => {
      try {
        const [summaryData, alarmData] = await Promise.all([
          api.summary(datasetId, period),
          api.alarms(datasetId, period).catch(() => [])
        ]);
        if (cancelled) return;
        setSummary(summaryData);
        const alarmList = asArray(alarmData as Alarm[] | { content?: Alarm[] });
        setAlarms(alarmList);
        setProviders(Object.keys(summaryData.chargesByProvider ?? {}));
      } catch (error) {
        if (!cancelled) notify(error instanceof Error ? error.message : "Could not load dashboard data.");
      } finally {
        if (!cancelled) setBusy(false);
      }
    })();
    return () => { cancelled = true; };
  }, [datasetId, period, notify]);

  const loadRecords = useCallback(async () => {
    if (!datasetId || !period) return;
    setRecordsBusy(true);
    try {
      const result = await fetchRecordsForView(datasetId, period, recordTab, provider, page, topN);
      setRecords(result.content ?? []);
      setTotalPages(result.totalPages ?? 1);
      setSelected(result.content?.[0] ?? null);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not load billing records.");
    } finally {
      setRecordsBusy(false);
    }
  }, [datasetId, period, page, provider, recordTab, topN, notify]);

  useEffect(() => { loadRecords(); }, [loadRecords]);

  const refreshDashboard = useCallback(async () => {
    setRefreshBusy(true);
    try {
      const available = showArchivedDatasets ? await api.archivedDatasets() : await api.datasets();
      setDatasets(available);
      let selectedId = datasetId;
      if (!selectedId || !available.some(item => item.id === selectedId)) {
        if (showArchivedDatasets) {
          selectedId = available[0]?.id ?? "";
        } else {
          try { selectedId = (await api.latestDataset()).id; }
          catch { selectedId = available.find(item => item.status === "READY")?.id ?? available[0]?.id ?? ""; }
        }
      }
      if (!selectedId) {
        setDatasetId("");
        setPeriods([]);
        setPeriod("");
        setSummary(null);
        setAlarms([]);
        setRecords([]);
        setShowWelcome(true);
        notify("No billing datasets are available.", "success");
        return;
      }

      setDatasetId(selectedId);
      const periodResult = await api.periods(selectedId);
      const availablePeriods = asArray(periodResult as string[] | { content?: string[] });
      setPeriods(availablePeriods);
      const selectedPeriod = period && availablePeriods.includes(period)
        ? period : (availablePeriods[availablePeriods.length - 1] ?? "");
      setPeriod(selectedPeriod);

      if (!selectedPeriod) {
        setSummary(null);
        setAlarms([]);
        setRecords([]);
        notify("Dataset refreshed. No billing periods are available yet.", "success");
        return;
      }

      const [summaryResult, alarmResult, recordResult] = await Promise.all([
        api.summary(selectedId, selectedPeriod),
        api.alarms(selectedId, selectedPeriod),
        fetchRecordsForView(selectedId, selectedPeriod, recordTab, provider, page, topN)
      ]);
      setSummary(summaryResult);
      setAlarms(asArray(alarmResult as Alarm[] | { content?: Alarm[] }));
      setProviders(Object.keys(summaryResult.chargesByProvider ?? {}));
      setRecords(recordResult.content ?? []);
      setTotalPages(recordResult.totalPages ?? 1);
      setSelected(recordResult.content?.[0] ?? null);
      setShowWelcome(false);
      notify("Dashboard data refreshed.", "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not refresh dashboard data.");
    } finally {
      setRefreshBusy(false);
    }
  }, [datasetId, period, provider, page, recordTab, topN, showArchivedDatasets, notify]);

  const refreshAlarmData = useCallback(async () => {
    if (!datasetId || !period) return;
    const latestAlarms = await api.alarms(datasetId, period);
    setAlarms(asArray(latestAlarms as Alarm[] | { content?: Alarm[] }));
  }, [datasetId, period]);

  const severityCounts = useMemo(() => {
    const counts: Record<string, number> = { LOW: 0, MEDIUM: 0, HIGH: 0, UNKNOWN: 0 };
    alarms.forEach(alarm => {
      const severity = (alarm.alarmSeverity || "UNKNOWN").toUpperCase();
      counts[severity] = (counts[severity] ?? 0) + 1;
    });
    return counts;
  }, [alarms]);

  const sendTrace = async (prompt: string) => {
    if (!datasetId || !period) return notify("Load billing data and select a period first.");
    setTraceMessages(current => [...current, { role: "user", content: prompt }]);
    setTraceBusy(true);
    try {
      const result = await api.trace(datasetId, prompt, period);
      let answer = result.answer || result.reply || "No response returned.";
      if (result.sql) answer += `\n\n### Generated SQL\n\n\`\`\`sql\n${result.sql}\n\`\`\``;
      if (result.reasoning) answer += `\n\n### Reasoning\n\n${result.reasoning}`;
      setTraceMessages(current => [...current, { role: "assistant", content: answer }]);
    } catch (error) {
      setTraceMessages(current => [...current, { role: "assistant", content: error instanceof Error ? error.message : "Trace is unavailable." }]);
    } finally { setTraceBusy(false); }
  };

  const generateForecast = useCallback(async () => {
    setForecastBusy(true);
    try {
      setForecast(await api.forecast());
    } catch (error) {
      notify(error instanceof Error ? error.message : "Forecast service unavailable.");
    } finally {
      setForecastBusy(false);
    }
  }, [notify]);

  // Generate once when the dashboard mounts; subsequent runs are user-triggered.
  const forecastRequested = useRef(false);
  useEffect(() => {
    if (forecastRequested.current) return;
    forecastRequested.current = true;
    void generateForecast();
  }, [generateForecast]);

  const runAudit = async () => {
    if (!datasetId || !period) return;
    setAuditBusy(true);
    try {
      const result = await api.audit(datasetId, period);
      setAudit(result);
      notify(`Audit complete: scanned ${number(result.totalRecordsScanned)} records.`, "success");
    } catch (error) { notify(error instanceof Error ? error.message : "Audit service unavailable."); }
    finally { setAuditBusy(false); }
  };

  const loadDemo = async () => {
    setBusy(true);
    try {
      await api.loadDemo();
      const demoId = "00000000-0000-0000-0000-000000000000";
      setDatasetId(demoId);
      setShowWelcome(false);
      notify("Demo dataset requested. Loading billing periods…", "success");
      window.setTimeout(() => refreshDatasets().catch(() => undefined), 1600);
    } catch (error) { notify(error instanceof Error ? error.message : "Could not load demo data."); }
    finally { setBusy(false); }
  };

  const downloadCsv = (sourceRecords: BillingRecord[], fileName: string) => {
    const rows = [["Service", "Provider", "Charge", "Account", "Resource"], ...sourceRecords.map(record => [
      record.serviceName ?? "", record.cloudProvider ?? "", String(record.totalCharge ?? ""),
      record.accountName ?? "", record.resourceId ?? ""
    ])];
    const csv = rows.map(row => row.map(value => `"${value.replaceAll('"', '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url; link.download = fileName; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const exportRecords = useCallback(async () => {
    if (!datasetId || !period) {
      notify("Select a dataset and billing period first.");
      return;
    }
    if (recordTab === "all") {
      window.location.assign(api.recordExportUrl(datasetId, period));
      return;
    }
    if (recordTab === "top") {
      downloadCsv(records, `top-billing-records-${period}.csv`);
      return;
    }
    if (!provider) {
      notify("Select a cloud provider first.");
      return;
    }

    try {
      const firstPage = await api.providerRecords(datasetId, provider, period, 0, 100);
      const providerRecords = [...(firstPage.content ?? [])];
      for (let currentPage = 1; currentPage < (firstPage.totalPages ?? 1); currentPage++) {
        const nextPage = await api.providerRecords(datasetId, provider, period, currentPage, 100);
        providerRecords.push(...(nextPage.content ?? []));
      }
      downloadCsv(providerRecords, `billing-records-${provider}-${period}.csv`);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not export provider records.");
    }
  }, [datasetId, period, recordTab, provider, records, notify]);

  useEffect(() => {
    const handler = () => { void exportRecords(); };
    window.addEventListener("blueprint:export-records", handler);
    return () => window.removeEventListener("blueprint:export-records", handler);
  }, [exportRecords]);

  const archiveSelectedDataset = async () => {
    if (!datasetId || !window.confirm("Archive this dataset? You can restore it later from the archived datasets view.")) return;
    try {
      await api.archiveDataset(datasetId);
      setDatasetMenuOpen(false);
      setShowArchivedDatasets(true);
      notify("Dataset archived.", "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not archive dataset.");
    }
  };

  const restoreSelectedDataset = async () => {
    if (!datasetId) return;
    try {
      await api.restoreDataset(datasetId);
      setDatasetMenuOpen(false);
      setShowArchivedDatasets(false);
      notify("Dataset restored.", "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not restore dataset.");
    }
  };

  const deleteSelectedDataset = async () => {
    const selectedDataset = datasets.find(item => item.id === datasetId);
    if (!datasetId || !window.confirm(`Permanently delete "${selectedDataset?.sourceFilename || "this dataset"}" and its billing records, alarms, and reports? This cannot be undone.`)) return;
    try {
      await api.deleteDataset(datasetId);
      setDatasetMenuOpen(false);
      await refreshDatasets();
      notify("Dataset deleted.", "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not delete dataset.");
    }
  };

  const activeDataset = datasets.find(item => item.id === datasetId);
  const highRecord = summary?.highestChargeRecord;

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Blueprint home">
          <img className="brand-logo" src={logoUrl} alt="" />
          <span><strong>Blueprint</strong><small>Multi-Cloud FinOps</small></span>
        </a>
        <nav className="primary-nav" aria-label="Main navigation">
          <button className={activePage === "overview" ? "nav-item active" : "nav-item"} onClick={() => setActivePage("overview")}><Activity size={15} /> Overview</button>
          <button className={activePage === "workflow" ? "nav-item active" : "nav-item"} onClick={() => setActivePage("workflow")}><Boxes size={15} /> Agentic workflow</button>
        </nav>
        <div className="topbar-right">
          <span className="signed-in"><span className="online-dot" /> {JSON.parse(sessionStorage.getItem("blueprintSession") || localStorage.getItem("blueprintSession") || "{}")?.username || "Guest"} session</span>
          <button className="icon-button" title="Help" onClick={() => notify("Use the dashboard to inspect billing, alarms, forecasts, and audit results.", "success")}><CircleHelp size={17} /></button>
          <button className="text-button" onClick={() => { window.location.href = "/about"; }}>About</button>
          <button className="text-button" onClick={() => { sessionStorage.removeItem("blueprintSession"); localStorage.removeItem("blueprintSession"); window.location.href = "/login"; }}><LogOut size={15} /> Sign out</button>
        </div>
      </header>

      <main className="main-content">
        <section className="context-bar">
          <div className="context-left">
            <label className="select-control"><span>Dataset</span><select value={datasetId} onChange={event => { setDatasetId(event.target.value); setPage(0); }}><option value="">Select dataset</option>{datasets.map(item => <option key={item.id} value={item.id}>{item.sourceFilename || item.id} · {item.status || "READY"}</option>)}</select><ChevronDown size={14} /></label>
            <label className="select-control period-control"><span>Period</span><select value={period} onChange={event => { setPeriod(event.target.value); setPage(0); }}><option value="">Select period</option>{periods.map(item => <option key={item} value={item}>{item}</option>)}</select><ChevronDown size={14} /></label>
          </div>
          <div className="context-actions">
            <div className="context-status-actions">
              <span className="dataset-status"><span className="online-dot" />{activeDataset?.status || (datasetId ? "Connected" : "No dataset")}</span>
              <div className="dataset-actions-menu">
                <button className="button button-quiet" type="button" disabled={!datasetId}
                  aria-expanded={datasetMenuOpen} onClick={() => setDatasetMenuOpen(current => !current)}>
                  Dataset actions <ChevronDown size={14}/>
                </button>
                {datasetMenuOpen && <div className="dataset-actions-popover">
                  {showArchivedDatasets
                    ? <button type="button" onClick={() => void restoreSelectedDataset()}><RotateCcw size={14}/> Restore dataset</button>
                    : <button type="button" onClick={() => void archiveSelectedDataset()}><Archive size={14}/> Archive dataset</button>}
                  <button className="dataset-delete-action" type="button" onClick={() => void deleteSelectedDataset()}><Trash2 size={14}/> Delete dataset</button>
                </div>}
              </div>
              <button className="button button-primary" onClick={loadDemo} disabled={busy}><Database size={15} /> Load demo data</button>
            </div>
            <div className="context-icon-actions">
              <button className="button button-quiet icon-action" type="button" title={refreshBusy ? "Refreshing dashboard" : "Refresh dashboard"} aria-label="Refresh dashboard" onClick={() => void refreshDashboard()} disabled={refreshBusy}><RefreshCw size={16} className={refreshBusy ? "spin" : ""} /></button>
              <button className="button button-quiet icon-action alarm-action" type="button" title="Alarms" aria-label={`Alarms: ${alarms.length}`} onClick={() => setShowAlarms(true)}><Bell size={16} /><span className="alarm-count">{alarms.length}</span></button>
              <button className={`button icon-action ${showArchivedDatasets ? "button-primary" : "button-quiet"}`} type="button" title={showArchivedDatasets ? "Show active datasets" : "Show archived datasets"} aria-label={showArchivedDatasets ? "Show active datasets" : "Show archived datasets"} aria-pressed={showArchivedDatasets} onClick={() => {
                setShowArchivedDatasets(current => !current);
                setDatasetMenuOpen(false);
              }}><Archive size={16} /></button>
              <ManagementDialogs datasetId={datasetId} period={period} onRefresh={refreshDashboard} onAlarmsUpdated={refreshAlarmData} notify={notify} />
            </div>
          </div>
        </section>

        {activePage === "overview" ? <>
          <section className="page-intro"><div><div className="eyebrow">Cloud spend intelligence</div><h1>Overview</h1><p>Understand spend, surface risk, and explore your cloud billing data.</p></div><div className="period-caption"><CalendarDays size={15} /> {period || "No billing period selected"}</div></section>

          <section className="stats-grid">
            <StatCard label="Total records" value={busy ? "—" : number(summary?.totalRecords)} icon={Database} />
            <StatCard label="Total charges" value={busy ? "—" : money(summary?.totalCharges)} detail="Across connected cloud providers" icon={Cloud} />
            <StatCard label="Average charge" value={busy ? "—" : money(summary?.averageCharge)} icon={TrendingUp} />
            <StatCard label="Highest charge" value={busy ? "—" : money(highRecord?.totalCharge)} detail={highRecord?.accountName || "No account details"} icon={Activity} />
          </section>

          <TracePanel messages={traceMessages} loading={traceBusy} onSend={sendTrace} />

          <section className="analytics-grid">
            <article className="panel chart-panel"><div className="panel-heading"><div><div className="eyebrow">Spend distribution</div><h2>Charges by provider</h2></div><span className="panel-meta">Selected period</span></div><ProviderChart values={summary?.chargesByProvider ?? {}} /></article>
            <article className="panel chart-panel"><div className="panel-heading"><div><div className="eyebrow">Risk signals</div><h2>Alarms by severity</h2></div><button className="inline-link" onClick={() => setShowAlarms(true)}>View alarms</button></div><AlarmChart values={severityCounts} /><div className="chart-footnote">{alarms.length} alarms detected in the selected billing period.</div></article>
            <section className="panel action-panel audit-engine-panel"><div className="panel-heading"><div><div className="eyebrow">Governance</div><h2>Audit engine</h2></div><span className="feature-icon amber"><ShieldCheck size={17} /></span></div><p>Scan billing records for duplicate charges and other detected anomalies.</p><button className="button button-quiet button-wide" onClick={runAudit} disabled={auditBusy}>{auditBusy ? "Scanning…" : "Run audit"}</button>{audit && <div className="audit-inline"><strong>{audit.findings?.length ?? 0} findings</strong><span>{number(audit.totalRecordsScanned)} records scanned</span></div>}</section>
          </section>

          <section className="panel forecast-panel">
            <div className="panel-heading">
              <div><div className="eyebrow">Machine learning estimate</div><h2>Historical and forecasted charges</h2></div>
              <div className="forecast-actions">
                {forecast && <span className="status-pill status-success"><CheckCircle2 size={13} /> Forecast ready</span>}
                <button className="button button-quiet button-small" type="button" onClick={() => void generateForecast()} disabled={forecastBusy} aria-label="Refresh forecast" title="Refresh forecast">
                  <RefreshCw size={14} className={forecastBusy ? "spin" : ""} /> {forecastBusy ? "Refreshing…" : "Refresh"}
                </button>
              </div>
            </div>
            {forecast ? <ForecastChart historical={forecast.historical ?? []} forecasts={forecast.forecasts ?? []} /> : <div className="chart-empty">{forecastBusy ? "Generating forecast…" : "Forecast is not available. Use Refresh to try again."}</div>}
          </section>

          {audit && <section className="panel audit-panel"><div className="panel-heading"><div><div className="eyebrow">Audit results</div><h2>Detected findings</h2></div><span className={audit.findings?.length ? "status-pill status-warning" : "status-pill status-success"}>{audit.findings?.length ? `${audit.findings.length} findings` : "No findings"}</span></div>{audit.findings?.length ? audit.findings.map((finding, index) => <article className="audit-finding" key={`${finding.type}-${index}`}><div className="audit-finding-heading"><strong>{finding.type}</strong><span className={`severity severity-${finding.severity.toLowerCase()}`}>{finding.severity}</span></div><p>{finding.description}</p>{finding.duplicates?.length ? <div className="table-scroll audit-finding-table"><table><thead><tr><th>Service</th><th>Provider</th><th>Charge</th><th>Account</th><th>Count</th></tr></thead><tbody>{finding.duplicates.map((duplicate, duplicateIndex) => <tr key={`${finding.type}-${duplicateIndex}`}><td>{duplicate.serviceName || "—"}</td><td>{duplicate.cloudProvider || "—"}</td><td>{money(duplicate.totalCharge)}</td><td>{duplicate.accountName || "—"}</td><td><strong>{duplicate.count ?? "—"}{duplicate.count == null ? "" : "×"}</strong></td></tr>)}</tbody></table></div> : <p className="muted audit-no-records">No duplicate record details were returned for this finding.</p>}</article>) : <p className="muted">No anomalies detected across {number(audit.totalRecordsScanned)} records.</p>}</section>}

          <section className="records-layout">
            <RecordsTable records={records} providers={providers} loading={recordsBusy} selected={selected} onSelect={setSelected}
              tab={recordTab} onTabChange={tab => {
                setRecordTab(tab);
                if (tab !== "provider") setProvider("");
                setPage(0);
              }} topN={topN}
              provider={provider} onProviderChange={value => { setProvider(value); setPage(0); }}
              page={page} totalPages={totalPages} onPageChange={setPage}
              onTopSearch={count => {
                const validCount = Number.isFinite(count) ? count : 10;
                setTopN(Math.min(100, Math.max(1, validCount)));
                setProvider("");
                setPage(0);
                setRecordTab("top");
              }} />
            <aside className="panel record-detail"><div className="eyebrow">Selected record</div>{selected ? <><h3>{selected.serviceName || selected.resourceId || "Billing record"}</h3><p>{selected.description || "No description is available for this billing record."}</p><dl><div><dt>Resource</dt><dd>{selected.resourceId || "—"}</dd></div><div><dt>Provider</dt><dd>{selected.cloudProvider || "—"}</dd></div><div><dt>Charge</dt><dd>{money(selected.totalCharge)}</dd></div><div><dt>Account</dt><dd>{selected.accountName || "—"}</dd></div></dl></> : <p className="muted">Select a billing record to inspect its details.</p>}</aside>
          </section>
        </> : <section className="workflow-page"><div className="page-intro"><div><div className="eyebrow">Automation design</div><h1>Agentic workflow</h1><p>A planned sequence for turning new billing data into an executive briefing.</p></div><span className="status-pill status-neutral">Concept workflow</span></div><div className="workflow-canvas"><div className="workflow-step"><span>01</span><strong>Billing data ingested</strong><small>New cloud billing records arrive.</small></div><div className="workflow-connector" /><div className="workflow-step"><span>02</span><strong>Audit records</strong><small>Identify duplicate charges and anomalies.</small></div><div className="workflow-connector" /><div className="workflow-step"><span>03</span><strong>Forecast spend</strong><small>Estimate future costs from history.</small></div><div className="workflow-connector" /><div className="workflow-step"><span>04</span><strong>Analyze with Trace</strong><small>Apply billing and organization context.</small></div><div className="workflow-connector" /><div className="workflow-step"><span>05</span><strong>Prepare briefing</strong><small>Generate an executive-ready summary.</small></div><div className="workflow-connector" /><div className="workflow-step"><span>06</span><strong>Notify stakeholders</strong><small>Deliver the report and alert on material risk.</small></div></div><div className="workflow-note"><Sparkles size={17} /><span>This is a visualization of the intended workflow, not an indication that every step is currently automated.</span></div></section>}
        <footer className="app-footer"><span>Blueprint · Multi-Cloud FinOps</span><span>© 2026 Jawad Azeem</span></footer>
      </main>

      {showWelcome && <div className="welcome-overlay"><section className="welcome-card"><span className="welcome-mark"><Command size={26} /></span><div className="eyebrow">Multi-cloud cost intelligence</div><h2>Welcome to Blueprint</h2><p>Load a demo billing dataset to explore the dashboard, Trace, forecasting, and audit engine.</p><button className="button button-primary button-wide" onClick={loadDemo} disabled={busy}>{busy ? "Loading demo data…" : "Load demo dataset"}</button></section></div>}

      {showAlarms && <div className="dialog-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setShowAlarms(false); }}><section className="dialog"><div className="dialog-header"><div><div className="eyebrow">Risk signals</div><h2>Billing alarms</h2></div><div className="alarm-dialog-actions"><a className="button button-quiet button-small" href={datasetId && period ? api.alarmExportUrl(datasetId, period) : undefined} aria-disabled={!datasetId || !period}><ArrowDownToLine size={14}/> Export CSV</a><button className="icon-button" aria-label="Close alarms" onClick={() => setShowAlarms(false)}>×</button></div></div><div className="alarm-list">{alarms.length ? alarms.map((alarm, index) => <article className="alarm-row" key={alarm.id ?? index}><span className={`severity severity-${(alarm.alarmSeverity || "unknown").toLowerCase()}`}>{alarm.alarmSeverity || "Unknown"}</span><div><strong>{alarm.title || alarm.serviceName || "Billing alarm"}</strong><p>{alarm.description || alarm.accountName || "Review the associated billing record."}</p></div><strong>{alarm.totalCharge == null ? "" : money(alarm.totalCharge)}</strong></article>) : <p className="muted">No alarms found for this billing period.</p>}</div></section></div>}

      {toast && <div className={`toast toast-${toast.kind}`} role="status">{toast.kind === "success" ? <CheckCircle2 size={17} /> : <AlertTriangle size={17} />}{toast.message}</div>}
    </div>
  );
}
