import type {
  AirQualityData,
  DistanceUnit,
  TemperatureUnit,
  WindSpeedUnit,
} from '../types/weather';

export function convertTemp(celsius: number, unit: TemperatureUnit): number {
  if (unit === 'fahrenheit') {
    return (celsius * 9) / 5 + 32;
  }
  return celsius;
}

export function formatTemp(celsius: number, unit: TemperatureUnit, decimals = 0): string {
  const val = convertTemp(celsius, unit);
  const symbol = unit === 'fahrenheit' ? '°F' : '°C';
  return `${val.toFixed(decimals)}${symbol}`;
}

export function convertWind(kmh: number, unit: WindSpeedUnit): number {
  if (unit === 'mph') {
    return kmh * 0.621371;
  }
  return kmh;
}

export function formatWind(kmh: number, unit: WindSpeedUnit): string {
  const val = convertWind(kmh, unit);
  const label = unit === 'mph' ? 'mph' : 'km/h';
  return `${Math.round(val)} ${label}`;
}

export function convertDistance(km: number, unit: DistanceUnit): number {
  if (unit === 'miles') {
    return km * 0.621371;
  }
  return km;
}

export function formatDistance(km: number, unit: DistanceUnit): string {
  const val = convertDistance(km, unit);
  const label = unit === 'miles' ? 'mi' : 'km';
  return `${val.toFixed(1)} ${label}`;
}

export function degreesToCompass(deg: number): string {
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const idx = Math.round(((deg % 360) + 360) % 360 / 22.5) % 16;
  return dirs[idx];
}

export function formatHourLabel(isoString: string): string {
  // Open-Meteo returns local ISO strings like "2026-12-17T09:00"
  const timePart = isoString.split('T')[1];
  if (!timePart) return isoString;
  const [hhStr, mmStr] = timePart.split(':');
  const hh = Number(hhStr);
  const suffix = hh >= 12 ? 'PM' : 'AM';
  const hour12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${hour12}:${mmStr || '00'} ${suffix}`;
}

export function formatShortHour(isoString: string): string {
  const timePart = isoString.split('T')[1];
  if (!timePart) return isoString;
  const hh = Number(timePart.split(':')[0]);
  const suffix = hh >= 12 ? 'p' : 'a';
  const hour12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${hour12}${suffix}`;
}

export function formatDayName(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  return dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export function formatWeekday(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  return dt.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
}

export function getUvCategory(uv: number): { label: string; colorClass: string } {
  if (uv < 3) return { label: 'Low', colorClass: 'text-emerald-600 dark:text-emerald-400' };
  if (uv < 6) return { label: 'Moderate', colorClass: 'text-amber-600 dark:text-amber-400' };
  if (uv < 8) return { label: 'High', colorClass: 'text-orange-600 dark:text-orange-400' };
  if (uv < 11) return { label: 'Very High', colorClass: 'text-red-600 dark:text-red-400' };
  return { label: 'Extreme', colorClass: 'text-rose-700 dark:text-rose-400' };
}

export function getAqiStyle(category: AirQualityData['category']): {
  text: string;
  bar: string;
  surface: string;
} {
  switch (category) {
    case 'Good':
      return {
        text: 'text-emerald-700 dark:text-emerald-400',
        bar: 'bg-emerald-500',
        surface: 'border-emerald-500/30 bg-emerald-500/10',
      };
    case 'Moderate':
      return {
        text: 'text-amber-700 dark:text-amber-400',
        bar: 'bg-amber-500',
        surface: 'border-amber-500/30 bg-amber-500/10',
      };
    case 'Unhealthy for Sensitive Groups':
      return {
        text: 'text-orange-700 dark:text-orange-400',
        bar: 'bg-orange-500',
        surface: 'border-orange-500/30 bg-orange-500/10',
      };
    case 'Unhealthy':
      return {
        text: 'text-red-700 dark:text-red-400',
        bar: 'bg-red-500',
        surface: 'border-red-500/30 bg-red-500/10',
      };
    case 'Very Unhealthy':
      return {
        text: 'text-rose-700 dark:text-rose-400',
        bar: 'bg-rose-600',
        surface: 'border-rose-500/30 bg-rose-500/10',
      };
    case 'Hazardous':
      return {
        text: 'text-red-800 dark:text-red-300',
        bar: 'bg-red-700',
        surface: 'border-red-600/40 bg-red-600/15',
      };
  }
}

export function formatRelativeTimestamp(iso: string): string {
  const diffSec = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ago`;
}
