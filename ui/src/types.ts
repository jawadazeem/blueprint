export type Dataset = {
  id: string;
  sourceFilename?: string;
  uploadedAt?: string;
  status?: string;
};

export type BillingRecord = {
  id?: string | number;
  serviceName?: string;
  cloudProvider?: string;
  totalCharge?: number;
  accountName?: string;
  resourceId?: string;
  description?: string;
  billingPeriod?: string;
};

export type Summary = {
  totalRecords?: number;
  totalCharges?: number;
  averageCharge?: number;
  highestChargeRecord?: BillingRecord | null;
  chargesByProvider?: Record<string, number>;
};

export type PageResult<T> = {
  content?: T[];
  totalPages?: number;
  totalElements?: number;
};

export type Alarm = {
  id?: string;
  alarmSeverity?: string;
  title?: string;
  description?: string;
  accountName?: string;
  serviceName?: string;
  totalCharge?: number;
};

export type ForecastPoint = { period: string; charge: number };
export type ForecastResponse = {
  historical?: ForecastPoint[];
  forecasts?: ForecastPoint[];
};

export type AuditFinding = {
  type: string;
  severity: string;
  description: string;
  duplicates?: Array<{
    serviceName?: string;
    cloudProvider?: string;
    totalCharge?: number;
    accountName?: string;
    count?: number;
  }>;
};

export type AuditResponse = {
  findings?: AuditFinding[];
  totalRecordsScanned?: number;
};
