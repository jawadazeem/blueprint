import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { RefreshCw } from "lucide-react";
import { api, ApiError } from "../api";
import type { CorporateInfo, CorporateInfoInput, NotificationEntry } from "../api";
import DialogShell from "./DialogShell";

type DialogProps = {
  onClose: () => void;
  notify: (message: string, kind?: "success" | "error") => void;
};

const emptyCorporateInfo: CorporateInfoInput = {
  companyName: "",
  addressLine1: "",
  addressLine2: "",
  city: "",
  state: "",
  zipCode: "",
  country: "",
  phone: "",
  email: ""
};

function corporateInfoInput(info: CorporateInfo): CorporateInfoInput {
  return {
    companyName: info.companyName,
    addressLine1: info.addressLine1 ?? "",
    addressLine2: info.addressLine2 ?? "",
    city: info.city ?? "",
    state: info.state ?? "",
    zipCode: info.zipCode ?? "",
    country: info.country ?? "",
    phone: info.phone ?? "",
    email: info.email ?? "",
    logoUrl: info.logoUrl ?? ""
  };
}

export function ReportDialog({ datasetId, period, onClose, notify }: DialogProps & {
  datasetId: string;
  period: string;
}) {
  const [companyInfo, setCompanyInfo] = useState<CorporateInfoInput>(emptyCorporateInfo);
  const [savedCompanyInfo, setSavedCompanyInfo] = useState<CorporateInfoInput | null>(null);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api.corporateInfo().then(info => {
      if (cancelled) return;
      const input = corporateInfoInput(info);
      setCompanyInfo(input);
      setSavedCompanyInfo(input);
    }).catch(error => {
      if (cancelled) return;
      if (error instanceof ApiError && error.status === 404) {
        setEditing(true);
        return;
      }
      notify(error instanceof Error ? error.message : "Could not load company information.");
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => { cancelled = true; };
  }, [notify]);

  const generate = async () => {
    setGenerating(true);
    try {
      const report = await api.generatePdf(datasetId, period);
      const blob = await api.downloadPdf(datasetId, report.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `billing-report-${period}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify("PDF report generated and downloaded.", "success");
      onClose();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not generate the PDF report.");
    } finally {
      setGenerating(false);
    }
  };

  const saveAndGenerate = async (event: FormEvent) => {
    event.preventDefault();
    const body = { ...companyInfo, companyName: companyInfo.companyName.trim() };
    if (!body.companyName) {
      notify("Company name is required.");
      return;
    }
    setSaving(true);
    try {
      const saved = await api.saveCorporateInfo(body);
      const input = corporateInfoInput(saved);
      setCompanyInfo(input);
      setSavedCompanyInfo(input);
      setEditing(false);
      await generate();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not save company information.");
    } finally {
      setSaving(false);
    }
  };

  const field = (key: keyof CorporateInfoInput, label: string, type = "text") =>
    <label className="management-field">{label}
      <input type={type} required={key === "companyName"} value={companyInfo[key] ?? ""}
        onChange={event => setCompanyInfo(current => ({ ...current, [key]: event.target.value }))}/>
    </label>;

  return <DialogShell title="PDF billing report" eyebrow="Report generation" onClose={onClose}>
    {loading ? <p className="muted">Loading company information…</p> : editing ? (
      <form className="management-form" onSubmit={saveAndGenerate}>
        <p className="muted management-intro">Add the company details to include in the report header.</p>
        <div className="management-form-grid">
          {field("companyName", "Company name")}
          {field("addressLine1", "Address line 1")}
          {field("addressLine2", "Address line 2")}
          {field("city", "City")}
          {field("state", "State")}
          {field("zipCode", "ZIP code")}
          {field("country", "Country")}
          {field("phone", "Phone")}
          {field("email", "Email", "email")}
        </div>
        <div className="management-actions-row">
          <button className="button button-primary" type="submit" disabled={saving || generating}>
            {saving || generating ? "Saving and generating…" : "Save & generate PDF"}
          </button>
          {savedCompanyInfo && <button className="button button-quiet" type="button" onClick={() => {
            setCompanyInfo(savedCompanyInfo);
            setEditing(false);
          }}>Cancel</button>}
        </div>
      </form>
    ) : (
      <div className="management-form">
        <p className="muted management-intro">
          Generate a report for <strong>{period}</strong> using <strong>{companyInfo.companyName}</strong>.
        </p>
        <div className="management-actions-row">
          <button className="button button-primary" type="button" onClick={() => void generate()} disabled={generating}>
            {generating ? "Generating…" : "Generate & download PDF"}
          </button>
          <button className="button button-quiet" type="button" onClick={() => setEditing(true)} disabled={generating}>
            Edit company details
          </button>
        </div>
      </div>
    )}
  </DialogShell>;
}

export function NotificationsDialog({ onClose, notify }: DialogProps) {
  const [notifications, setNotifications] = useState<NotificationEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      setNotifications(await api.notifications());
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not load notification history.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const deliveries = notifications.flatMap(item => item.deliveries ?? []);
  const succeeded = deliveries.filter(delivery => delivery.status === "succeeded").length;
  const failed = deliveries.filter(delivery => delivery.status === "failed").length;

  return <DialogShell title="Notification log" eyebrow="Delivery history" onClose={onClose}>
    <div className="management-toolbar">
      <p className="muted">Recent alarm notifications and delivery status.</p>
      <button className="button button-quiet button-small" type="button" onClick={() => void load()} disabled={loading}>
        <RefreshCw size={14}/> Refresh
      </button>
    </div>
    <div className="notification-summary">
      <span><strong>{succeeded}</strong> sent</span>
      <span><strong>{failed}</strong> failed</span>
      <span><strong>{notifications.length}</strong> alarms</span>
    </div>
    <div className="table-scroll notification-table-wrap">
      <table>
        <thead><tr><th>Alarm</th><th>Severity</th><th>Recipients</th><th>Status</th><th>Sent</th></tr></thead>
        <tbody>
          {loading ? <tr><td colSpan={5} className="table-message">Loading notifications…</td></tr> :
            notifications.length === 0 ? <tr><td colSpan={5} className="table-message">No notifications have been sent yet.</td></tr> :
              notifications.map((item, index) => {
                const itemDeliveries = item.deliveries ?? [];
                const itemFailed = itemDeliveries.some(delivery => delivery.status === "failed");
                return <tr key={`${item.alarmId ?? item.title ?? "notification"}-${index}`}>
                  <td>{item.title || "Alarm"}<small className="notification-subtext">{item.alarmId}</small></td>
                  <td>{item.severity || "—"}</td>
                  <td>{itemDeliveries.length ? itemDeliveries.map((delivery, deliveryIndex) =>
                    <span className="notification-recipient" key={`${delivery.channel}-${delivery.recipient}-${deliveryIndex}`}>
                      {delivery.channel}: {delivery.recipient}
                    </span>) : "None"}
                  </td>
                  <td className={itemFailed ? "notification-failed" : "notification-succeeded"}>{itemFailed ? "Failed" : "Sent"}</td>
                  <td>{item.createdAt ? new Date(item.createdAt).toLocaleString() : "—"}</td>
                </tr>;
              })}
        </tbody>
      </table>
    </div>
  </DialogShell>;
}
