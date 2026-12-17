import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  Bot,
  CalendarDays,
  CloudSun,
  Compass,
  History,
  Home,
  Map as MapIcon,
  MapPin,
  Search,
  Settings,
  Sun,
  Moon,
  User,
} from 'lucide-react';
import { api, getApiErrorMessage, setAuthTokenHeader } from './lib/api';
import type {
  AiDailySummary,
  AiRecommendationsResponse,
  AirQualityData,
  AlertsResponse,
  AppNotification,
  AuthUser,
  LocationResult,
  SavedLocation,
  UserPreferences,
  WeatherBundle,
} from './types/weather';
import { AiAssistantView } from './components/AiAssistantView';
import { AirQualityView } from './components/AirQualityView';
import { AlertsView } from './components/AlertsView';
import { AuthModal } from './components/AuthModal';
import { CompareView } from './components/CompareView';
import { DashboardView } from './components/DashboardView';
import { ForecastView } from './components/ForecastView';
import { HistoryView } from './components/HistoryView';
import { LocationsView } from './components/LocationsView';
import { SettingsView } from './components/SettingsView';
import { WeatherMapView } from './components/WeatherMapView';

type NavTab =
  | 'home'
  | 'forecast'
  | 'map'
  | 'aqi'
  | 'alerts'
  | 'locations'
  | 'compare'
  | 'history'
  | 'ai'
  | 'settings';

const DEFAULT_PREFERENCES: UserPreferences = {
  temperatureUnit: 'celsius',
  windSpeedUnit: 'kmh',
  distanceUnit: 'km',
  theme: 'dark',
  autoLocate: true,
  defaultLocation: null,
  notificationsEnabled: true,
  pushEnabled: false,
  alertThresholdSeverity: 'all',
  language: 'en',
};

