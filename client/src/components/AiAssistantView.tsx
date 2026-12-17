import { useState, type FormEvent } from 'react';
import { Calendar, Plane, Send } from 'lucide-react';
import { api, getApiErrorMessage } from '../lib/api';
import type {
  AiChatMessage,
  AiTravelInsight,
  SavedLocation,
  UserPreferences,
} from '../types/weather';

interface AiAssistantViewProps {
  activeLocation: { lat: number; lon: number; name: string; country: string };
  savedLocations: SavedLocation[];
  preferences: UserPreferences;
}

const EXAMPLE_PROMPTS = [
  'Will it rain tomorrow?',
  'Should I carry an umbrella today?',
  'What is the best time for outdoor exercise today?',
  'Is the air quality safe for outdoor running?',
  'Explain today’s weather in simple language.',
];

export function AiAssistantView({
  activeLocation,
  savedLocations,
  preferences,
}: AiAssistantViewProps) {
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const [destination, setDestination] = useState('');
  const [travelDate, setTravelDate] = useState(
    new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  );
  const [travelResult, setTravelResult] = useState<AiTravelInsight | null>(null);
  const [travelLoading, setTravelLoading] = useState(false);
  const [travelError, setTravelError] = useState<string | null>(null);

  async function sendChatMessage(question: string) {
    const trimmed = question.trim();
    if (!trimmed || chatLoading) return;

    const userMsg: AiChatMessage = {
      id: `${Date.now()}-u`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setChatError(null);
    setChatLoading(true);

    try {
      const compareLocations = savedLocations
        .filter(
          (loc) =>
            Math.abs(loc.latitude - activeLocation.lat) > 0.05 ||
            Math.abs(loc.longitude - activeLocation.lon) > 0.05,
        )
        .slice(0, 2)
        .map((loc) => ({
          lat: loc.latitude,
          lon: loc.longitude,
          name: loc.city,
          country: loc.country,
        }));

      const { data } = await api.post<{
        reply?: string;
        locationContext?: string;
        timestamp?: string;
      }>('/api/ai/chat', {
        message: trimmed,
        history: messages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
        location: activeLocation,
        compareLocations,
        preferredTempUnit: preferences.temperatureUnit,
      });

      if (!data.reply) {
        throw new Error('AI Assistant could not respond.');
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-a`,
          role: 'assistant',
          content: data.reply!,
          timestamp: data.timestamp || new Date().toISOString(),
          locationContext: data.locationContext,
        },
      ]);
    } catch (err) {
      setChatError(getApiErrorMessage(err, 'Unable to reach AI Weather Assistant.'));
    } finally {
      setChatLoading(false);
    }
  }

  async function handleTravelSubmit(e: FormEvent) {
    e.preventDefault();
    if (!destination.trim() || !travelDate || travelLoading) return;
    setTravelLoading(true);
    setTravelError(null);
    try {
      const { data } = await api.post<AiTravelInsight>('/api/ai/travel', {
        destination: destination.trim(),
        travelDate,
      });
      setTravelResult(data);
    } catch (err) {
      setTravelError(getApiErrorMessage(err, 'Unable to check travel outlook.'));
    } finally {
      setTravelLoading(false);
    }
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      <section className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col min-h-[560px]">
        <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            AI Weather Assistant
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Grounded strictly in live meteorological observations, 7-day forecasts, and US EPA AQI for{' '}
            {activeLocation.name}
          </p>
        </div>

        <div className="flex-1 overflow-y-auto py-5 space-y-4">
          {messages.length === 0 ? (
            <div className="space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Ask any question about current conditions, upcoming rain, outdoor fitness timing, air quality safety, or comparisons with your saved cities.
              </p>
              <div className="flex flex-wrap gap-2">
                {EXAMPLE_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendChatMessage(prompt)}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs text-slate-700 dark:text-slate-200 transition-colors text-left"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-blue-600 text-white'
                      : 'border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  {msg.content}
                </div>
                <span className="mt-1 text-[11px] text-slate-400 font-mono tabular-nums">
                  {msg.locationContext ? `${msg.locationContext} · ` : ''}
                  {new Date(msg.timestamp).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            ))
          )}

          {chatLoading && (
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Checking live weather telemetry and preparing response...
            </div>
          )}

          {chatError && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300">
              {chatError}
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendChatMessage(input);
          }}
          className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Ask about ${activeLocation.name} weather...`}
            className="flex-1 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            type="submit"
            disabled={chatLoading || !input.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-medium transition-colors shrink-0"
          >
            <Send className="w-4 h-4" />
            Ask
          </button>
        </form>
      </section>

      <section className="xl:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Weather-Based Travel Planner
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Enter a destination and travel date. Dates inside the 16-day meteorological window receive forecast-grounded preparation tips.
          </p>
        </div>

        <form onSubmit={handleTravelSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Destination City
            </label>
            <div className="relative">
              <Plane className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder="e.g. Kyoto, Paris, Chicago"
                className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Travel Date
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="date"
                required
                value={travelDate}
                onChange={(e) => setTravelDate(e.target.value)}
                className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={travelLoading}
            className="w-full py-2.5 px-4 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-medium transition-colors"
          >
            {travelLoading ? 'Checking Forecast Window...' : 'Analyze Travel Weather'}
          </button>
        </form>

        {travelError && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300">
            {travelError}
          </div>
        )}

        {travelResult && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {travelResult.destination}
              </span>
              <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {travelResult.travelDate}
              </span>
            </div>

            <div
              className={`rounded-lg border p-3 ${
                travelResult.withinForecastRange
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300'
              }`}
            >
              {travelResult.forecastWindowNote}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <span className="text-slate-500 dark:text-slate-400 block">Expected Conditions</span>
                <span className="font-medium text-slate-900 dark:text-slate-100">
                  {travelResult.expectedConditions}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block">Temperature Range</span>
                <span className="font-medium font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {travelResult.expectedTempRange}
                </span>
              </div>
            </div>

            <div>
              <span className="text-slate-500 dark:text-slate-400 block">Rain Outlook</span>
              <p className="text-slate-700 dark:text-slate-300 mt-0.5">{travelResult.rainOutlook}</p>
            </div>

            {travelResult.preparationTips.length > 0 && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                <span className="font-semibold text-slate-900 dark:text-slate-100 block mb-1.5">
                  Preparation Checklist
                </span>
                <ul className="space-y-1 text-slate-600 dark:text-slate-300">
                  {travelResult.preparationTips.map((tip, i) => (
                    <li key={i}>· {tip}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
