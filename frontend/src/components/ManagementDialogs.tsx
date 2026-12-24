import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  Bell, Cloud, FileDown, FileText, RefreshCw, Settings2, Trash2, Upload
} from "lucide-react";
import { api } from "../api";
import type {
  AlarmPreferences, CloudConnection, CloudConnectionInput, OrgContextDocument
} from "../api";
import { NotificationsDialog, ReportDialog } from "./RestoredDialogs";
import DialogShell from "./DialogShell";

type Props = {
  datasetId: string;
  period: string;
  onRefresh: () => Promise<void>;
  onAlarmsUpdated: () => Promise<void>;
  notify: (message: string, kind?: "success" | "error") => void;
};

type Modal = "connections" | "organization" | "alarms" | "report" | "notifications" | null;

const emptyPreferences: AlarmPreferences = {
  provider: { monthlyLimit: 0 },
  individual: { low: 0, medium: 0, high: 0 },
  account: { low: 0, high: 0 }
};

const fileSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

export default function ManagementDialogs({ datasetId, period, onRefresh, onAlarmsUpdated, notify }: Props) {
  const [modal, setModal] = useState<Modal>(null);

  return <>
    <div className="management-actions">
      <button className="button button-quiet" type="button" title="Cloud connections" onClick={() => setModal("connections")}><Cloud size={15}/> Connections</button>
      <button className="button button-quiet icon-action" type="button" title="Knowledge" aria-label="Knowledge" onClick={() => setModal("organization")}><FileText size={16}/></button>
      <button className="button button-quiet" type="button" title="Alarm settings" onClick={() => setModal("alarms")}><Settings2 size={15}/> Alarm settings</button>
      <button className="button button-quiet icon-action" type="button" title="Generate PDF" aria-label="Generate PDF" disabled={!datasetId || !period} onClick={() => setModal("report")}><FileDown size={16}/></button>
      <button className="button button-quiet icon-action" type="button" title="Notifications" aria-label="Notifications" onClick={() => setModal("notifications")}><Bell size={16}/></button>
    </div>
    {modal === "connections" && <ConnectionsDialog onClose={() => setModal(null)} notify={notify} onRefresh={onRefresh}/>}
    {modal === "organization" && <OrganizationDialog onClose={() => setModal(null)} notify={notify}/>}
    {modal === "alarms" && <AlarmSettingsDialog onClose={() => setModal(null)} notify={notify} onSaved={onAlarmsUpdated}/>}
    {modal === "report" && <ReportDialog datasetId={datasetId} period={period} onClose={() => setModal(null)} notify={notify}/>}
    {modal === "notifications" && <NotificationsDialog onClose={() => setModal(null)} notify={notify}/>}
  </>;
}

