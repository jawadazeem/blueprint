import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis
} from "recharts";
import type { ForecastPoint } from "../types";

const providerPalette = ["#5b55e7", "#8b5cf6", "#a78bfa", "#6477e8", "#c4b5fd"];
const money = (n: number) => `$${n.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;

export function ProviderChart({ values }: { values: Record<string, number> }) {
  const data = Object.entries(values).map(([provider, amount]) => ({ provider, amount }));
  return (
    <div className="chart-wrap">
      {data.length ? (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="#edf0f5" />
            <XAxis dataKey="provider" axisLine={false} tickLine={false} tick={{ fill: "#778197", fontSize: 11 }} />
            <YAxis axisLine={false} tickLine={false} tick={{ fill: "#8992a3", fontSize: 10 }} tickFormatter={money} width={72} />
            <Tooltip formatter={(value) => money(Number(value))} />
            <Bar dataKey="amount" radius={[6, 6, 0, 0]} maxBarSize={56}>
              {data.map((entry, index) => <Cell key={entry.provider} fill={providerPalette[index % providerPalette.length]} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      ) : <div className="chart-empty">Provider totals will appear when billing data is available.</div>}
    </div>
  );
}

export function AlarmChart({ values }: { values: Record<string, number> }) {
  const colors: Record<string, string> = { LOW: "#eab308", MEDIUM: "#f97316", HIGH: "#ef4444", UNKNOWN: "#a0a8b8" };
  const data = Object.entries(values).map(([severity, count]) => ({ severity, count }));
  return (
    <div className="chart-wrap">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="#edf0f5" />
          <XAxis dataKey="severity" axisLine={false} tickLine={false} tick={{ fill: "#778197", fontSize: 11 }} />
          <YAxis axisLine={false} tickLine={false} tick={{ fill: "#8992a3", fontSize: 10 }} allowDecimals={false} />
          <Tooltip />
          <Bar dataKey="count" radius={[5, 5, 0, 0]} maxBarSize={52}>
            {data.map((entry) => <Cell key={entry.severity} fill={colors[entry.severity]} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ForecastChart({ historical, forecasts }: { historical: ForecastPoint[]; forecasts: ForecastPoint[] }) {
  const data = [
    ...historical.map(point => ({ period: point.period, historical: point.charge, forecast: undefined as number | undefined })),
    ...forecasts.map((point, index) => ({
      period: point.period,
      historical: undefined as number | undefined,
      forecast: point.charge
    }))
  ];
  const lastHistorical = historical.at(-1);
  const lastDataPoint = data.at(historical.length - 1);
  if (lastHistorical && lastDataPoint && forecasts.length) lastDataPoint.forecast = lastHistorical.charge;
  return (
    <div className="forecast-chart">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 12, right: 16, left: 8, bottom: 0 }}>
          <CartesianGrid stroke="#edf0f5" />
          <XAxis dataKey="period" axisLine={false} tickLine={false} tick={{ fill: "#778197", fontSize: 11 }} />
          <YAxis axisLine={false} tickLine={false} tick={{ fill: "#8992a3", fontSize: 10 }} tickFormatter={money} width={76} />
          <Tooltip formatter={(value) => money(Number(value))} />
          <Legend />
          <Line type="monotone" dataKey="historical" name="Historical" stroke="#4267df" strokeWidth={2.5} dot={{ r: 3 }} connectNulls={false} />
          <Line type="monotone" dataKey="forecast" name="Forecast" stroke="#e9a11b" strokeWidth={2.5} strokeDasharray="6 5" dot={{ r: 3 }} connectNulls={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
