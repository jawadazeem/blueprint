import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import type { BillingRecord } from "../types";

const currency = (value?: number) => Number(value ?? 0).toLocaleString(undefined, { style: "currency", currency: "USD" });
export type RecordTab = "all" | "provider" | "top";

export default function RecordsTable({
  records, providers, loading, selected, onSelect, onProviderChange, provider, onPageChange, page, totalPages,
  onTopSearch, tab, onTabChange, topN
}: {
  records: BillingRecord[]; providers: string[]; loading: boolean; selected: BillingRecord | null;
  onSelect: (record: BillingRecord) => void; onProviderChange: (provider: string) => void; provider: string;
  onPageChange: (page: number) => void; page: number; totalPages: number; onTopSearch: (count: number) => void;
  tab: RecordTab; onTabChange: (tab: RecordTab) => void; topN: number;
}) {
  const [search, setSearch] = useState("");
  const [topNInput, setTopNInput] = useState(String(topN));
  useEffect(() => setTopNInput(String(topN)), [topN]);
  const filtered = useMemo(() => records.filter(record =>
    [record.serviceName, record.cloudProvider, record.accountName, record.resourceId]
      .some(value => value?.toLowerCase().includes(search.toLowerCase()))
  ), [records, search]);

  return (
    <section className="panel records-panel">
      <div className="records-toolbar">
        <div>
          <div className="eyebrow">Billing explorer</div>
          <h2>Billing records</h2>
        </div>
        <div className="records-controls">
          <label className="search-field"><Search size={15} /><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search records" /></label>
          <button className="button button-quiet" type="button" onClick={() => window.dispatchEvent(new CustomEvent("blueprint:export-records"))}>Export CSV</button>
        </div>
      </div>
      <div className="tabs" role="tablist" aria-label="Billing record views">
        <button type="button" role="tab" aria-selected={tab === "all"} className={tab === "all" ? "tab active" : "tab"} onClick={() => onTabChange("all")}>All records</button>
        <button type="button" role="tab" aria-selected={tab === "provider"} className={tab === "provider" ? "tab active" : "tab"} onClick={() => onTabChange("provider")}>By provider</button>
        <button type="button" role="tab" aria-selected={tab === "top"} className={tab === "top" ? "tab active" : "tab"} onClick={() => onTabChange("top")}>Highest charges</button>
      </div>
      {tab === "provider" && <div className="table-filter-row"><label>Cloud provider<select value={provider} onChange={event => onProviderChange(event.target.value)}><option value="">Choose provider</option>{providers.map(item => <option key={item}>{item}</option>)}</select></label></div>}
      {tab === "top" && <div className="table-filter-row"><label>Show top <input type="number" min="1" max="100" value={topNInput} onChange={event => setTopNInput(event.target.value)} /> charges</label><button className="button button-small" type="button" onClick={() => onTopSearch(Number(topNInput))}>Apply</button></div>}
      <div className="table-scroll">
        <table>
          <thead><tr><th>Service</th><th>Provider</th><th>Charge</th><th>Account</th><th>Resource</th></tr></thead>
          <tbody>
            {filtered.length ? filtered.map((record, index) => (
                <tr key={record.id ?? `${record.serviceName}-${index}`} className={selected === record ? "selected" : ""} onClick={() => onSelect(record)} tabIndex={0} onKeyDown={event => { if (event.key === "Enter") onSelect(record); }}>
                  <td className="service-cell">{record.serviceName || "—"}</td><td><span className={`provider-tag provider-${(record.cloudProvider || "").toLowerCase()}`}>{record.cloudProvider || "—"}</span></td><td className="amount-cell">{currency(record.totalCharge)}</td><td>{record.accountName || "—"}</td><td className="resource-cell">{record.resourceId || "—"}</td>
                </tr>
              )) : <tr><td colSpan={5} className="table-message">{loading ? "Loading billing records…" : "No billing records match this view."}</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="table-footer"><span>{loading ? "Updating records…" : `${filtered.length} visible records`}</span><div className="pagination"><button type="button" aria-label="Previous page" disabled={page <= 0 || tab === "top"} onClick={() => onPageChange(page - 1)}><ChevronLeft size={15} /></button><span>Page {page + 1} of {Math.max(totalPages, 1)}</span><button type="button" aria-label="Next page" disabled={page >= totalPages - 1 || tab === "top"} onClick={() => onPageChange(page + 1)}><ChevronRight size={15} /></button></div></div>
    </section>
  );
}
