import { useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  Compass,
  Droplets,
  Eye,
  Gauge,
  RefreshCw,
  Sunrise,
  Sunset,
  Thermometer,
  Umbrella,
  Wind,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  AiDailySummary,
  AiRecommendationsResponse,
  AirQualityData,
  AlertsResponse,
  UserPreferences,
  WeatherBundle,
} from '../types/weather';
import {
  convertTemp,
  degreesToCompass,
  formatDayName,
  formatDistance,
  formatHourLabel,
  formatRelativeTimestamp,
  formatShortHour,
  formatTemp,
  formatWind,
  getAqiStyle,
  getUvCategory,
} from '../utils/units';
import { WeatherIcon } from './WeatherIcon';

interface DashboardViewProps {
  weather: WeatherBundle;
  airQuality: AirQualityData | null;
  alerts: AlertsResponse | null;
  preferences: UserPreferences;
  isSaved: boolean;
  onToggleSave: () => void;
  onRefresh: () => void;
  refreshing: boolean;
  onNavigate: (tab: 'forecast' | 'map' | 'aqi' | 'alerts' | 'ai') => void;
  aiSummary: AiDailySummary | null;
  aiSummaryLoading: boolean;
  aiSummaryError: string | null;
  onGenerateAiSummary: () => void;
  aiRecommendations: AiRecommendationsResponse | null;
  aiRecsLoading: boolean;
  aiRecsError: string | null;
  onGenerateAiRecommendations: () => void;
}

