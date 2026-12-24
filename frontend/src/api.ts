import type {
  Alarm, AuditResponse, Dataset, ForecastResponse, PageResult, BillingRecord, Summary
} from "./types";

export const GUEST_USER_ID = "00000000-0000-0000-0000-000000000001";

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("X-User-Id", GUEST_USER_ID);
  if (
    init.body &&
    !(typeof FormData !== "undefined" && init.body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(path, { ...init, headers });
  if (!response.ok) {
    let message = `${response.status} ${response.statusText}`;
    try {
      const contentType = response.headers.get("Content-Type") ?? "";
      if (contentType.includes("application/json")) {
        const body = await response.json() as { message?: string };
        message = body.message || message;
      } else {
        message = (await response.text()) || message;
      }
    } catch {
      // Keep the HTTP status as the useful fallback.
    }
    throw new ApiError(message, response.status);
  }

  if (response.status === 204) return undefined as T;
  const responseText = await response.text();
  if (!responseText.trim()) return undefined as T;
  return JSON.parse(responseText) as T;
}

async function requestBlob(path: string): Promise<Blob> {
  const response = await fetch(path, { headers: { "X-User-Id": GUEST_USER_ID } });
  if (!response.ok) {
    let message = `${response.status} ${response.statusText}`;
    try {
      message = (await response.text()) || message;
    } catch {
      // Keep the HTTP status as the useful fallback.
    }
    throw new ApiError(message, response.status);
  }
  return response.blob();
}

export type AlarmPreferences = {
  provider: { monthlyLimit: number };
  individual: { low: number; medium: number; high: number };
  account: { low: number; high: number };
};

export type OrgContextDocument = {
  id: string;
  sourceFilename?: string;
  uploadedAt?: string;
};

export type CloudConnection = {
  id: string;
  provider: "AWS" | "AZURE" | "GCP";
  displayName: string;
  bucketName: string;
  region?: string | null;
  status?: string;
  lastPolledAt?: string | null;
};

export type CloudConnectionInput = {
  provider: "AWS" | "AZURE" | "GCP";
  displayName: string;
  bucketName: string;
  region: string | null;
  credentials: Record<string, string>;
};

export type CorporateInfo = {
  id: string;
  userId: string;
  companyName: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  country?: string;
  phone?: string;
  email?: string;
  logoUrl?: string;
};

export type CorporateInfoInput = Omit<CorporateInfo, "id" | "userId">;

export type NotificationDelivery = {
  channel: string;
  recipient: string;
  status: string;
};

export type NotificationEntry = {
  title?: string;
  alarmId?: string;
  severity?: string;
  createdAt?: string;
  deliveries?: NotificationDelivery[];
};

export const api = {
  datasets: () => request<Dataset[]>("/datasets"),
  archivedDatasets: () => request<Dataset[]>("/datasets/archived"),
  latestDataset: () => request<Dataset>("/datasets/latest"),
  archiveDataset: (datasetId: string) =>
    request<void>(`/datasets/${encodeURIComponent(datasetId)}/archive`, { method: "PATCH" }),
  restoreDataset: (datasetId: string) =>
    request<void>(`/datasets/${encodeURIComponent(datasetId)}/restore`, { method: "PATCH" }),
  deleteDataset: (datasetId: string) =>
    request<void>(`/datasets/${encodeURIComponent(datasetId)}`, { method: "DELETE" }),
  periods: (datasetId: string) =>
    request<string[] | { content?: string[] }>(`/datasets/${datasetId}/records/periods`),
  summary: (datasetId: string, period: string) =>
    request<Summary>(`/datasets/${datasetId}/summary/periods/${encodeURIComponent(period)}`),
  alarms: (datasetId: string, period: string) =>
    request<Alarm[] | { content?: Alarm[] }>(
      `/datasets/${datasetId}/alarms/${encodeURIComponent(period)}`
    ),
  alarmExportUrl: (datasetId: string, period: string) =>
    `/datasets/${encodeURIComponent(datasetId)}/alarms/${encodeURIComponent(period)}/export`,
  recordExportUrl: (datasetId: string, period: string) =>
    `/datasets/${encodeURIComponent(datasetId)}/records/export?billingPeriod=${encodeURIComponent(period)}`,
  records: (datasetId: string, period: string, page: number, size = 12) =>
    request<PageResult<BillingRecord>>(
      `/datasets/${datasetId}/records/periods/${encodeURIComponent(period)}?page=${page}&size=${size}`
    ),
  providerRecords: (datasetId: string, provider: string, period: string, page: number, size = 12) => {
    const params = new URLSearchParams({ page: String(page), size: String(size), billingPeriod: period });
    return request<PageResult<BillingRecord>>(
      `/datasets/${datasetId}/records/providers/${encodeURIComponent(provider)}?${params}`
    );
  },
  topRecords: (datasetId: string, count: number) =>
    request<BillingRecord[] | { content?: BillingRecord[] }>(`/datasets/${datasetId}/top/${count}`),
  trace: (datasetId: string, prompt: string, currentPeriod: string) =>
    request<{ answer?: string; reply?: string; sql?: string; reasoning?: string }>(
      `/datasets/${datasetId}/trace`,
      { method: "POST", body: JSON.stringify({ prompt, currentPeriod }) }
    ),
  forecast: () =>
    request<ForecastResponse>("/api/predictions/auto", { method: "POST" }),
  audit: (datasetId: string, period: string) =>
    request<AuditResponse>(
      `/api/audit/${datasetId}?billingPeriod=${encodeURIComponent(period)}`,
      { method: "POST" }
    ),
  loadDemo: () => request<unknown>("/demo-dataset", { method: "POST" }),
  corporateInfo: () =>
    request<CorporateInfo>(`/users/${GUEST_USER_ID}/corporate-info`),
  saveCorporateInfo: (body: CorporateInfoInput) =>
    request<CorporateInfo>(`/users/${GUEST_USER_ID}/corporate-info`, {
      method: "PUT",
      body: JSON.stringify(body)
    }),
  generatePdf: (datasetId: string, period: string) =>
    request<{ id: string }>(
      `/datasets/${encodeURIComponent(datasetId)}/reports/pdf?period=${encodeURIComponent(period)}`,
      { method: "POST" }
    ),
  downloadPdf: (datasetId: string, reportId: string) =>
    requestBlob(`/datasets/${encodeURIComponent(datasetId)}/reports/pdf/${encodeURIComponent(reportId)}`),
  notifications: () => request<NotificationEntry[]>("/api/notifications?limit=50"),

  // Cloud billing connections (AWS, Azure, and GCP).
  cloudConnections: () => request<CloudConnection[]>("/cloud-connections"),
  saveCloudConnection: (body: CloudConnectionInput) =>
    request<CloudConnection>("/cloud-connections", { method: "POST", body: JSON.stringify(body) }),
  deleteCloudConnection: (id: string) =>
    request<void>(`/cloud-connections/${encodeURIComponent(id)}`, { method: "DELETE" }),
  syncCloudConnections: () =>
    request<{ connectionsQueued?: number }>("/cloud-connections/sync", { method: "POST" }),

  // Organization context documents used by Trace's retrieval context.
  orgContexts: () => request<OrgContextDocument[]>("/org-contexts"),
  uploadOrgContext: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<OrgContextDocument>("/org-contexts", { method: "POST", body: form });
  },
  deleteOrgContext: (id: string) =>
    request<void>(`/org-contexts/${encodeURIComponent(id)}`, { method: "DELETE" }),

  // User-configurable alarm thresholds; saving also recomputes alarms.
  alarmPreferences: () => request<AlarmPreferences>("/preferences/alarm-threshold/me"),
  saveAlarmPreferences: (body: AlarmPreferences) =>
    request<AlarmPreferences>("/preferences/alarm-threshold/me/recompute", {
      method: "PUT", body: JSON.stringify(body)
    }),
};

export function asArray<T>(value: T[] | { content?: T[] } | null | undefined): T[] {
  if (Array.isArray(value)) return value;
  return value?.content ?? [];
}
