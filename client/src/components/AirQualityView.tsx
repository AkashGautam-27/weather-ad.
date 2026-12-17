import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AirQualityData } from '../types/weather';
import { formatHourLabel, formatRelativeTimestamp, formatShortHour, getAqiStyle } from '../utils/units';

interface AirQualityViewProps {
  airQuality: AirQualityData | null;
  locationName: string;
  loading: boolean;
}

const US_EPA_BANDS = [
  { range: '0 – 50', level: 'Good', guidance: 'Little or no risk from ambient air pollution.' },
  { range: '51 – 100', level: 'Moderate', guidance: 'Unusually sensitive individuals may consider limiting prolonged outdoor exertion.' },
  { range: '101 – 150', level: 'Unhealthy for Sensitive Groups', guidance: 'Sensitive groups (asthma, heart/lung disease, children, older adults) should reduce heavy outdoor activity.' },
  { range: '151 – 200', level: 'Unhealthy', guidance: 'Everyone may begin to experience health effects; reduce prolonged exertion outdoors.' },
  { range: '201 – 300', level: 'Very Unhealthy', guidance: 'Health alert: everyone should avoid strenuous outdoor exercise.' },
  { range: '301+', level: 'Hazardous', guidance: 'Emergency conditions: remain indoors with air filtration if possible.' },
];

export function AirQualityView({ airQuality, locationName, loading }: AirQualityViewProps) {
  if (loading && !airQuality) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-sm text-slate-500">
        Loading air quality monitoring data...
      </div>
    );
  }

  if (!airQuality) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-sm text-slate-500">
        Air quality monitoring data is currently unavailable for {locationName}.
      </div>
    );
  }

  const style = getAqiStyle(airQuality.category);
  const chartData = airQuality.hourlyTrend.map((pt) => ({
    label: formatShortHour(pt.time),
    fullTime: formatHourLabel(pt.time),
    aqi: pt.aqi,
    pm2_5: pt.pm2_5,
  }));

  const pollutants = [
    { name: 'PM2.5', fullName: 'Fine Particulate Matter', value: airQuality.pollutants.pm2_5, unit: 'µg/m³' },
    { name: 'PM10', fullName: 'Coarse Particulate Matter', value: airQuality.pollutants.pm10, unit: 'µg/m³' },
    { name: 'O₃', fullName: 'Ground-Level Ozone', value: airQuality.pollutants.o3, unit: 'µg/m³' },
    { name: 'NO₂', fullName: 'Nitrogen Dioxide', value: airQuality.pollutants.no2, unit: 'µg/m³' },
    { name: 'SO₂', fullName: 'Sulfur Dioxide', value: airQuality.pollutants.so2, unit: 'µg/m³' },
    { name: 'CO', fullName: 'Carbon Monoxide', value: airQuality.pollutants.co, unit: 'µg/m³' },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between">
          <div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {airQuality.standard} · {locationName} · Updated {formatRelativeTimestamp(airQuality.fetchedAt)}
            </span>
            <div className="mt-4 flex items-baseline gap-4">
              <span className="text-6xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {airQuality.aqi}
              </span>
              <span className={`text-lg font-semibold ${style.text}`}>{airQuality.category}</span>
            </div>

            <div className="mt-4 h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full ${style.bar}`}
                style={{ width: `${Math.min(100, Math.max(4, (airQuality.aqi / 300) * 100))}%` }}
              />
            </div>

            <p className="mt-5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {airQuality.healthAdvice}
            </p>
          </div>

          <p className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            All AQI categories strictly follow the documented US Environmental Protection Agency (US EPA) scale.
          </p>
        </section>

        <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Pollutant Concentrations
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-5">
            Real-time atmospheric particulate and gas measurements
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {pollutants.map((p) => (
              <div
                key={p.name}
                className="rounded-lg border border-slate-200 dark:border-slate-800 p-4"
              >
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 block">
                  {p.name}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                  {p.fullName}
                </span>
                <p className="mt-3 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {p.value}{' '}
                  <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                    {p.unit}
                  </span>
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Hourly AQI Trend Chart */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Air Quality & PM2.5 Trend (Past 24h & Upcoming)
        </h2>
        <div className="mt-4 h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <defs>
                <linearGradient id="aqiFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} interval={3} />
              <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  border: '1px solid #1e293b',
                  borderRadius: '8px',
                  fontSize: '12px',
                  color: '#f8fafc',
                }}
                labelFormatter={(_, payload) => payload?.[0]?.payload?.fullTime || ''}
              />
              <Area type="monotone" dataKey="aqi" name="US EPA AQI" stroke="#10b981" strokeWidth={2} fill="url(#aqiFill)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Reference Table */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-3">
          US EPA AQI Classification Reference
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2 pr-4 font-medium">Index Range</th>
                <th className="py-2 pr-4 font-medium">Category</th>
                <th className="py-2 font-medium">Health Interpretation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {US_EPA_BANDS.map((band) => (
                <tr key={band.range}>
                  <td className="py-2.5 pr-4 font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {band.range}
                  </td>
                  <td className="py-2.5 pr-4 font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
                    {band.level}
                  </td>
                  <td className="py-2.5 text-slate-600 dark:text-slate-400">{band.guidance}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
