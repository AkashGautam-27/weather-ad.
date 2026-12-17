import { useState } from 'react';
import { ChevronDown, ChevronUp, Sunrise, Sunset } from 'lucide-react';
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
import type { UserPreferences, WeatherBundle } from '../types/weather';
import {
  convertTemp,
  degreesToCompass,
  formatDayName,
  formatDistance,
  formatHourLabel,
  formatShortHour,
  formatTemp,
  formatWeekday,
  formatWind,
  getUvCategory,
} from '../utils/units';
import { WeatherIcon } from './WeatherIcon';

interface ForecastViewProps {
  weather: WeatherBundle;
  preferences: UserPreferences;
}

export function ForecastView({ weather, preferences }: ForecastViewProps) {
  const [selectedHourIdx, setSelectedHourIdx] = useState(0);
  const [expandedDayDate, setExpandedDayDate] = useState<string>(weather.daily[0]?.date || '');

  const { hourly, daily, current } = weather;
  const activeHour = hourly[selectedHourIdx] ?? hourly[0];
  const uvInfo = getUvCategory(current.uvIndex);

  const tempUnitLabel = preferences.temperatureUnit === 'fahrenheit' ? '°F' : '°C';

  const hourlyChart = hourly.map((h) => ({
    label: formatShortHour(h.time),
    fullTime: formatHourLabel(h.time),
    temp: Number(convertTemp(h.temperature, preferences.temperatureUnit).toFixed(1)),
    feels: Number(convertTemp(h.feelsLike, preferences.temperatureUnit).toFixed(1)),
    rainProb: Math.round(h.rainProbability),
  }));

  const dailyChart = daily.slice(0, 7).map((d) => ({
    day: formatDayName(d.date).split(',')[0],
    max: Number(convertTemp(d.tempMax, preferences.temperatureUnit).toFixed(1)),
    min: Number(convertTemp(d.tempMin, preferences.temperatureUnit).toFixed(1)),
    rainProb: Math.round(d.rainProbability),
    precip: Number(d.precipitationSum.toFixed(1)),
  }));

  const meteorologicalDetails = [
    {
      label: 'Atmospheric Pressure',
      value: `${Math.round(current.pressure)} hPa`,
      note:
        current.pressure >= 1020
          ? 'High pressure usually supports stable, calmer skies.'
          : current.pressure <= 1005
            ? 'Lower pressure often signals unsettled or stormier weather.'
            : 'Near standard sea-level atmospheric pressure (1013 hPa).',
    },
    {
      label: 'Dew Point',
      value: formatTemp(current.dewPoint, preferences.temperatureUnit, 1),
      note:
        current.dewPoint >= 18
          ? 'High atmospheric moisture; air feels muggy or humid.'
          : current.dewPoint <= 5
            ? 'Dry air mass with crisp, low-moisture comfort.'
            : 'Comfortable ambient moisture level.',
    },
    {
      label: 'UV Index',
      value: `${current.uvIndex.toFixed(1)} (${uvInfo.label})`,
      note:
        current.uvIndex >= 6
          ? 'Strong ultraviolet radiation; sun protection advised outdoors.'
          : 'Moderate to low UV exposure risk at this hour.',
    },
    {
      label: 'Wind & Gusts',
      value: `${formatWind(current.windSpeed, preferences.windSpeedUnit)} · Gusts ${formatWind(current.windGusts, preferences.windSpeedUnit)}`,
      note: `Blowing from ${Math.round(current.windDirection)}° (${degreesToCompass(current.windDirection)}).`,
    },
    {
      label: 'Visibility',
      value: formatDistance(current.visibility, preferences.distanceUnit),
      note:
        current.visibility < 3
          ? 'Reduced visibility due to fog, haze, or precipitation.'
          : 'Clear horizontal visibility for travel.',
    },
    {
      label: 'Cloud Cover & Precipitation',
      value: `${Math.round(current.cloudCover)}% · ${current.precipitation.toFixed(1)} mm`,
      note: 'Current sky cloud fraction and hourly measured precipitation.',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Hourly Forecast Section */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              Hourly Forecast (24 Hours)
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {weather.location.name}, {weather.location.country} · Click any hour for detailed conditions
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={hourlyChart} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} interval={2} />
                <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} unit={tempUnitLabel} />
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
                <Line
                  type="monotone"
                  dataKey="temp"
                  name={`Temperature (${tempUnitLabel})`}
                  stroke="#3b82f6"
                  strokeWidth={2.5}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="feels"
                  name={`Feels Like (${tempUnitLabel})`}
                  stroke="#06b6d4"
                  strokeWidth={1.75}
                  strokeDasharray="4 4"
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {activeHour && (
            <div className="lg:col-span-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">Selected Hour</span>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {formatHourLabel(activeHour.time)}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    {activeHour.condition}
                  </p>
                </div>
                <WeatherIcon code={activeHour.weatherCode} isDay={activeHour.isDay} className="w-10 h-10" />
              </div>

              <div className="grid grid-cols-2 gap-3 mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs">
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Temperature</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {formatTemp(activeHour.temperature, preferences.temperatureUnit, 1)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Feels Like</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {formatTemp(activeHour.feelsLike, preferences.temperatureUnit, 1)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Rain Prob / Vol</span>
                  <span className="font-mono tabular-nums font-semibold text-sky-600 dark:text-sky-400">
                    {Math.round(activeHour.rainProbability)}% · {activeHour.precipitation.toFixed(1)} mm
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Wind</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {formatWind(activeHour.windSpeed, preferences.windSpeedUnit)} {degreesToCompass(activeHour.windDirection)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Humidity</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {Math.round(activeHour.humidity)}%
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Cloud Cover</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {Math.round(activeHour.cloudCover)}%
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="mt-5 flex gap-2 overflow-x-auto pb-2">
          {hourly.map((h, idx) => (
            <button
              key={h.time}
              type="button"
              onClick={() => setSelectedHourIdx(idx)}
              className={`min-w-[88px] px-3 py-2.5 rounded-lg border text-center transition-colors shrink-0 ${
                idx === selectedHourIdx
                  ? 'border-blue-500 bg-blue-500/10 text-slate-900 dark:text-slate-100'
                  : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-700 dark:text-slate-300'
              }`}
            >
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums block">
                {formatHourLabel(h.time)}
              </span>
              <div className="my-1.5 flex justify-center">
                <WeatherIcon code={h.weatherCode} isDay={h.isDay} className="w-4 h-4" />
              </div>
              <span className="text-xs font-semibold font-mono tabular-nums block">
                {formatTemp(h.temperature, preferences.temperatureUnit)}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* 7-Day Forecast Charts & Expandable Daily Cards */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            7-Day Weather Forecast & Precipitation Outlook
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Expand any day for sunrise, sunset, expected precipitation, wind gusts, and daily summary
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-56">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
              7-Day Temperature Trend ({tempUnitLabel})
            </p>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={dailyChart} margin={{ top: 6, right: 10, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} unit={tempUnitLabel} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid #1e293b',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#f8fafc',
                  }}
                />
                <Line type="monotone" dataKey="max" name={`High (${tempUnitLabel})`} stroke="#f97316" strokeWidth={2.25} />
                <Line type="monotone" dataKey="min" name={`Low (${tempUnitLabel})`} stroke="#06b6d4" strokeWidth={2.25} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="h-56">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
              Rain Probability (%) & Expected Precipitation
            </p>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyChart} margin={{ top: 6, right: 10, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} domain={[0, 100]} unit="%" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid #1e293b',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#f8fafc',
                  }}
                />
                <Bar dataKey="rainProb" name="Rain Probability (%)" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800">
          {daily.slice(0, 7).map((day, idx) => {
            const isExpanded = expandedDayDate === day.date;
            return (
              <div key={day.date} className="py-3">
                <button
                  type="button"
                  onClick={() => setExpandedDayDate(isExpanded ? '' : day.date)}
                  className="w-full flex items-center justify-between gap-4 text-left py-1 hover:opacity-90 transition-opacity"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <WeatherIcon code={day.weatherCode} className="w-6 h-6 shrink-0" />
                    <div className="min-w-0">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 block">
                        {idx === 0 ? `Today (${formatDayName(day.date)})` : `${formatWeekday(day.date)} · ${formatDayName(day.date)}`}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {day.condition} · Rain {Math.round(day.rainProbability)}%
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right font-mono tabular-nums text-sm">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {formatTemp(day.tempMax, preferences.temperatureUnit)}
                      </span>
                      <span className="text-slate-400 mx-1">/</span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {formatTemp(day.tempMin, preferences.temperatureUnit)}
                      </span>
                    </div>
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                </button>

                {isExpanded && (
                  <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/70 space-y-3 text-xs">
                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                      {day.summary}
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 font-mono tabular-nums">
                      <div>
                        <span className="text-slate-500 dark:text-slate-400 font-sans block">Precipitation</span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {day.precipitationSum.toFixed(1)} mm
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400 font-sans block">Wind Max</span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {formatWind(day.windSpeedMax, preferences.windSpeedUnit)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400 font-sans block">Mean Humidity</span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {day.humidityMean}%
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400 font-sans block">Max UV</span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {day.uvIndexMax.toFixed(1)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400 font-sans block">Sunrise</span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1">
                          <Sunrise className="w-3.5 h-3.5 text-amber-500" />
                          {formatHourLabel(day.sunrise)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400 font-sans block">Sunset</span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1">
                          <Sunset className="w-3.5 h-3.5 text-orange-500" />
                          {formatHourLabel(day.sunset)}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Meteorological Details Explainer Grid */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mb-4">
          Advanced Meteorological Parameters
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {meteorologicalDetails.map((item) => (
            <div
              key={item.label}
              className="border-t border-slate-200 dark:border-slate-800 pt-3"
            >
              <span className="text-xs text-slate-500 dark:text-slate-400 block">{item.label}</span>
              <span className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1 block">
                {item.value}
              </span>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                {item.note}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