export function DashboardView({
  weather,
  airQuality,
  alerts,
  preferences,
  isSaved,
  onToggleSave,
  onRefresh,
  refreshing,
  onNavigate,
  aiSummary,
  aiSummaryLoading,
  aiSummaryError,
  onGenerateAiSummary,
  aiRecommendations,
  aiRecsLoading,
  aiRecsError,
  onGenerateAiRecommendations,
}: DashboardViewProps) {
  const [selectedHourIdx, setSelectedHourIdx] = useState(0);
  const { current, hourly, daily, location, meta } = weather;
  const activeHour = hourly[selectedHourIdx] ?? hourly[0];
  const uv = getUvCategory(current.uvIndex);
  const aqiStyle = airQuality ? getAqiStyle(airQuality.category) : null;

  const hourlyChartData = hourly.slice(0, 24).map((h) => ({
    label: formatShortHour(h.time),
    fullTime: formatHourLabel(h.time),
    temp: Number(convertTemp(h.temperature, preferences.temperatureUnit).toFixed(1)),
    feelsLike: Number(convertTemp(h.feelsLike, preferences.temperatureUnit).toFixed(1)),
    rainProb: Math.round(h.rainProbability),
  }));

  const dailyAllMin = Math.min(...daily.map((d) => d.tempMin));
  const dailyAllMax = Math.max(...daily.map((d) => d.tempMax));
  const tempSpan = Math.max(1, dailyAllMax - dailyAllMin);

  return (
    <div className="space-y-6">
      {/* Active Severe Alerts Notice (only if real alerts exist) */}
      {alerts && alerts.alerts.length > 0 && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {alerts.alerts[0].title}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {alerts.alerts[0].sourceLabel} · {alerts.alerts.length} active{' '}
                {alerts.alerts.length === 1 ? 'notice' : 'notices'} for {location.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('alerts')}
            className="px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
          >
            View All Alerts
          </button>
        </div>
      )}

      {/* Primary Hero + AI Summary Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Main Current Weather Overview Card */}
        <section className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 text-balance">
                  {location.name}
                  {location.region ? `, ${location.region}` : ''}
                </h1>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {location.country} · Updated {formatRelativeTimestamp(meta.fetchedAt)} (
                  {meta.cached ? 'Cached' : 'Live'}) · {location.timezone}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onToggleSave}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isSaved
                      ? 'border-blue-500/40 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {isSaved ? (
                    <BookmarkCheck className="w-4 h-4" />
                  ) : (
                    <Bookmark className="w-4 h-4" />
                  )}
                  {isSaved ? 'Saved' : 'Save City'}
                </button>
                <button
                  type="button"
                  onClick={onRefresh}
                  disabled={refreshing}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                  aria-label="Refresh weather data"
                >
                  <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-between gap-6">
              <div className="flex items-center gap-5">
                <WeatherIcon
                  code={current.weatherCode}
                  isDay={current.isDay}
                  className="w-16 h-16 sm:w-20 sm:h-20"
                />
                <div>
                  <div className="text-5xl sm:text-6xl font-bold tracking-tight text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                    {formatTemp(current.temperature, preferences.temperatureUnit)}
                  </div>
                  <p className="mt-1 text-base font-medium text-slate-700 dark:text-slate-300">
                    {current.condition}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm border-t sm:border-t-0 sm:border-l border-slate-200 dark:border-slate-800 pt-4 sm:pt-0 sm:pl-6 w-full sm:w-auto">
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block text-xs">Feels Like</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {formatTemp(current.feelsLike, preferences.temperatureUnit)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block text-xs">High / Low</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {formatTemp(current.tempMax, preferences.temperatureUnit)} /{' '}
                    {formatTemp(current.tempMin, preferences.temperatureUnit)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block text-xs">Sunrise</span>
                  <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                    <Sunrise className="w-3.5 h-3.5 text-amber-500" />
                    {formatHourLabel(current.sunrise)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block text-xs">Sunset</span>
                  <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                    <Sunset className="w-3.5 h-3.5 text-orange-500" />
                    {formatHourLabel(current.sunset)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Bottom Summary Strip */}
          <div className="mt-8 pt-5 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <span className="text-xs text-slate-500 dark:text-slate-400">Humidity</span>
              <p className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                {Math.round(current.humidity)}%
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500 dark:text-slate-400">Wind</span>
              <p className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                {formatWind(current.windSpeed, preferences.windSpeedUnit)}{' '}
                {degreesToCompass(current.windDirection)}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500 dark:text-slate-400">UV Index</span>
              <p className={`text-base font-semibold font-mono tabular-nums mt-0.5 ${uv.colorClass}`}>
                {current.uvIndex.toFixed(1)} · {uv.label}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500 dark:text-slate-400">Pressure</span>
              <p className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                {Math.round(current.pressure)} hPa
              </p>
            </div>
          </div>
        </section>

        {/* AI Weather Insights & Risk Analysis Panel */}
        <section className="xl:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Smart Weather Insights
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  AI summary grounded in live forecast observations
                </p>
              </div>
              <button
                type="button"
                onClick={onGenerateAiSummary}
                disabled={aiSummaryLoading}
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
              >
                {aiSummaryLoading ? 'Analyzing...' : aiSummary ? 'Regenerate' : 'Generate Summary'}
              </button>
            </div>

            {aiSummaryError && (
              <div className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300">
                {aiSummaryError}
              </div>
            )}

            {aiSummary ? (
              <div className="mt-4 space-y-4">
                <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                  {aiSummary.summary}
                </p>

                {aiSummary.highlights.length > 0 && (
                  <ul className="space-y-1.5 border-t border-slate-200 dark:border-slate-800 pt-3">
                    {aiSummary.highlights.slice(0, 3).map((item, idx) => (
                      <li
                        key={idx}
                        className="text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2"
                      >
                        <span className="text-blue-500 font-semibold">·</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {aiSummary.risks.length > 0 && (
                  <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
                      Weather Risk Assessment
                    </span>
                    {aiSummary.risks.slice(0, 2).map((risk, idx) => (
                      <div key={idx} className="text-xs text-slate-700 dark:text-slate-300">
                        <span
                          className={`font-semibold ${
                            risk.level === 'High'
                              ? 'text-red-600 dark:text-red-400'
                              : risk.level === 'Moderate'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          [{risk.level}] {risk.title}:
                        </span>{' '}
                        {risk.detail}
                      </div>
                    ))}
                  </div>
                )}

                <p className="text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800 pt-2.5">
                  {aiSummary.uncertaintyNote}
                </p>
              </div>
            ) : (
              <div className="mt-6 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-5 text-center">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  {aiSummaryLoading
                    ? 'Synthesizing current conditions, hourly rain probability, and AQI...'
                    : 'Generate an AI daily briefing with risk highlights for today in this city.'}
                </p>
              </div>
            )}
          </div>

          <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Need personalized travel or rain advice?
            </span>
            <button
              type="button"
              onClick={() => onNavigate('ai')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
            >
              Open AI Assistant
            </button>
          </div>
        </section>
      </div>

      {/* Hourly Forecast Strip + Interactive Chart */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              24-Hour Hourly Forecast
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Select an hour to inspect detailed wind, humidity, rain probability, and feels-like metrics
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('forecast')}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
          >
            Full Forecast View
          </button>
        </div>

        {/* Horizontal Hour Selector */}
        <div className="flex gap-2 overflow-x-auto pb-3">
          {hourly.slice(0, 24).map((hour, idx) => {
            const active = idx === selectedHourIdx;
            return (
              <button
                key={hour.time}
                type="button"
                onClick={() => setSelectedHourIdx(idx)}
                className={`min-w-[82px] px-3 py-3 rounded-lg border text-center transition-colors shrink-0 ${
                  active
                    ? 'border-blue-500 bg-blue-600/10 text-slate-900 dark:text-slate-100'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300'
                }`}
              >
                <span className="block text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {idx === 0 ? 'Now' : formatShortHour(hour.time)}
                </span>
                <div className="my-2 flex justify-center">
                  <WeatherIcon code={hour.weatherCode} isDay={hour.isDay} className="w-5 h-5" />
                </div>
                <span className="block text-sm font-semibold font-mono tabular-nums">
                  {formatTemp(hour.temperature, preferences.temperatureUnit)}
                </span>
                <span className="block text-[11px] text-sky-600 dark:text-sky-400 font-mono tabular-nums mt-0.5">
                  {Math.round(hour.rainProbability)}% rain
                </span>
              </button>
            );
          })}
        </div>

        {/* Selected Hour Detail Line */}
        {activeHour && (
          <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="font-medium text-slate-900 dark:text-slate-100">
              {formatHourLabel(activeHour.time)} · {activeHour.condition}
            </div>
            <div className="flex flex-wrap items-center gap-5 text-slate-600 dark:text-slate-300 font-mono tabular-nums">
              <span>Feels {formatTemp(activeHour.feelsLike, preferences.temperatureUnit)}</span>
              <span>Rain {Math.round(activeHour.rainProbability)}% ({activeHour.precipitation.toFixed(1)} mm)</span>
              <span>Wind {formatWind(activeHour.windSpeed, preferences.windSpeedUnit)}</span>
              <span>Humidity {Math.round(activeHour.humidity)}%</span>
              <span>Cloud {Math.round(activeHour.cloudCover)}%</span>
            </div>
          </div>
        )}

        {/* Hourly Temperature & Rain Chart */}
        <div className="mt-5 h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={hourlyChartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <defs>
                <linearGradient id="tempGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#94a3b8' }}
                axisLine={false}
                tickLine={false}
                interval={2}
              />
              <YAxis
                yAxisId="temp"
                tick={{ fontSize: 11, fill: '#94a3b8' }}
                axisLine={false}
                tickLine={false}
                unit={preferences.temperatureUnit === 'fahrenheit' ? '°F' : '°C'}
              />
              <YAxis
                yAxisId="rain"
                orientation="right"
                domain={[0, 100]}
                hide
              />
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
              <Bar
                yAxisId="rain"
                dataKey="rainProb"
                name="Rain Probability (%)"
                fill="#06b6d4"
                opacity={0.28}
                radius={[3, 3, 0, 0]}
              />
              <Area
                yAxisId="temp"
                type="monotone"
                dataKey="temp"
                name={`Temp (${preferences.temperatureUnit === 'fahrenheit' ? '°F' : '°C'})`}
                stroke="#3b82f6"
                strokeWidth={2}
                fill="url(#tempGradient)"
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* 7-Day Forecast + AQI + Activity Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 7-Day Compact List */}
        <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              7-Day Forecast
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('forecast')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              Details & Trends
            </button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {daily.slice(0, 7).map((day, idx) => {
              const leftPct = ((day.tempMin - dailyAllMin) / tempSpan) * 100;
              const widthPct = Math.max(8, ((day.tempMax - day.tempMin) / tempSpan) * 100);
              return (
                <div
                  key={day.date}
                  className="py-3 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="w-28 sm:w-36 shrink-0">
                    <span className="font-medium text-slate-900 dark:text-slate-100 block">
                      {idx === 0 ? 'Today' : formatDayName(day.date)}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 truncate block">
                      {day.condition}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 w-20 shrink-0">
                    <WeatherIcon code={day.weatherCode} className="w-5 h-5" />
                    <span className="text-xs text-sky-600 dark:text-sky-400 font-mono tabular-nums">
                      {Math.round(day.rainProbability)}%
                    </span>
                  </div>

                  <div className="flex items-center gap-3 flex-1 max-w-xs">
                    <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums w-10 text-right">
                      {formatTemp(day.tempMin, preferences.temperatureUnit)}
                    </span>
                    <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 relative overflow-hidden">
                      <div
                        className="absolute top-0 bottom-0 rounded-full bg-gradient-to-r from-cyan-500 to-blue-500"
                        style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                      />
                    </div>
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums w-10">
                      {formatTemp(day.tempMax, preferences.temperatureUnit)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right Column: AQI Overview + Smart Activity Guidance */}
        <div className="lg:col-span-5 space-y-6">
          {/* AQI Overview */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex items-center justify-between gap-3 mb-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Air Quality Index
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  US EPA AQI Standard
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('aqi')}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                Pollutants
              </button>
            </div>

            {airQuality && aqiStyle ? (
              <div className="space-y-4">
                <div className="flex items-baseline justify-between">
                  <span className="text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {airQuality.aqi}
                  </span>
                  <span className={`text-sm font-semibold ${aqiStyle.text}`}>
                    {airQuality.category}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full ${aqiStyle.bar}`}
                    style={{ width: `${Math.min(100, Math.max(4, (airQuality.aqi / 300) * 100))}%` }}
                  />
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {airQuality.healthAdvice}
                </p>
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs font-mono tabular-nums">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block font-sans">PM2.5</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {airQuality.pollutants.pm2_5} µg/m³
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block font-sans">PM10</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {airQuality.pollutants.pm10} µg/m³
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block font-sans">O₃</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {airQuality.pollutants.o3} µg/m³
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Air quality telemetry unavailable for this coordinate.
              </p>
            )}
          </section>

          {/* Smart Activity Recommendations */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex items-center justify-between gap-3 mb-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Activity Guidance
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Walking, cycling, attire & umbrella check
                </p>
              </div>
              <button
                type="button"
                onClick={onGenerateAiRecommendations}
                disabled={aiRecsLoading}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                {aiRecsLoading ? 'Loading...' : aiRecommendations ? 'Update' : 'Get Advice'}
              </button>
            </div>

            {aiRecsError && (
              <p className="text-xs text-red-600 dark:text-red-400 mb-2">{aiRecsError}</p>
            )}

            {aiRecommendations ? (
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between py-2 border-b border-slate-200 dark:border-slate-800">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                    <Umbrella className="w-4 h-4 text-sky-500" />
                    Umbrella
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {aiRecommendations.umbrellaNeeded ? 'Recommended today' : 'Not needed'}
                  </span>
                </div>
                <p className="text-slate-600 dark:text-slate-300">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">Attire:</span>{' '}
                  {aiRecommendations.clothingSuggestion}
                </p>
                <div className="space-y-2 pt-1">
                  {aiRecommendations.recommendations.slice(0, 3).map((rec, i) => (
                    <div
                      key={i}
                      className="flex items-start justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800"
                    >
                      <div>
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {rec.activity}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {' '}
                          · {rec.bestTimeWindow}
                        </span>
                        <p className="text-slate-600 dark:text-slate-400 mt-0.5">{rec.guidance}</p>
                      </div>
                      <span
                        className={`font-semibold shrink-0 ${
                          rec.suitability === 'Optimal' || rec.suitability === 'Good'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : rec.suitability === 'Caution'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {rec.suitability}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Click "Get Advice" to generate AI activity windows and clothing recommendations from today's forecast.
              </p>
            )}
          </section>
        </div>
      </div>

      {/* Weather Statistics Detail Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs">
            <span>Dew Point</span>
            <Thermometer className="w-4 h-4" />
          </div>
          <p className="mt-2 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatTemp(current.dewPoint, preferences.temperatureUnit)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs">
            <span>Visibility</span>
            <Eye className="w-4 h-4" />
          </div>
          <p className="mt-2 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatDistance(current.visibility, preferences.distanceUnit)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs">
            <span>Cloud Cover</span>
            <Droplets className="w-4 h-4" />
          </div>
          <p className="mt-2 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {Math.round(current.cloudCover)}%
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs">
            <span>Wind Gusts</span>
            <Wind className="w-4 h-4" />
          </div>
          <p className="mt-2 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatWind(current.windGusts, preferences.windSpeedUnit)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs">
            <span>Wind Bearing</span>
            <Compass className="w-4 h-4" />
          </div>
          <p className="mt-2 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {Math.round(current.windDirection)}° {degreesToCompass(current.windDirection)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs">
            <span>Precipitation</span>
            <Gauge className="w-4 h-4" />
          </div>
          <p className="mt-2 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {current.precipitation.toFixed(1)} mm
          </p>
        </div>
      </section>
    </div>
  );
}
