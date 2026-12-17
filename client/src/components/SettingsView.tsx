import { LogOut, User } from 'lucide-react';
import type { AuthUser, SavedLocation, UserPreferences } from '../types/weather';

interface SettingsViewProps {
  user: AuthUser | null;
  preferences: UserPreferences;
  savedLocations: SavedLocation[];
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
  onOpenAuth: () => void;
  onLogout: () => void;
  onGoToLocations: () => void;
}

export function SettingsView({
  user,
  preferences,
  savedLocations,
  onUpdatePreferences,
  onOpenAuth,
  onLogout,
  onGoToLocations,
}: SettingsViewProps) {
  return (
    <div className="space-y-6 max-w-4xl">
      {/* Account Card */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-lg bg-blue-600/15 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <User className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {user ? user.name : 'Guest Session'}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {user
                ? `${user.email} · Preferences & saved cities synced to your account`
                : 'Sign in with email and password to persist preferences and saved locations.'}
            </p>
          </div>
        </div>

        {user ? (
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenAuth}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors"
          >
            Sign In / Register
          </button>
        )}
      </section>

      {/* Measurement Units */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Measurement Units & Appearance
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-2">
              Temperature Scale
            </span>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => onUpdatePreferences({ temperatureUnit: 'celsius' })}
                className={`py-2 text-xs font-medium rounded-md transition-colors ${
                  preferences.temperatureUnit === 'celsius'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Celsius (°C)
              </button>
              <button
                type="button"
                onClick={() => onUpdatePreferences({ temperatureUnit: 'fahrenheit' })}
                className={`py-2 text-xs font-medium rounded-md transition-colors ${
                  preferences.temperatureUnit === 'fahrenheit'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Fahrenheit (°F)
              </button>
            </div>
          </div>

          <div>
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-2">
              Wind Speed Unit
            </span>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => onUpdatePreferences({ windSpeedUnit: 'kmh' })}
                className={`py-2 text-xs font-medium rounded-md transition-colors ${
                  preferences.windSpeedUnit === 'kmh'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                km/h
              </button>
              <button
                type="button"
                onClick={() => onUpdatePreferences({ windSpeedUnit: 'mph' })}
                className={`py-2 text-xs font-medium rounded-md transition-colors ${
                  preferences.windSpeedUnit === 'mph'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                mph
              </button>
            </div>
          </div>

          <div>
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-2">
              Visibility Distance
            </span>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => onUpdatePreferences({ distanceUnit: 'km' })}
                className={`py-2 text-xs font-medium rounded-md transition-colors ${
                  preferences.distanceUnit === 'km'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Kilometers (km)
              </button>
              <button
                type="button"
                onClick={() => onUpdatePreferences({ distanceUnit: 'miles' })}
                className={`py-2 text-xs font-medium rounded-md transition-colors ${
                  preferences.distanceUnit === 'miles'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Miles (mi)
              </button>
            </div>
          </div>

          <div>
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-2">
              Color Theme
            </span>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => onUpdatePreferences({ theme: 'dark' })}
                className={`py-2 text-xs font-medium rounded-md transition-colors ${
                  preferences.theme === 'dark'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Dark Navy
              </button>
              <button
                type="button"
                onClick={() => onUpdatePreferences({ theme: 'light' })}
                className={`py-2 text-xs font-medium rounded-md transition-colors ${
                  preferences.theme === 'light'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Light Gray
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Location & Notification Settings */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Location & Alert Preferences
        </h2>

        <div className="flex items-center justify-between py-2 border-b border-slate-200 dark:border-slate-800">
          <div>
            <span className="text-sm font-medium text-slate-900 dark:text-slate-100 block">
              Automatic Location Detection
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Request browser geolocation on startup when available
            </span>
          </div>
          <button
            type="button"
            onClick={() => onUpdatePreferences({ autoLocate: !preferences.autoLocate })}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              preferences.autoLocate
                ? 'bg-blue-600 text-white'
                : 'border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            {preferences.autoLocate ? 'Enabled' : 'Disabled'}
          </button>
        </div>

        <div className="flex items-center justify-between py-2 border-b border-slate-200 dark:border-slate-800">
          <div>
            <span className="text-sm font-medium text-slate-900 dark:text-slate-100 block">
              In-App Weather Alert Banners
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Show active severe warnings and forecast advisories on dashboard
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              onUpdatePreferences({ notificationsEnabled: !preferences.notificationsEnabled })
            }
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              preferences.notificationsEnabled
                ? 'bg-blue-600 text-white'
                : 'border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            {preferences.notificationsEnabled ? 'Enabled' : 'Disabled'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1.5">
              Alert Severity Filter
            </label>
            <select
              value={preferences.alertThresholdSeverity}
              onChange={(e) =>
                onUpdatePreferences({
                  alertThresholdSeverity: e.target.value as UserPreferences['alertThresholdSeverity'],
                })
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="all">All Alerts & Advisories</option>
              <option value="moderate">Moderate & Severe Only</option>
              <option value="severe">Severe & Extreme Only</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1.5">
              Language Preference
            </label>
            <select
              value={preferences.language}
              onChange={(e) => onUpdatePreferences({ language: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="en">English</option>
              <option value="es">Español</option>
              <option value="fr">Français</option>
              <option value="de">Deutsch</option>
              <option value="ja">日本語</option>
            </select>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Saved Cities ({savedLocations.length})
          </span>
          <button
            type="button"
            onClick={onGoToLocations}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
          >
            Manage Saved Cities
          </button>
        </div>
      </section>
    </div>
  );
}
