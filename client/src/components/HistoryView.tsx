import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, getApiErrorMessage } from '../lib/api';
import type { HistoricalWeatherResponse, UserPreferences } from '../types/weather';
import { convertTemp, formatDayName, formatTemp, formatWind } from '../utils/units';
import { WeatherIcon } from './WeatherIcon';

interface HistoryViewProps {
  location: { lat: number; lon: number; name: string; country: string };
  preferences: UserPreferences;
}

function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function HistoryView({ location, preferences }: HistoryViewProps) {
  const [preset, setPreset] = useState<'7' | '14' | '30' | 'custom'>('14');
  const [startDate, setStartDate] = useState(daysAgoIso(15));
  const [endDate, setEndDate] = useState(daysAgoIso(1));
  const [history, setHistory] = useState<HistoricalWeatherResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function selectPreset(p: '7' | '14' | '30') {
    setPreset(p);
    setStartDate(daysAgoIso(Number(p) + 1));
    setEndDate(daysAgoIso(1));
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const { data } = await api.get<HistoricalWeatherResponse>('/api/weather/history', {
          params: {
            lat: location.lat,
            lon: location.lon,
            startDate,
            endDate,
          },
        });
        if (!cancelled) setHistory(data);
      } catch (err) {
        if (!cancelled) setError(getApiErrorMessage(err, 'Unable to load weather history.'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [location.lat, location.lon, startDate, endDate]);

  const unitLabel = preferences.temperatureUnit === 'fahrenheit' ? '°F' : '°C';

  const chartData =
    history?.days.map((d) => ({
      date: formatDayName(d.date).split(',')[0],
      max: Number(convertTemp(d.tempMax, preferences.temperatureUnit).toFixed(1)),
      mean: Number(convertTemp(d.tempMean, preferences.temperatureUnit).toFixed(1)),
      min: Number(convertTemp(d.tempMin, preferences.temperatureUnit).toFixed(1)),
      precip: Number(d.precipitationSum.toFixed(1)),
      humidity: d.humidityMean,
    })) ?? [];

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              Historical Weather Records
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Past daily meteorological observations for {location.name}, {location.country}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              {(['7', '14', '30'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => selectPreset(p)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    preset === p
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  Last {p}d
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 text-xs">
              <input
                type="date"
                value={startDate}
                max={endDate}
                onChange={(e) => {
                  setPreset('custom');
                  setStartDate(e.target.value);
                }}
                aria-label="Start date"
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono tabular-nums"
              />
              <span className="text-slate-400">to</span>
              <input
                type="date"
                value={endDate}
                max={daysAgoIso(1)}
                onChange={(e) => {
                  setPreset('custom');
                  setEndDate(e.target.value);
                }}
                aria-label="End date"
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono tabular-nums"
              />
            </div>
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {loading && !history ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-sm text-slate-500">
          Loading historical meteorological records...
        </div>
      ) : history && history.days.length > 0 ? (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-3">
                Historical Temperature ({unitLabel})
              </h2>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 8, right: 10, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} unit={unitLabel} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        border: '1px solid #1e293b',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#f8fafc',
                      }}
                    />
                    <Line type="monotone" dataKey="max" name={`Max (${unitLabel})`} stroke="#f97316" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="mean" name={`Mean (${unitLabel})`} stroke="#3b82f6" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="min" name={`Min (${unitLabel})`} stroke="#06b6d4" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-3">
                Historical Precipitation (mm)
              </h2>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 10, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} unit="mm" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        border: '1px solid #1e293b',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#f8fafc',
                      }}
                    />
                    <Bar dataKey="precip" name="Precipitation (mm)" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4 font-medium">Date</th>
                    <th className="py-3 px-4 font-medium">Condition</th>
                    <th className="py-3 px-4 font-medium text-right">High</th>
                    <th className="py-3 px-4 font-medium text-right">Mean</th>
                    <th className="py-3 px-4 font-medium text-right">Low</th>
                    <th className="py-3 px-4 font-medium text-right">Precip</th>
                    <th className="py-3 px-4 font-medium text-right">Humidity</th>
                    <th className="py-3 px-4 font-medium text-right">Max Wind</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono tabular-nums">
                  {[...history.days].reverse().map((day) => (
                    <tr key={day.date} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-4 text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {day.date}
                      </td>
                      <td className="py-2.5 px-4 font-sans text-slate-700 dark:text-slate-300">
                        <span className="inline-flex items-center gap-2">
                          <WeatherIcon code={day.weatherCode} className="w-4 h-4" />
                          {day.condition}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-900 dark:text-slate-100">
                        {formatTemp(day.tempMax, preferences.temperatureUnit, 1)}
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-700 dark:text-slate-300">
                        {formatTemp(day.tempMean, preferences.temperatureUnit, 1)}
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-500 dark:text-slate-400">
                        {formatTemp(day.tempMin, preferences.temperatureUnit, 1)}
                      </td>
                      <td className="py-2.5 px-4 text-right text-sky-600 dark:text-sky-400">
                        {day.precipitationSum.toFixed(1)} mm
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-700 dark:text-slate-300">
                        {day.humidityMean}%
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-700 dark:text-slate-300">
                        {formatWind(day.windSpeedMax, preferences.windSpeedUnit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-sm text-slate-500">
          No historical records returned for the selected date range.
        </div>
      )}
    </div>
  );
}
