import { useEffect, useState } from 'react';
import { MapPin, Plus, Search, Star, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import type {
  AuthUser,
  LocationResult,
  SavedLocation,
  UserPreferences,
  WeatherBundle,
} from '../types/weather';
import { formatTemp, formatWind } from '../utils/units';
import { WeatherIcon } from './WeatherIcon';

interface LocationsViewProps {
  user: AuthUser | null;
  savedLocations: SavedLocation[];
  activeLocation: { lat: number; lon: number; name: string; country: string };
  preferences: UserPreferences;
  onSelectLocation: (loc: {
    lat: number;
    lon: number;
    name: string;
    region?: string;
    country: string;
  }) => void;
  onSaveLocation: (loc: LocationResult) => Promise<void>;
  onRemoveLocation: (id: string) => Promise<void>;
  onSetDefaultLocation: (id: string) => Promise<void>;
  onOpenAuth: () => void;
}

export function LocationsView({
  user,
  savedLocations,
  activeLocation,
  preferences,
  onSelectLocation,
  onSaveLocation,
  onRemoveLocation,
  onSetDefaultLocation,
  onOpenAuth,
}: LocationsViewProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<LocationResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [weatherById, setWeatherById] = useState<Record<string, WeatherBundle>>({});

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const { data } = await api.get<{ results?: LocationResult[] }>('/api/locations/search', {
          params: { q: trimmed },
        });
        setResults(data.results || []);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 280);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (savedLocations.length === 0) return;
    let cancelled = false;
    async function loadSummaries() {
      const pairs = await Promise.all(
        savedLocations.map(async (loc) => {
          try {
            const { data: bundle } = await api.get<WeatherBundle>('/api/weather/bundle', {
              params: {
                lat: loc.latitude,
                lon: loc.longitude,
                name: loc.city,
                country: loc.country,
              },
            });
            return [loc.id, bundle] as const;
          } catch {
            return null;
          }
        }),
      );
      if (cancelled) return;
      const next: Record<string, WeatherBundle> = {};
      pairs.forEach((p) => {
        if (p) next[p[0]] = p[1];
      });
      setWeatherById(next);
    }
    void loadSummaries();
    return () => {
      cancelled = true;
    };
  }, [savedLocations]);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              Saved Locations
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {user
                ? 'Search any city worldwide to monitor and switch between saved locations.'
                : 'Search cities below, or sign in with email & password to sync saved cities in MongoDB.'}
            </p>
          </div>
          {!user && (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors"
            >
              Sign In to Sync Cities
            </button>
          )}
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search city or region (e.g. Tokyo, London, New York)..."
            className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {searching && (
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Searching locations...</p>
        )}

        {results.length > 0 && (
          <div className="mt-3 divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            {results.map((item) => (
              <div
                key={item.id}
                className="px-4 py-3 flex items-center justify-between gap-3 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectLocation({
                      lat: item.latitude,
                      lon: item.longitude,
                      name: item.city,
                      region: item.region,
                      country: item.country,
                    });
                    setQuery('');
                    setResults([]);
                  }}
                  className="text-left flex-1 min-w-0"
                >
                  <span className="text-sm font-medium text-slate-900 dark:text-slate-100 block truncate">
                    {item.city}
                    {item.region ? `, ${item.region}` : ''}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {item.country} · {item.latitude.toFixed(2)}, {item.longitude.toFixed(2)}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await onSaveLocation(item);
                    setQuery('');
                    setResults([]);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-blue-600 hover:text-white hover:border-blue-600 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Save
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {savedLocations.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {savedLocations.map((loc) => {
            const w = weatherById[loc.id];
            const isActive =
              Math.abs(loc.latitude - activeLocation.lat) < 0.05 &&
              Math.abs(loc.longitude - activeLocation.lon) < 0.05;
            return (
              <div
                key={loc.id}
                className={`rounded-xl border p-5 bg-white dark:bg-slate-900 transition-colors flex flex-col justify-between ${
                  isActive
                    ? 'border-blue-500'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onSelectLocation({
                          lat: loc.latitude,
                          lon: loc.longitude,
                          name: loc.city,
                          region: loc.region,
                          country: loc.country,
                        })
                      }
                      className="text-left group"
                    >
                      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 group-hover:text-blue-500 transition-colors">
                        {loc.city}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {loc.region ? `${loc.region}, ` : ''}
                        {loc.country}
                        {loc.isDefault ? ' · Default' : ''}
                      </p>
                    </button>

                    {w && (
                      <WeatherIcon
                        code={w.current.weatherCode}
                        isDay={w.current.isDay}
                        className="w-8 h-8 shrink-0"
                      />
                    )}
                  </div>

                  {w ? (
                    <div className="mt-5 flex items-baseline justify-between">
                      <span className="text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {formatTemp(w.current.temperature, preferences.temperatureUnit)}
                      </span>
                      <div className="text-right text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        <span className="block font-sans text-slate-700 dark:text-slate-300">
                          {w.current.condition}
                        </span>
                        <span>
                          Wind {formatWind(w.current.windSpeed, preferences.windSpeedUnit)} ·{' '}
                          {Math.round(w.current.humidity)}% RH
                        </span>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-5 text-xs text-slate-400">Loading current conditions...</p>
                  )}
                </div>

                <div className="mt-5 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      onSelectLocation({
                        lat: loc.latitude,
                        lon: loc.longitude,
                        name: loc.city,
                        region: loc.region,
                        country: loc.country,
                      })
                    }
                    className="inline-flex items-center gap-1 font-medium text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    {isActive ? 'Active on Dashboard' : 'View Dashboard'}
                  </button>

                  <div className="flex items-center gap-2">
                    {!loc.isDefault && (
                      <button
                        type="button"
                        onClick={() => onSetDefaultLocation(loc.id)}
                        className="p-1.5 rounded text-slate-500 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        title="Set as default location"
                        aria-label={`Set ${loc.city} as default`}
                      >
                        <Star className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onRemoveLocation(loc.id)}
                      className="p-1.5 rounded text-slate-500 hover:text-red-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      title="Remove saved location"
                      aria-label={`Remove ${loc.city}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No saved cities yet. Search for a city above or click "Save City" on the dashboard.
          </p>
        </div>
      )}
    </div>
  );
}