function ConnectionsDialog({ onClose, notify, onRefresh }: {
  onClose: () => void; notify: Props["notify"]; onRefresh: Props["onRefresh"];
}) {
  const [connections, setConnections] = useState<CloudConnection[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [provider, setProvider] = useState<CloudConnectionInput["provider"]>("AWS");
  const [displayName, setDisplayName] = useState("");
  const [bucketName, setBucketName] = useState("");
  const [region, setRegion] = useState("");
  const [credentials, setCredentials] = useState<Record<string, string>>({});

  const load = async () => {
    setLoading(true);
    try { setConnections(await api.cloudConnections()); }
    catch (e) { notify(e instanceof Error ? e.message : "Could not load cloud connections."); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const field = (key: string, label: string, placeholder: string, secret = false) =>
    <label className="management-field">{label}
      <input type={secret ? "password" : "text"} value={credentials[key] ?? ""}
        onChange={e => setCredentials(current => ({ ...current, [key]: e.target.value }))}
        placeholder={placeholder}/>
    </label>;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!displayName.trim() || !bucketName.trim()) {
      notify("Display name and bucket name are required."); return;
    }
    setSaving(true);
    try {
      await api.saveCloudConnection({
        provider, displayName: displayName.trim(), bucketName: bucketName.trim(),
        region: region.trim() || null, credentials
      });
      setDisplayName(""); setBucketName(""); setRegion(""); setCredentials({});
      await load();
      notify("Cloud connection added.", "success");
    } catch (e) { notify(e instanceof Error ? e.message : "Could not save cloud connection."); }
    finally { setSaving(false); }
  };

  const remove = async (connection: CloudConnection) => {
    if (!window.confirm(`Delete cloud connection "${connection.displayName}"? This cannot be undone.`)) return;
    try {
      await api.deleteCloudConnection(connection.id);
      setConnections(current => current.filter(item => item.id !== connection.id));
      notify("Cloud connection deleted.", "success");
    } catch (e) { notify(e instanceof Error ? e.message : "Could not delete cloud connection."); }
  };

  const sync = async () => {
    setSyncing(true);
    try {
      const result = await api.syncCloudConnections();
      const count = result.connectionsQueued ?? 0;
      notify(count ? `Sync queued for ${count} cloud connection${count === 1 ? "" : "s"}.` : "No active cloud connections to sync.", count ? "success" : "error");
      await load();
      if (count) await onRefresh();
    } catch (e) { notify(e instanceof Error ? e.message : "Cloud sync failed."); }
    finally { setSyncing(false); }
  };

  return <DialogShell title="Cloud connections" eyebrow="Billing data sources" onClose={onClose}>
    <div className="management-toolbar"><p className="muted">Connect AWS, Azure, or GCP billing storage so Blueprint can ingest cloud cost data.</p>
      <button className="button button-quiet button-small" type="button" onClick={() => void load()} disabled={loading}><RefreshCw size={14}/> Refresh</button>
    </div>
    <div className="management-list">
      {loading ? <p className="muted">Loading connections…</p> : connections.length === 0 ? <p className="muted">No cloud connections configured yet.</p> :
        connections.map(connection => <article className="management-list-item" key={connection.id}>
          <div><strong>{connection.displayName}</strong><p>{connection.provider} · {connection.bucketName}{connection.region ? ` · ${connection.region}` : ""}</p>
            <small>Status: {connection.status || "Unknown"} · Last polled: {connection.lastPolledAt ? new Date(connection.lastPolledAt).toLocaleString() : "Never"}</small></div>
          <button className="button button-danger button-small" type="button" onClick={() => void remove(connection)}><Trash2 size={13}/> Delete</button>
        </article>)}
    </div>
    <form className="management-form" onSubmit={save}>
      <h3>Add a cloud connection</h3>
      <div className="management-form-grid">
        <label className="management-field">Provider<select value={provider} onChange={e => { setProvider(e.target.value as CloudConnectionInput["provider"]); setCredentials({}); }}>
          <option value="AWS">AWS</option><option value="AZURE">Azure</option><option value="GCP">Google Cloud</option>
        </select></label>
        <label className="management-field">Display name<input value={displayName} onChange={e => setDisplayName(e.target.value)} placeholder="Production billing"/></label>
        <label className="management-field">Billing bucket / container<input value={bucketName} onChange={e => setBucketName(e.target.value)} placeholder="billing-export-bucket"/></label>
        <label className="management-field">Region (optional)<input value={region} onChange={e => setRegion(e.target.value)} placeholder="us-east-1"/></label>
      </div>
      <div className="management-form-grid credentials-grid">
        {provider === "AWS" && <>{field("roleArn", "Role ARN", "arn:aws:iam::…:role/…")}{field("externalId", "External ID", "External ID")}</>}
        {provider === "AZURE" && <>{field("tenantId", "Tenant ID", "Tenant ID")}{field("clientId", "Client ID", "Application client ID")}{field("clientSecret", "Client secret", "Client secret", true)}{field("storageAccount", "Storage account", "Storage account")}{field("containerName", "Container name", "Container name")}</>}
        {provider === "GCP" && <>{field("projectId", "Project ID", "Google Cloud project ID")}{field("credentialsJson", "Credentials JSON", "Path or inline service-account JSON")}</>}
      </div>
      <div className="management-actions-row">
        <button className="button button-primary" type="submit" disabled={saving}>{saving ? "Saving…" : "Save connection"}</button>
        <button className="button button-quiet" type="button" onClick={() => void sync()} disabled={syncing || !connections.length}>{syncing ? "Syncing…" : "Sync now"}</button>
      </div>
    </form>
  </DialogShell>;
}

function OrganizationDialog({ onClose, notify }: { onClose: () => void; notify: Props["notify"] }) {
  const [documents, setDocuments] = useState<OrgContextDocument[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  const load = async () => {
    setLoading(true);
    try { setDocuments(await api.orgContexts()); }
    catch (e) { notify(e instanceof Error ? e.message : "Could not load organization context."); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const upload = async () => {
    if (!files.length) { notify("Choose one or more Markdown files first."); return; }
    setUploading(true);
    let count = 0;
    try {
      for (const file of files) { await api.uploadOrgContext(file); count++; }
      setFiles([]);
      await load();
      notify(`Uploaded ${count} organization context file${count === 1 ? "" : "s"}.`, "success");
    } catch (e) { notify(e instanceof Error ? e.message : `Upload stopped after ${count} file(s).`); }
    finally { setUploading(false); }
  };

  const remove = async (doc: OrgContextDocument) => {
    if (!window.confirm(`Delete "${doc.sourceFilename || "this document"}"?`)) return;
    try {
      await api.deleteOrgContext(doc.id);
      setDocuments(current => current.filter(item => item.id !== doc.id));
      notify("Organization context document deleted.", "success");
    } catch (e) { notify(e instanceof Error ? e.message : "Could not delete document."); }
  };

  return <DialogShell title="Organization context" eyebrow="Trace knowledge base" onClose={onClose}>
    <p className="muted management-intro">Upload Markdown documents describing contracts, policies, budgets, and team ownership. Trace can use these documents when answering questions.</p>
    <label className="management-upload"><Upload size={17}/><span>Choose Markdown files</span>
      <input type="file" accept=".md,.markdown,text/markdown,text/plain" multiple onChange={e => setFiles(Array.from(e.target.files ?? []))}/>
    </label>
    {files.length > 0 && <ul className="management-selected-files">{files.map(file => <li key={`${file.name}-${file.lastModified}`}>{file.name}<span>{fileSize(file.size)}</span></li>)}</ul>}
    <button className="button button-primary" type="button" onClick={() => void upload()} disabled={uploading || !files.length}>{uploading ? "Uploading…" : `Upload ${files.length || ""} file${files.length === 1 ? "" : "s"}`}</button>
    <div className="management-subheading"><h3>Uploaded documents</h3><button className="button button-quiet button-small" type="button" onClick={() => void load()} disabled={loading}><RefreshCw size={13}/> Refresh</button></div>
    <div className="management-list">
      {loading ? <p className="muted">Loading documents…</p> : documents.length === 0 ? <p className="muted">No organization context documents uploaded.</p> :
        documents.map(doc => <article className="management-list-item" key={doc.id}>
          <div><strong>{doc.sourceFilename || "Untitled document"}</strong><small>{doc.uploadedAt ? new Date(doc.uploadedAt).toLocaleString() : "Uploaded"}</small></div>
          <button className="button button-danger button-small" type="button" onClick={() => void remove(doc)}><Trash2 size={13}/> Delete</button>
        </article>)}
    </div>
  </DialogShell>;
}

function AlarmSettingsDialog({ onClose, notify, onSaved }: {
  onClose: () => void; notify: Props["notify"]; onSaved: Props["onAlarmsUpdated"];
}) {
  const [preferences, setPreferences] = useState<AlarmPreferences>(emptyPreferences);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.alarmPreferences().then(loaded => setPreferences({
      provider: { monthlyLimit: loaded?.provider?.monthlyLimit ?? 0 },
      individual: {
        low: loaded?.individual?.low ?? 0,
        medium: loaded?.individual?.medium ?? 0,
        high: loaded?.individual?.high ?? 0
      },
      account: { low: loaded?.account?.low ?? 0, high: loaded?.account?.high ?? 0 }
    })).catch(e => notify(e instanceof Error ? e.message : "Could not load alarm settings."))
      .finally(() => setLoading(false));
  }, []);

  const update = (group: keyof AlarmPreferences, key: string, value: string) => {
    const numeric = Number(value);
    setPreferences(current => ({
      ...current,
      [group]: { ...current[group], [key]: Number.isFinite(numeric) ? numeric : 0 }
    }));
  };

  const save = async (event: FormEvent) => {
    event.preventDefault(); setSaving(true);
    try {
      const saved = await api.saveAlarmPreferences(preferences);
      setPreferences(saved ?? preferences);
      await onSaved();
      notify("Alarm thresholds saved and alarms recomputed.", "success");
    } catch (e) { notify(e instanceof Error ? e.message : "Could not save alarm settings."); }
    finally { setSaving(false); }
  };

  const numberField = (group: keyof AlarmPreferences, key: string, label: string) =>
    <label className="management-field">{label}<input type="number" min="0" step="0.01" value={(preferences[group] as unknown as Record<string, number>)[key]}
      onChange={e => update(group, key, e.target.value)}/></label>;

  return <DialogShell title="Alarm configurations" eyebrow="Threshold management" onClose={onClose}>
    {loading ? <p className="muted">Loading alarm thresholds…</p> : <form className="management-form" onSubmit={save}>
      <p className="muted management-intro">Configure the spending thresholds used by Blueprint's alarm engine. Saving these values recomputes alarms.</p>
      <h3>Provider</h3><div className="management-form-grid">{numberField("provider","monthlyLimit","Monthly provider limit ($)")}</div>
      <h3>Individual resource thresholds</h3><div className="management-form-grid">{numberField("individual","low","Low ($)")}{numberField("individual","medium","Medium ($)")}{numberField("individual","high","High ($)")}</div>
      <h3>Account thresholds</h3><div className="management-form-grid">{numberField("account","low","Low ($)")}{numberField("account","high","High ($)")}</div>
      <div className="management-actions-row"><button className="button button-primary" type="submit" disabled={saving}>{saving ? "Saving and recomputing…" : "Save thresholds"}</button></div>
    </form>}
  </DialogShell>;
}
