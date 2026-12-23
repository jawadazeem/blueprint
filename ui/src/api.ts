import type {
  Alarm, AuditResponse, Dataset, ForecastResponse, PageResult, BillingRecord, Summary
} from "./types";

export const GUEST_USER_ID = "00000000-0000-0000-0000-000000000001";

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("X-User-Id", GUEST_USER_ID);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(path, { ...init, headers });
  if (!response.ok) {
    let message = `${response.status} ${response.statusText}`;
    try {
      const contentType = response.headers.get("Content-Type") ?? "";
      if (contentType.includes("application/json")) {
        const body = await response.json();
        message = body?.message || message;
      } else {
        message = (await response.text()) || message;
      }
    } catch {
      // Keep the HTTP status as the useful fallback.
    }
    throw new Error(message);
  }

  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export const api = {
  datasets: () => request<Dataset[]>("/datasets"),
  latestDataset: () => request<Dataset>("/datasets/latest"),
  periods: (datasetId: string) =>
    request<string[] | { content?: string[] }>(`/datasets/${datasetId}/records/periods`),
  summary: (datasetId: string, period: string) =>
    request<Summary>(`/datasets/${datasetId}/summary/periods/${encodeURIComponent(period)}`),
  alarms: (datasetId: string, period: string) =>
    request<Alarm[] | { content?: Alarm[] }>(
      `/datasets/${datasetId}/alarms/${encodeURIComponent(period)}`
    ),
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
};

export function asArray<T>(value: T[] | { content?: T[] } | null | undefined): T[] {
  if (Array.isArray(value)) return value;
  return value?.content ?? [];
}