const FALLBACK_LOCATION = {
  lat: 37.7749,
  lon: -122.4194,
  name: 'San Francisco',
  region: 'California',
  country: 'United States',
};

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'forecast', label: 'Forecast', icon: CalendarDays },
  { id: 'map', label: 'Weather Map', icon: MapIcon },
  { id: 'aqi', label: 'Air Quality', icon: Activity },
  { id: 'alerts', label: 'Alerts', icon: AlertTriangle },
  { id: 'locations', label: 'Locations', icon: MapPin },
  { id: 'compare', label: 'Compare', icon: ArrowLeftRight },
  { id: 'history', label: 'History', icon: History },
  { id: 'ai', label: 'AI Assistant', icon: Bot },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [activeLocation, setActiveLocation] = useState<{
    lat: number;
    lon: number;
    name: string;
    region?: string;
    country: string;
  }>(FALLBACK_LOCATION);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [savedLocations, setSavedLocations] = useState<SavedLocation[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const [weather, setWeather] = useState<WeatherBundle | null>(null);
  const [airQuality, setAirQuality] = useState<AirQualityData | null>(null);
  const [alerts, setAlerts] = useState<AlertsResponse | null>(null);
  const [loadingWeather, setLoadingWeather] = useState(true);
  const [weatherError, setWeatherError] = useState<string | null>(null);

  const [aiSummary, setAiSummary] = useState<AiDailySummary | null>(null);
  const [aiSummaryLoading, setAiSummaryLoading] = useState(false);
  const [aiSummaryError, setAiSummaryError] = useState<string | null>(null);
  const [aiRecs, setAiRecs] = useState<AiRecommendationsResponse | null>(null);
  const [aiRecsLoading, setAiRecsLoading] = useState(false);
  const [aiRecsError, setAiRecsError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<LocationResult[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (preferences.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [preferences.theme]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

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
        setSearchOpen(true);
      } catch {
        setSearchResults([]);
      }
    }, 260);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    if (!preferences.autoLocate || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(4));
        const lon = Number(pos.coords.longitude.toFixed(4));
        try {
          const { data: geo } = await api.get<{ city?: string; region?: string; country?: string }>(
            '/api/locations/reverse',
            { params: { lat, lon } },
          );
          setActiveLocation({
            lat,
            lon,
            name: geo.city || 'Current Location',
            region: geo.region,
            country: geo.country || '',
          });
        } catch {
          setActiveLocation({
            lat,
            lon,
            name: 'Current Location',
            country: '',
          });
        }
      },
      () => {},
      { timeout: 6000 },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadWeatherForLocation = useCallback(
    async (loc: { lat: number; lon: number; name: string; region?: string; country: string }) => {
      setLoadingWeather(true);
      setWeatherError(null);
      setAiSummary(null);
      setAiSummaryError(null);
      setAiRecs(null);
      setAiRecsError(null);

      try {
        const params = {
          lat: loc.lat,
          lon: loc.lon,
          name: loc.name,
          country: loc.country,
          ...(loc.region ? { region: loc.region } : {}),
        };

        const [bundleResult, aqiResult, alertsResult] = await Promise.allSettled([
          api.get<WeatherBundle>('/api/weather/bundle', { params }),
          api.get<AirQualityData>('/api/weather/air-quality', { params }),
          api.get<AlertsResponse>('/api/weather/alerts', { params }),
        ]);

        if (bundleResult.status === 'rejected') {
          throw bundleResult.reason;
        }

        setWeather(bundleResult.value.data);
        setAirQuality(aqiResult.status === 'fulfilled' ? aqiResult.value.data : null);
        setAlerts(alertsResult.status === 'fulfilled' ? alertsResult.value.data : null);
      } catch (err) {
        setWeatherError(getApiErrorMessage(err, 'Unable to load weather data.'));
      } finally {
        setLoadingWeather(false);
      }
    },
    [],
  );

  useEffect(() => {
    void loadWeatherForLocation(activeLocation);
  }, [activeLocation, loadWeatherForLocation]);

  const loadAccountData = useCallback(async () => {
    try {
      const [locRes, notifRes] = await Promise.allSettled([
        api.get<{ locations?: SavedLocation[] }>('/api/locations/saved'),
        api.get<{ notifications?: AppNotification[] }>('/api/notifications'),
      ]);
      if (locRes.status === 'fulfilled') {
        const list = locRes.value.data.locations || [];
        setSavedLocations(list);
        const def = list.find((l) => l.isDefault);
        if (def) {
          setActiveLocation({
            lat: def.latitude,
            lon: def.longitude,
            name: def.city,
            region: def.region,
            country: def.country,
          });
        }
      }
      if (notifRes.status === 'fulfilled') {
        setNotifications(notifRes.value.data.notifications || []);
      }
    } catch {
      // Ignore transient account fetch errors
    }
  }, []);

  function handleAuthSuccess(loggedInUser: AuthUser, token: string) {
    setAuthTokenHeader(token);
    setUser(loggedInUser);
    setAuthToken(token);
    setPreferences(loggedInUser.preferences);
    void loadAccountData();
  }

  async function handleLogout() {
    await api.post('/api/auth/logout').catch(() => {});
    setAuthTokenHeader(null);
    setUser(null);
    setAuthToken(null);
    setSavedLocations([]);
    setNotifications([]);
  }

  async function handleUpdatePreferences(patch: Partial<UserPreferences>) {
    setPreferences((prev) => ({ ...prev, ...patch }));
    if (authToken) {
      try {
        const { data } = await api.patch<{ user?: AuthUser }>('/api/auth/preferences', patch);
        if (data.user) setUser(data.user);
      } catch {
        // Keep local preference update
      }
    }
  }

  async function handleSaveLocation(loc: {
    city: string;
    region?: string;
    country: string;
    latitude: number;
    longitude: number;
    timezone?: string;
  }) {
    if (!authToken) {
      setAuthModalOpen(true);
      return;
    }
    await api.post('/api/locations/save', loc);
    await loadAccountData();
  }

  async function handleRemoveLocation(id: string) {
    if (!authToken) return;
    await api.delete(`/api/locations/${encodeURIComponent(id)}`);
    setSavedLocations((prev) => prev.filter((l) => l.id !== id));
  }

  async function handleSetDefaultLocation(id: string) {
    if (!authToken) return;
    const { data } = await api.patch<{ locations?: SavedLocation[] }>(
      `/api/locations/${encodeURIComponent(id)}/default`,
    );
    if (data.locations) setSavedLocations(data.locations);
  }

  const isCurrentLocationSaved = savedLocations.some(
    (loc) =>
      Math.abs(loc.latitude - activeLocation.lat) < 0.05 &&
      Math.abs(loc.longitude - activeLocation.lon) < 0.05,
  );

  async function handleToggleSaveCurrent() {
    if (!authToken) {
      setAuthModalOpen(true);
      return;
    }
    const existing = savedLocations.find(
      (loc) =>
        Math.abs(loc.latitude - activeLocation.lat) < 0.05 &&
        Math.abs(loc.longitude - activeLocation.lon) < 0.05,
    );
    if (existing) {
      await handleRemoveLocation(existing.id);
    } else {
      await handleSaveLocation({
        city: weather?.location.name || activeLocation.name,
        region: weather?.location.region || activeLocation.region,
        country: weather?.location.country || activeLocation.country || 'Earth',
        latitude: activeLocation.lat,
        longitude: activeLocation.lon,
        timezone: weather?.location.timezone,
      });
    }
  }

  async function handleGenerateAiSummary() {
    setAiSummaryLoading(true);
    setAiSummaryError(null);
    try {
      const { data } = await api.post<AiDailySummary>('/api/ai/summary', activeLocation);
      setAiSummary(data);
    } catch (err) {
      setAiSummaryError(getApiErrorMessage(err, 'Unable to reach AI summary service.'));
    } finally {
      setAiSummaryLoading(false);
    }
  }

  async function handleGenerateAiRecommendations() {
    setAiRecsLoading(true);
    setAiRecsError(null);
    try {
      const { data } = await api.post<AiRecommendationsResponse>(
        '/api/ai/recommendations',
        activeLocation,
      );
      setAiRecs(data);
    } catch (err) {
      setAiRecsError(getApiErrorMessage(err, 'Unable to reach AI recommendations.'));
    } finally {
      setAiRecsLoading(false);
    }
  }

  async function handleEnablePush() {
    if (!authToken) {
      setAuthModalOpen(true);
      return;
    }
    if ('Notification' in window && Notification.permission === 'default') {
      await Notification.requestPermission();
    }
    const { data } = await api.post<{ user?: AuthUser }>('/api/notifications/subscribe');
    if (data.user) {
      setUser(data.user);
      setPreferences(data.user.preferences);
    }
  }

  async function handleDisablePush() {
    if (!authToken) return;
    const { data } = await api.delete<{ user?: AuthUser }>('/api/notifications/subscribe');
    if (data.user) {
      setUser(data.user);
      setPreferences(data.user.preferences);
    }
  }

  async function handleSyncAlertsToInbox() {
    if (!authToken || !alerts) return;
    for (const item of alerts.alerts) {
      await api.post('/api/notifications', {
        title: item.title,
        message: item.description,
        type: item.source === 'official_nws' ? 'alert' : 'advisory',
        severity: item.severity,
        locationName: activeLocation.name,
      });
    }
    await loadAccountData();
  }

  async function handleMarkNotificationRead(id: string) {
    if (!authToken) return;
    await api.patch(`/api/notifications/${encodeURIComponent(id)}`);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
  }

  function handleSelectCoordsFromMap(lat: number, lon: number) {
    setActiveLocation({
      lat,
      lon,
      name: `Selected Point (${lat.toFixed(2)}, ${lon.toFixed(2)})`,
      country: '',
    });
  }

  function handleUseMyLocation() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(async (pos) => {
      const lat = Number(pos.coords.latitude.toFixed(4));
      const lon = Number(pos.coords.longitude.toFixed(4));
      try {
        const { data: geo } = await api.get<{ city?: string; region?: string; country?: string }>(
          '/api/locations/reverse',
          { params: { lat, lon } },
        );
        setActiveLocation({
          lat,
          lon,
          name: geo.city || 'Current Location',
          region: geo.region,
          country: geo.country || '',
        });
      } catch {
        setActiveLocation({ lat, lon, name: 'Current Location', country: '' });
      }
    });
  }

  const activeNavLabel = NAV_ITEMS.find((i) => i.id === activeTab)?.label || 'Home';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      <aside className="hidden lg:flex lg:w-60 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800">
          <CloudSun className="w-6 h-6 text-blue-600 dark:text-cyan-400 shrink-0" />
          <span className="font-display font-bold text-base tracking-tight whitespace-nowrap">
            Weather Intelligence
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.id === 'alerts' && alerts && alerts.alerts.length > 0 && (
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      active ? 'text-white/90' : 'text-amber-500 font-semibold'
                    }`}
                  >
                    {alerts.alerts.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center justify-between">
            <span>Theme</span>
            <button
              type="button"
              onClick={() =>
                void handleUpdatePreferences({
                  theme: preferences.theme === 'dark' ? 'light' : 'dark',
                })
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors"
            >
              {preferences.theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5" />
                  Light
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" />
                  Dark
                </>
              )}
            </button>
          </div>
        </div>
      </aside>

      <div className="flex-1 lg:pl-60 flex flex-col min-w-0 pb-16 lg:pb-0">
        <header className="sticky top-0 z-30 h-16 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="lg:hidden font-display font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
              Weather Intelligence
            </span>
            <span className="hidden lg:inline text-slate-500 dark:text-slate-400 whitespace-nowrap">
              {activeNavLabel}
            </span>
            <span className="hidden lg:inline text-slate-400">/</span>
            <span className="hidden sm:inline font-medium text-slate-900 dark:text-slate-100 truncate">
              {weather?.location.name || activeLocation.name}
            </span>
          </div>

          <div ref={searchBoxRef} className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => {
                if (searchResults.length > 0) setSearchOpen(true);
              }}
              placeholder="Search any city worldwide..."
              aria-label="Search city"
              className="w-full pl-9 pr-9 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="button"
              onClick={handleUseMyLocation}
              title="Detect my current location"
              aria-label="Detect my current location"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-blue-500 transition-colors"
            >
              <Compass className="w-4 h-4" />
            </button>

            {searchOpen && searchResults.length > 0 && (
              <div className="absolute left-0 right-0 mt-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg overflow-hidden z-40">
                {searchResults.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveLocation({
                        lat: item.latitude,
                        lon: item.longitude,
                        name: item.city,
                        region: item.region,
                        country: item.country,
                      });
                      setSearchQuery('');
                      setSearchResults([]);
                      setSearchOpen(false);
                    }}
                    className="w-full px-4 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2 text-xs border-b last:border-b-0 border-slate-100 dark:border-slate-800"
                  >
                    <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {item.city}
                      {item.region ? `, ${item.region}` : ''}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 shrink-0">
                      {item.country}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap shrink-0 transition-colors"
              >
                <User className="w-3.5 h-3.5 text-blue-500" />
                <span className="max-w-[120px] truncate">{user.name}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
              >
                Sign In
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1400px] w-full mx-auto">
          {weatherError && (
            <div className="mb-6 rounded-xl border border-red-500/40 bg-red-500/10 p-4 flex items-center justify-between gap-4">
              <span className="text-sm text-red-700 dark:text-red-300">{weatherError}</span>
              <button
                type="button"
                onClick={() => void loadWeatherForLocation(activeLocation)}
                className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-medium shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {loadingWeather && !weather ? (
            <div className="space-y-6">
              <div className="h-64 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
              <div className="h-72 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
            </div>
          ) : (
            <>
              {activeTab === 'home' && weather && (
                <DashboardView
                  weather={weather}
                  airQuality={airQuality}
                  alerts={preferences.notificationsEnabled ? alerts : null}
                  preferences={preferences}
                  isSaved={isCurrentLocationSaved}
                  onToggleSave={() => void handleToggleSaveCurrent()}
                  onRefresh={() => void loadWeatherForLocation(activeLocation)}
                  refreshing={loadingWeather}
                  onNavigate={(tab) => setActiveTab(tab)}
                  aiSummary={aiSummary}
                  aiSummaryLoading={aiSummaryLoading}
                  aiSummaryError={aiSummaryError}
                  onGenerateAiSummary={() => void handleGenerateAiSummary()}
                  aiRecommendations={aiRecs}
                  aiRecsLoading={aiRecsLoading}
                  aiRecsError={aiRecsError}
                  onGenerateAiRecommendations={() => void handleGenerateAiRecommendations()}
                />
              )}

              {activeTab === 'forecast' && weather && (
                <ForecastView weather={weather} preferences={preferences} />
              )}

              {activeTab === 'map' && (
                <WeatherMapView
                  center={{
                    lat: activeLocation.lat,
                    lon: activeLocation.lon,
                    name: weather?.location.name || activeLocation.name,
                  }}
                  preferences={preferences}
                  onSelectCoordinates={handleSelectCoordsFromMap}
                />
              )}

              {activeTab === 'aqi' && (
                <AirQualityView
                  airQuality={airQuality}
                  locationName={weather?.location.name || activeLocation.name}
                  loading={loadingWeather}
                />
              )}

              {activeTab === 'alerts' && (
                <AlertsView
                  alerts={alerts}
                  locationName={weather?.location.name || activeLocation.name}
                  user={user}
                  notifications={notifications}
                  preferences={preferences}
                  onEnablePush={() => void handleEnablePush()}
                  onDisablePush={() => void handleDisablePush()}
                  onMarkRead={(id) => void handleMarkNotificationRead(id)}
                  onSyncAlertsToInbox={() => void handleSyncAlertsToInbox()}
                  onOpenAuth={() => setAuthModalOpen(true)}
                />
              )}

              {activeTab === 'locations' && (
                <LocationsView
                  user={user}
                  savedLocations={savedLocations}
                  activeLocation={activeLocation}
                  preferences={preferences}
                  onSelectLocation={(loc) => {
                    setActiveLocation(loc);
                    setActiveTab('home');
                  }}
                  onSaveLocation={handleSaveLocation}
                  onRemoveLocation={handleRemoveLocation}
                  onSetDefaultLocation={handleSetDefaultLocation}
                  onOpenAuth={() => setAuthModalOpen(true)}
                />
              )}

              {activeTab === 'compare' && (
                <CompareView activeLocation={activeLocation} preferences={preferences} />
              )}

              {activeTab === 'history' && (
                <HistoryView location={activeLocation} preferences={preferences} />
              )}

              {activeTab === 'ai' && (
                <AiAssistantView
                  activeLocation={activeLocation}
                  savedLocations={savedLocations}
                  preferences={preferences}
                />
              )}

              {activeTab === 'settings' && (
                <SettingsView
                  user={user}
                  preferences={preferences}
                  savedLocations={savedLocations}
                  onUpdatePreferences={(patch) => void handleUpdatePreferences(patch)}
                  onOpenAuth={() => setAuthModalOpen(true)}
                  onLogout={() => void handleLogout()}
                  onGoToLocations={() => setActiveTab('locations')}
                />
              )}
            </>
          )}
        </main>
      </div>

      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md flex items-center justify-around px-1"
        aria-label="Mobile navigation"
      >
        {(
          [
            { id: 'home', label: 'Home', icon: Home },
            { id: 'forecast', label: 'Forecast', icon: CalendarDays },
            { id: 'map', label: 'Map', icon: MapIcon },
            { id: 'ai', label: 'AI', icon: Bot },
            { id: 'locations', label: 'Cities', icon: MapPin },
            { id: 'settings', label: 'Settings', icon: Settings },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-md text-[11px] font-medium ${
                active ? 'text-blue-600 dark:text-cyan-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={handleAuthSuccess}
      />
    </div>
  );
}
