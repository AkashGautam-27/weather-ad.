import { Bell, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import type {
  AlertsResponse,
  AppNotification,
  AuthUser,
  UserPreferences,
} from '../types/weather';
import { formatRelativeTimestamp } from '../utils/units';

interface AlertsViewProps {
  alerts: AlertsResponse | null;
  locationName: string;
  user: AuthUser | null;
  notifications: AppNotification[];
  preferences: UserPreferences;
  onEnablePush: () => void;
  onDisablePush: () => void;
  onMarkRead: (id: string) => void;
  onSyncAlertsToInbox: () => void;
  onOpenAuth: () => void;
}

export function AlertsView({
  alerts,
  locationName,
  user,
  notifications,
  preferences,
  onEnablePush,
  onDisablePush,
  onMarkRead,
  onSyncAlertsToInbox,
  onOpenAuth,
}: AlertsViewProps) {
  const officialAlerts = alerts?.alerts.filter((a) => a.source === 'official_nws') ?? [];
  const advisoryAlerts = alerts?.alerts.filter((a) => a.source === 'forecast_advisory') ?? [];

  return (
    <div className="space-y-6">
      {/* Header & Push Notification Controls */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Weather Alerts & Advisories
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Monitoring {locationName} · Source: {alerts?.officialSourceName || 'Weather Provider'}
            {alerts?.fetchedAt ? ` · Checked ${formatRelativeTimestamp(alerts.fetchedAt)}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {user ? (
            <>
              <button
                type="button"
                onClick={preferences.pushEnabled ? onDisablePush : onEnablePush}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                  preferences.pushEnabled
                    ? 'border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'bg-blue-600 hover:bg-blue-500 text-white'
                }`}
              >
                <Bell className="w-3.5 h-3.5" />
                {preferences.pushEnabled ? 'Browser Push Enabled' : 'Enable Browser Push Alerts'}
              </button>
              {alerts && alerts.alerts.length > 0 && (
                <button
                  type="button"
                  onClick={onSyncAlertsToInbox}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
                >
                  Save Active Alerts to Inbox
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors"
            >
              Sign In to Manage Alert Inbox
            </button>
          )}
        </div>
      </section>

      {/* Official Weather Provider Alerts */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Official Severe Weather Alerts
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {alerts?.officialSourceAvailable
                ? 'Active official warnings issued by the US National Weather Service (NWS).'
                : 'Official NWS alert feed covers US territories. For locations outside NWS coverage, forecast threshold advisories are shown below.'}
            </p>
          </div>
        </div>

        {officialAlerts.length > 0 ? (
          <div className="space-y-4">
            {officialAlerts.map((alert) => (
              <div
                key={alert.id}
                className="rounded-lg border border-red-500/40 bg-red-500/10 p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="w-5 h-5 text-red-500" />
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {alert.title}
                    </h3>
                  </div>
                  <span className="text-xs font-semibold text-red-600 dark:text-red-400">
                    Severity: {alert.severity}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Area: {alert.areaDesc} · Effective{' '}
                  {new Date(alert.effective).toLocaleString()} · Expires{' '}
                  {new Date(alert.expires).toLocaleString()}
                </p>
                <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-line leading-relaxed">
                  {alert.description}
                </p>
                {alert.instruction && (
                  <p className="text-xs text-slate-700 dark:text-slate-300 pt-2 border-t border-red-500/20">
                    <strong>Recommended Action:</strong> {alert.instruction}
                  </p>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 flex items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
            <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
            <span>
              No active official warnings reported for {locationName}.
            </span>
          </div>
        )}
      </section>

      {/* Forecast Threshold Advisories */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          24-Hour Forecast Advisories
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
          Derived automatically from live meteorological forecast thresholds (does not replace official public safety warnings)
        </p>

        {advisoryAlerts.length > 0 ? (
          <div className="space-y-3">
            {advisoryAlerts.map((adv) => (
              <div
                key={adv.id}
                className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-4 space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {adv.title}
                  </span>
                  <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                    {adv.severity} · {adv.sourceLabel}
                  </span>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  {adv.description}
                </p>
                {adv.instruction && (
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Guidance: {adv.instruction}
                  </p>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 flex items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
            <Info className="w-5 h-5 text-blue-500 shrink-0" />
            <span>
              No extreme wind, heavy rainfall, thunderstorm, or temperature advisories detected in the next 24 hours.
            </span>
          </div>
        )}
      </section>

      {/* Account Notification Inbox */}
      {user && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Saved Notification History ({notifications.filter((n) => !n.isRead).length} unread)
          </h2>
          {notifications.length > 0 ? (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {notifications.map((n) => (
                <div key={n.id} className="py-3 flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {n.title}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        · {n.locationName} · {n.severity}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{n.message}</p>
                    <span className="text-[11px] text-slate-400 mt-1 block font-mono tabular-nums">
                      {new Date(n.createdAt).toLocaleString()}
                    </span>
                  </div>
                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={() => onMarkRead(n.id)}
                      className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                    >
                      Mark Read
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No saved alert notifications in your account inbox yet.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
