import { useEffect, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, getApiErrorMessage } from '../lib/api';
import type { ComparisonCityData, LocationResult, UserPreferences } from '../types/weather';
import { convertTemp, formatDayName, formatTemp, formatWind } from '../utils/units';
import { WeatherIcon } from './WeatherIcon';

interface CompareViewProps {
  activeLocation: { lat: number; lon: number; name: string; country: string };
  preferences: UserPreferences;
}

const LINE_COLORS = ['#3b82f6', '#06b6d4', '#f97316', '#10b981'];

export function CompareView({ activeLocation, preferences }: CompareViewProps) {
  const [selectedCities, setSelectedCities] = useState<
    Array<{ lat: number; lon: number; name: string; country: string }>
  >([
    activeLocation,
    { lat: 51.5074, lon: -0.1278, name: 'London', country: 'United Kingdom' },
  ]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<LocationResult[]>([]);
  const [comparisons, setComparisons] = useState<ComparisonCityData[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get<{ results?: LocationResult[] }>('/api/locations/search', {
          params: { q: trimmed },
        });
        setSearchResults(data.results || []);
      } catch {
        setSearchResults([]);
      }
    }, 260);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    if (selectedCities.length === 0) {
      setComparisons([]);
      return;
    }
    let cancelled = false;
    async function loadComparisons() {
      setLoading(true);
      setError(null);
      try {
        const encoded = selectedCities
          .map(
            (c) =>
              `${c.lat},${c.lon},${encodeURIComponent(c.name)},${encodeURIComponent(c.country)}`,
          )
          .join('|');
        const { data } = await api.get<{ comparisons?: ComparisonCityData[] }>(
          '/api/locations/compare',
          { params: { locations: encoded } },
        );
        if (!cancelled) setComparisons(data.comparisons || []);
      } catch (err) {
        if (!cancelled) setError(getApiErrorMessage(err, 'Unable to compare cities.'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadComparisons();
    return () => {
      cancelled = true;
    };
  }, [selectedCities]);

  function addCity(loc: LocationResult) {
    if (selectedCities.length >= 4) return;
    const exists = selectedCities.some(
      (c) => Math.abs(c.lat - loc.latitude) < 0.05 && Math.abs(c.lon - loc.longitude) < 0.05,
    );
    if (!exists) {
      setSelectedCities((prev) => [
        ...prev,
        { lat: loc.latitude, lon: loc.longitude, name: loc.city, country: loc.country },
      ]);
    }
    setSearchQuery('');
    setSearchResults([]);
  }

  function removeCity(idx: number) {
    setSelectedCities((prev) => prev.filter((_, i) => i !== idx));
  }

  const trendChartData =
    comparisons[0]?.daily.slice(0, 7).map((day, dIdx) => {
      const row: Record<string, string | number> = {
        day: formatDayName(day.date).split(',')[0],
      };
      comparisons.forEach((cityData, cIdx) => {
        const d = cityData.daily[dIdx];
        if (d) {
          row[`city_${cIdx}`] = Number(
            convertTemp(d.tempMax, preferences.temperatureUnit).toFixed(1),
          );
        }
      });
      return row;
    }) ?? [];

  const unitLabel = preferences.temperatureUnit === 'fahrenheit' ? '°F' : '°C';

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              City Weather Comparison
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Compare up to 4 cities side by side across temperature, wind, humidity, rain probability, and AQI
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {selectedCities.length} / 4 cities selected
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 mb-4">
          {selectedCities.map((c, idx) => (
            <div
              key={`${c.lat}-${c.lon}`}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium text-slate-900 dark:text-slate-100"
            >
              <span
                className="w-2.5 h-2.5 rounded-xs shrink-0"
                style={{ backgroundColor: LINE_COLORS[idx % LINE_COLORS.length] }}
              />
              <span>{c.name}</span>
              {selectedCities.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeCity(idx)}
                  className="text-slate-400 hover:text-red-500 transition-colors"
                  aria-label={`Remove ${c.name}`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>

        {selectedCities.length < 4 && (
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Add another city to compare..."
              className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {searchResults.length > 0 && (
              <div className="mt-2 divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                {searchResults.slice(0, 5).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => addCity(item)}
                    className="w-full px-4 py-2.5 flex items-center justify-between text-left bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-xs"
                  >
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {item.city}
                      {item.region ? `, ${item.region}` : ''} · {item.country}
                    </span>
                    <Plus className="w-4 h-4 text-blue-500" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {loading && comparisons.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-sm text-slate-500">
          Loading city comparison metrics...
        </div>
      ) : (
        <>
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                    <th className="py-3.5 px-5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Metric
                    </th>
                    {comparisons.map((city) => (
                      <th key={city.location.id} className="py-3.5 px-5 font-semibold text-slate-900 dark:text-slate-100">
                        <div className="flex items-center gap-2">
                          <WeatherIcon code={city.current.weatherCode} isDay={city.current.isDay} className="w-5 h-5" />
                          <span>{city.location.city}</span>
                        </div>
                        <span className="text-xs font-normal text-slate-500 dark:text-slate-400 block">
                          {city.location.country}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono tabular-nums">
                  <tr>
                    <td className="py-3 px-5 font-sans text-xs text-slate-500 dark:text-slate-400">Condition</td>
                    {comparisons.map((c) => (
                      <td key={c.location.id} className="py-3 px-5 font-sans text-xs font-medium text-slate-800 dark:text-slate-200">
                        {c.current.condition}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 px-5 font-sans text-xs text-slate-500 dark:text-slate-400">Current Temp</td>
                    {comparisons.map((c) => (
                      <td key={c.location.id} className="py-3 px-5 font-bold text-slate-900 dark:text-slate-100">
                        {formatTemp(c.current.temperature, preferences.temperatureUnit, 1)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 px-5 font-sans text-xs text-slate-500 dark:text-slate-400">Feels Like</td>
                    {comparisons.map((c) => (
                      <td key={c.location.id} className="py-3 px-5 text-slate-700 dark:text-slate-300">
                        {formatTemp(c.current.feelsLike, preferences.temperatureUnit, 1)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 px-5 font-sans text-xs text-slate-500 dark:text-slate-400">Humidity</td>
                    {comparisons.map((c) => (
                      <td key={c.location.id} className="py-3 px-5 text-slate-700 dark:text-slate-300">
                        {Math.round(c.current.humidity)}%
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 px-5 font-sans text-xs text-slate-500 dark:text-slate-400">Wind Speed</td>
                    {comparisons.map((c) => (
                      <td key={c.location.id} className="py-3 px-5 text-slate-700 dark:text-slate-300">
                        {formatWind(c.current.windSpeed, preferences.windSpeedUnit)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 px-5 font-sans text-xs text-slate-500 dark:text-slate-400">Today Rain Prob</td>
                    {comparisons.map((c) => (
                      <td key={c.location.id} className="py-3 px-5 text-sky-600 dark:text-sky-400 font-semibold">
                        {Math.round(c.daily[0]?.rainProbability ?? 0)}%
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 px-5 font-sans text-xs text-slate-500 dark:text-slate-400">US EPA AQI</td>
                    {comparisons.map((c) => (
                      <td key={c.location.id} className="py-3 px-5 text-slate-900 dark:text-slate-100">
                        {c.airQuality ? `${c.airQuality.aqi} (${c.airQuality.category})` : 'N/A'}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {trendChartData.length > 0 && (
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mb-4">
                7-Day Daily High Temperature Comparison ({unitLabel})
              </h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendChartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" vertical={false} />
                    <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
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
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    {comparisons.map((cityData, idx) => (
                      <Line
                        key={cityData.location.id}
                        type="monotone"
                        dataKey={`city_${idx}`}
                        name={cityData.location.city}
                        stroke={LINE_COLORS[idx % LINE_COLORS.length]}
                        strokeWidth={2.25}
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
