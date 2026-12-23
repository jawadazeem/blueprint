import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity, AlertTriangle, ArrowDownToLine, Bell, Boxes, CalendarDays, CheckCircle2,
  ChevronDown, CircleHelp, Cloud, Command, Database, FileText, LogOut, RefreshCw,
  Settings2, ShieldCheck, Sparkles, TrendingUp
} from "lucide-react";
import { api, asArray } from "./api";
import type { Alarm, AuditResponse, BillingRecord, Dataset, ForecastResponse, Summary } from "./types";
import { AlarmChart, ForecastChart, ProviderChart } from "./components/ChartPanel";
import TracePanel, { type TraceMessage } from "./components/TracePanel";
import RecordsTable from "./components/RecordsTable";

const money = (value?: number) => Number(value ?? 0).toLocaleString(undefined, { style: "currency", currency: "USD" });
const number = (value?: number) => Number(value ?? 0).toLocaleString();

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
  const [datasetId, setDatasetId] = useState("");
  const [periods, setPeriods] = useState<string[]>([]);
  const [period, setPeriod] = useState("");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [alarms, setAlarms] = useState<Alarm[]>([]);
  const [records, setRecords] = useState<BillingRecord[]>([]);
  const [providers, setProviders] = useState<string[]>([]);
  const [provider, setProvider] = useState("");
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

  const refreshDatasets = useCallback(async () => {
    const data = await api.datasets();
    setDatasets(data);
    if (!datasetId && data.length) {
      let latest: Dataset | undefined;
      try { latest = await api.latestDataset(); } catch { latest = data.find(item => item.status === "READY") ?? data[0]; }
      setDatasetId(latest?.id ?? data[0].id);
    }
    if (!data.length) setShowWelcome(true);
  }, [datasetId]);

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
      const result = provider
        ? await api.providerRecords(datasetId, provider, period, page)
        : await api.records(datasetId, period, page);
      setRecords(result.content ?? []);
      setTotalPages(result.totalPages ?? 1);
      setSelected(result.content?.[0] ?? null);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not load billing records.");
    } finally {
      setRecordsBusy(false);
    }
  }, [datasetId, period, page, provider, notify]);

  useEffect(() => { loadRecords(); }, [loadRecords]);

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
      if (result.sql) answer += `\n\nSQL\n${result.sql}`;
      if (result.reasoning) answer += `\n\nReasoning\n${result.reasoning}`;
      setTraceMessages(current => [...current, { role: "assistant", content: answer }]);
    } catch (error) {
      setTraceMessages(current => [...current, { role: "assistant", content: error instanceof Error ? error.message : "Trace is unavailable." }]);
    } finally { setTraceBusy(false); }
  };

  const generateForecast = async () => {
    setForecastBusy(true);
    try { setForecast(await api.forecast()); }
    catch (error) { notify(error instanceof Error ? error.message : "Forecast service unavailable."); }
    finally { setForecastBusy(false); }
  };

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

  const exportRecords = () => {
    const rows = [["Service", "Provider", "Charge", "Account", "Resource"], ...records.map(record => [
      record.serviceName ?? "", record.cloudProvider ?? "", String(record.totalCharge ?? ""),
      record.accountName ?? "", record.resourceId ?? ""
    ])];
    const csv = rows.map(row => row.map(value => `"${value.replaceAll('"', '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url; link.download = `blueprint-${period || "records"}.csv`; link.click();
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    const handler = () => exportRecords();
    window.addEventListener("blueprint:export-records", handler);
    return () => window.removeEventListener("blueprint:export-records", handler);
  });

  const activeDataset = datasets.find(item => item.id === datasetId);
  const highRecord = summary?.highestChargeRecord;

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Blueprint home">
          <span className="brand-mark"><Command size={21} strokeWidth={2.1} /></span>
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
            <span className="dataset-status"><span className="online-dot" />{activeDataset?.status || (datasetId ? "Connected" : "No dataset")}</span>
            <button className="button button-quiet" onClick={() => setShowAlarms(true)}><Bell size={15} /> Alarms <span className="alarm-count">{alarms.length}</span></button>
            <button className="button button-quiet" onClick={() => refreshDatasets().catch(error => notify(String(error)))}><RefreshCw size={15} /> Refresh</button>
            <button className="button button-primary" onClick={loadDemo} disabled={busy}><Database size={15} /> Load demo data</button>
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

          <section className="analytics-grid">
            <article className="panel chart-panel"><div className="panel-heading"><div><div className="eyebrow">Spend distribution</div><h2>Charges by provider</h2></div><span className="panel-meta">Selected period</span></div><ProviderChart values={summary?.chargesByProvider ?? {}} /></article>
            <article className="panel chart-panel"><div className="panel-heading"><div><div className="eyebrow">Risk signals</div><h2>Alarms by severity</h2></div><button className="inline-link" onClick={() => setShowAlarms(true)}>View alarms</button></div><AlarmChart values={severityCounts} /><div className="chart-footnote">{alarms.length} alarms detected in the selected billing period.</div></article>
          </section>

          <section className="workbench-grid">
            <TracePanel messages={traceMessages} loading={traceBusy} onSend={sendTrace} />
            <div className="side-stack">
              <section className="panel action-panel"><div className="panel-heading"><div><div className="eyebrow">Cost intelligence</div><h2>Forecasting</h2></div><span className="feature-icon blue"><TrendingUp size={17} /></span></div><p>Project future cloud spend using the historical billing periods available to Blueprint.</p><button className="button button-primary button-wide" onClick={generateForecast} disabled={forecastBusy}>{forecastBusy ? "Generating…" : "Generate forecast"}</button></section>
              <section className="panel action-panel"><div className="panel-heading"><div><div className="eyebrow">Governance</div><h2>Audit engine</h2></div><span className="feature-icon amber"><ShieldCheck size={17} /></span></div><p>Scan billing records for duplicate charges and other detected anomalies.</p><button className="button button-quiet button-wide" onClick={runAudit} disabled={auditBusy}>{auditBusy ? "Scanning…" : "Run audit"}</button>{audit && <div className="audit-inline"><strong>{audit.findings?.length ?? 0} findings</strong><span>{number(audit.totalRecordsScanned)} records scanned</span></div>}</section>
            </div>
          </section>

          {forecast && <section className="panel forecast-panel"><div className="panel-heading"><div><div className="eyebrow">Machine learning estimate</div><h2>Historical and forecasted charges</h2></div><span className="status-pill status-success"><CheckCircle2 size={13} /> Forecast ready</span></div><ForecastChart historical={forecast.historical ?? []} forecasts={forecast.forecasts ?? []} /></section>}

          {audit && <section className="panel audit-panel"><div className="panel-heading"><div><div className="eyebrow">Audit results</div><h2>Detected findings</h2></div><span className={audit.findings?.length ? "status-pill status-warning" : "status-pill status-success"}>{audit.findings?.length ? `${audit.findings.length} findings` : "No findings"}</span></div>{audit.findings?.length ? audit.findings.map((finding, index) => <article className="finding" key={`${finding.type}-${index}`}><div><strong>{finding.type}</strong><p>{finding.description}</p></div><span className={`severity severity-${finding.severity.toLowerCase()}`}>{finding.severity}</span></article>) : <p className="muted">No anomalies detected across {number(audit.totalRecordsScanned)} records.</p>}</section>}

          <section className="records-layout">
            <RecordsTable records={records} providers={providers} loading={recordsBusy} selected={selected} onSelect={setSelected} provider={provider} onProviderChange={value => { setProvider(value); setPage(0); }} page={page} totalPages={totalPages} onPageChange={setPage} onTopSearch={async count => { if (!datasetId) return; setRecordsBusy(true); try { const result = await api.topRecords(datasetId, count); setRecords(asArray(result as BillingRecord[] | { content?: BillingRecord[] })); setTotalPages(1); setPage(0); } catch (error) { notify(String(error)); } finally { setRecordsBusy(false); } }} />
            <aside className="panel record-detail"><div className="eyebrow">Selected record</div>{selected ? <><h3>{selected.serviceName || selected.resourceId || "Billing record"}</h3><p>{selected.description || "No description is available for this billing record."}</p><dl><div><dt>Resource</dt><dd>{selected.resourceId || "—"}</dd></div><div><dt>Provider</dt><dd>{selected.cloudProvider || "—"}</dd></div><div><dt>Charge</dt><dd>{money(selected.totalCharge)}</dd></div><div><dt>Account</dt><dd>{selected.accountName || "—"}</dd></div></dl></> : <p className="muted">Select a billing record to inspect its details.</p>}</aside>
          </section>
        </> : <section className="workflow-page"><div className="page-intro"><div><div className="eyebrow">Automation design</div><h1>Agentic workflow</h1><p>A planned sequence for turning new billing data into an executive briefing.</p></div><span className="status-pill status-neutral">Concept workflow</span></div><div className="workflow-canvas"><div className="workflow-step"><span>01</span><strong>Billing data ingested</strong><small>New cloud billing records arrive.</small></div><div className="workflow-connector" /><div className="workflow-step"><span>02</span><strong>Audit records</strong><small>Identify duplicate charges and anomalies.</small></div><div className="workflow-connector" /><div className="workflow-step"><span>03</span><strong>Forecast spend</strong><small>Estimate future costs from history.</small></div><div className="workflow-connector" /><div className="workflow-step"><span>04</span><strong>Analyze with Trace</strong><small>Apply billing and organization context.</small></div><div className="workflow-connector" /><div className="workflow-step"><span>05</span><strong>Prepare briefing</strong><small>Generate an executive-ready summary.</small></div><div className="workflow-connector" /><div className="workflow-step"><span>06</span><strong>Notify stakeholders</strong><small>Deliver the report and alert on material risk.</small></div></div><div className="workflow-note"><Sparkles size={17} /><span>This is a visualization of the intended workflow, not an indication that every step is currently automated.</span></div></section>}
        <footer className="app-footer"><span>Blueprint · Multi-Cloud FinOps</span><span>© 2026 Jawad Azeem</span></footer>
      </main>

      {showWelcome && <div className="welcome-overlay"><section className="welcome-card"><span className="welcome-mark"><Command size={26} /></span><div className="eyebrow">Multi-cloud cost intelligence</div><h2>Welcome to Blueprint</h2><p>Load a demo billing dataset to explore the dashboard, Trace, forecasting, and audit engine.</p><button className="button button-primary button-wide" onClick={loadDemo} disabled={busy}>{busy ? "Loading demo data…" : "Load demo dataset"}</button></section></div>}

      {showAlarms && <div className="dialog-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setShowAlarms(false); }}><section className="dialog"><div className="dialog-header"><div><div className="eyebrow">Risk signals</div><h2>Billing alarms</h2></div><button className="icon-button" onClick={() => setShowAlarms(false)}>×</button></div><div className="alarm-list">{alarms.length ? alarms.map((alarm, index) => <article className="alarm-row" key={alarm.id ?? index}><span className={`severity severity-${(alarm.alarmSeverity || "unknown").toLowerCase()}`}>{alarm.alarmSeverity || "Unknown"}</span><div><strong>{alarm.title || alarm.serviceName || "Billing alarm"}</strong><p>{alarm.description || alarm.accountName || "Review the associated billing record."}</p></div><strong>{alarm.totalCharge == null ? "" : money(alarm.totalCharge)}</strong></article>) : <p className="muted">No alarms found for this billing period.</p>}</div></section></div>}

      {toast && <div className={`toast toast-${toast.kind}`} role="status">{toast.kind === "success" ? <CheckCircle2 size={17} /> : <AlertTriangle size={17} />}{toast.message}</div>}
    </div>
  );
}
