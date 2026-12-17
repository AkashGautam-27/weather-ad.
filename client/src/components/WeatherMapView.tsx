import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Pause, Play, RefreshCw } from 'lucide-react';
import { api, getApiErrorMessage } from '../lib/api';
import type { MapGridPoint, RadarMetadata, UserPreferences } from '../types/weather';
import { convertTemp, formatWind } from '../utils/units';

export type WeatherMapLayer =
  | 'rain_radar'
  | 'temperature'
  | 'wind'
  | 'clouds'
  | 'precipitation'
  | 'satellite';

interface WeatherMapViewProps {
  center: { lat: number; lon: number; name: string };
  preferences: UserPreferences;
  onSelectCoordinates: (lat: number, lon: number) => void;
}

const LAYER_OPTIONS: Array<{ id: WeatherMapLayer; label: string }> = [
  { id: 'rain_radar', label: 'Rain Radar' },
  { id: 'temperature', label: 'Temperature' },
  { id: 'wind', label: 'Wind Direction' },
  { id: 'clouds', label: 'Cloud Coverage' },
  { id: 'precipitation', label: 'Precipitation' },
  { id: 'satellite', label: 'Satellite IR' },
];

function tempToColor(tempC: number): string {
  if (tempC <= 0) return '#38bdf8';
  if (tempC <= 10) return '#06b6d4';
  if (tempC <= 20) return '#22c55e';
  if (tempC <= 28) return '#f59e0b';
  if (tempC <= 35) return '#f97316';
  return '#ef4444';
}

export function WeatherMapView({
  center,
  preferences,
  onSelectCoordinates,
}: WeatherMapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseLayerRef = useRef<L.TileLayer | null>(null);
  const overlayLayerRef = useRef<L.TileLayer | null>(null);
  const gridGroupRef = useRef<L.LayerGroup | null>(null);
  const centerMarkerRef = useRef<L.CircleMarker | null>(null);

  const [activeLayer, setActiveLayer] = useState<WeatherMapLayer>('rain_radar');
  const [radarMeta, setRadarMeta] = useState<RadarMetadata | null>(null);
  const [frameIdx, setFrameIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [gridPoints, setGridPoints] = useState<MapGridPoint[]>([]);
  const [loadingLayer, setLoadingLayer] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [center.lat, center.lon],
      zoom: 6,
      zoomControl: true,
    });

    const gridGroup = L.layerGroup().addTo(map);
    gridGroupRef.current = gridGroup;

    map.on('click', (e: L.LeafletMouseEvent) => {
      onSelectCoordinates(Number(e.latlng.lat.toFixed(4)), Number(e.latlng.lng.toFixed(4)));
    });

    map.on('moveend', () => {
      void loadGridForBounds(map);
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      baseLayerRef.current = null;
      overlayLayerRef.current = null;
      gridGroupRef.current = null;
      centerMarkerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (baseLayerRef.current) {
      map.removeLayer(baseLayerRef.current);
    }

    const tileUrl =
      preferences.theme === 'dark'
        ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
        : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

    const attribution =
      preferences.theme === 'dark'
        ? '&copy; OpenStreetMap &copy; CARTO'
        : '&copy; OpenStreetMap contributors';

    baseLayerRef.current = L.tileLayer(tileUrl, { attribution, maxZoom: 18 }).addTo(map);
  }, [preferences.theme]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setView([center.lat, center.lon], map.getZoom(), { animate: true });

    if (centerMarkerRef.current) {
      map.removeLayer(centerMarkerRef.current);
    }
    centerMarkerRef.current = L.circleMarker([center.lat, center.lon], {
      radius: 7,
      color: '#ffffff',
      weight: 2,
      fillColor: '#2563eb',
      fillOpacity: 1,
    })
      .bindTooltip(center.name, { direction: 'top' })
      .addTo(map);

    void loadGridForBounds(map);
  }, [center.lat, center.lon, center.name]);

  async function loadRadarMetadata() {
    setLoadingLayer(true);
    setMapError(null);
    try {
      const { data } = await api.get<RadarMetadata>('/api/weather/radar');
      setRadarMeta(data);
      const pastCount = data.radarPast.length;
      if (pastCount > 0) setFrameIdx(pastCount - 1);
    } catch (err) {
      setMapError(getApiErrorMessage(err, 'Unable to load radar frames.'));
    } finally {
      setLoadingLayer(false);
    }
  }

  async function loadGridForBounds(map: L.Map) {
    const bounds = map.getBounds();
    try {
      setLoadingLayer(true);
      const { data } = await api.get<{ points: MapGridPoint[] }>('/api/weather/map-grid', {
        params: {
          north: bounds.getNorth(),
          south: bounds.getSouth(),
          east: bounds.getEast(),
          west: bounds.getWest(),
        },
      });
      setGridPoints(data.points || []);
    } catch {
      // Ignore transient grid errors while panning
    } finally {
      setLoadingLayer(false);
    }
  }

  useEffect(() => {
    void loadRadarMetadata();
  }, []);

  const radarFrames = radarMeta
    ? [...radarMeta.radarPast, ...radarMeta.radarNowcast]
    : [];
  const satFrames = radarMeta?.satelliteInfrared ?? [];

  useEffect(() => {
    if (!isPlaying) return;
    const activeFrames = activeLayer === 'satellite' ? satFrames : radarFrames;
    if (activeFrames.length <= 1) return;
    const id = setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % activeFrames.length);
    }, 850);
    return () => clearInterval(id);
  }, [isPlaying, activeLayer, radarFrames.length, satFrames.length]);

  useEffect(() => {
    const map = mapRef.current;
    const gridGroup = gridGroupRef.current;
    if (!map || !gridGroup) return;

    if (overlayLayerRef.current) {
      map.removeLayer(overlayLayerRef.current);
      overlayLayerRef.current = null;
    }
    gridGroup.clearLayers();

    if (activeLayer === 'rain_radar' && radarMeta && radarFrames.length > 0) {
      const frame = radarFrames[Math.min(frameIdx, radarFrames.length - 1)];
      if (frame) {
        overlayLayerRef.current = L.tileLayer(
          `${radarMeta.host}${frame.path}/256/{z}/{x}/{y}/2/1_1.png`,
          { opacity: 0.68, zIndex: 5, maxNativeZoom: 7, maxZoom: 18 },
        ).addTo(map);
      }
      return;
    }

    if (activeLayer === 'satellite' && radarMeta && satFrames.length > 0) {
      const frame = satFrames[Math.min(frameIdx, satFrames.length - 1)];
      if (frame) {
        overlayLayerRef.current = L.tileLayer(
          `${radarMeta.host}${frame.path}/256/{z}/{x}/{y}/0/0_0.png`,
          { opacity: 0.62, zIndex: 5, maxNativeZoom: 7, maxZoom: 18 },
        ).addTo(map);
      }
      return;
    }

    gridPoints.forEach((pt) => {
      if (activeLayer === 'temperature') {
        const displayTemp = Math.round(convertTemp(pt.temperature, preferences.temperatureUnit));
        const color = tempToColor(pt.temperature);
        const icon = L.divIcon({
          className: '',
          html: `<div style="background:${color};color:#fff;font-family:JetBrains Mono,monospace;font-size:11px;font-weight:600;padding:2px 6px;border-radius:6px;border:1px solid rgba(255,255,255,0.4);white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.35)">${displayTemp}°</div>`,
          iconSize: [38, 22],
          iconAnchor: [19, 11],
        });
        L.marker([pt.latitude, pt.longitude], { icon }).addTo(gridGroup);
      } else if (activeLayer === 'wind') {
        const speedLabel = formatWind(pt.windSpeed, preferences.windSpeedUnit);
        const icon = L.divIcon({
          className: '',
          html: `<div style="display:flex;align-items:center;gap:4px;background:rgba(15,23,42,0.85);color:#38bdf8;font-family:JetBrains Mono,monospace;font-size:11px;padding:2px 6px;border-radius:6px;border:1px solid rgba(56,189,248,0.4);white-space:nowrap"><span style="display:inline-block;transform:rotate(${pt.windDirection}deg)">↓</span><span>${speedLabel}</span></div>`,
          iconSize: [72, 22],
          iconAnchor: [36, 11],
        });
        L.marker([pt.latitude, pt.longitude], { icon }).addTo(gridGroup);
      } else if (activeLayer === 'clouds') {
        const icon = L.divIcon({
          className: '',
          html: `<div style="background:rgba(51,65,85,0.88);color:#f8fafc;font-family:JetBrains Mono,monospace;font-size:11px;padding:2px 6px;border-radius:6px;border:1px solid rgba(148,163,184,0.4);white-space:nowrap">${Math.round(pt.cloudCover)}%</div>`,
          iconSize: [42, 22],
          iconAnchor: [21, 11],
        });
        L.marker([pt.latitude, pt.longitude], { icon }).addTo(gridGroup);
      } else if (activeLayer === 'precipitation') {
        const hasRain = pt.precipitation > 0;
        const icon = L.divIcon({
          className: '',
          html: `<div style="background:${hasRain ? '#0284c7' : 'rgba(15,23,42,0.72)'};color:#fff;font-family:JetBrains Mono,monospace;font-size:11px;padding:2px 6px;border-radius:6px;border:1px solid rgba(56,189,248,0.35);white-space:nowrap">${pt.precipitation.toFixed(1)}mm</div>`,
          iconSize: [52, 22],
          iconAnchor: [26, 11],
        });
        L.marker([pt.latitude, pt.longitude], { icon }).addTo(gridGroup);
      }
    });
  }, [activeLayer, radarMeta, frameIdx, gridPoints, preferences.temperatureUnit, preferences.windSpeedUnit]);

  const currentFrames = activeLayer === 'satellite' ? satFrames : radarFrames;
  const currentFrame = currentFrames[Math.min(frameIdx, Math.max(0, currentFrames.length - 1))];

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              Interactive Weather Map
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Click anywhere on the map to inspect weather at those coordinates · Active: {center.name}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              void loadRadarMetadata();
              if (mapRef.current) void loadGridForBounds(mapRef.current);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingLayer ? 'animate-spin' : ''}`} />
            Refresh Layers
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 mb-4">
          {LAYER_OPTIONS.map((layer) => (
            <button
              key={layer.id}
              type="button"
              onClick={() => {
                setActiveLayer(layer.id);
                setIsPlaying(false);
                setFrameIdx(layer.id === 'satellite' ? Math.max(0, satFrames.length - 1) : Math.max(0, radarFrames.length - 1));
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeLayer === layer.id
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {layer.label}
            </button>
          ))}
        </div>

        {mapError && (
          <div className="mb-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
            {mapError}
          </div>
        )}

        <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800">
          <div ref={containerRef} className="w-full h-[460px] sm:h-[540px]" />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-200 dark:border-slate-800">
          {(activeLayer === 'rain_radar' || activeLayer === 'satellite') && currentFrames.length > 0 ? (
            <div className="flex items-center gap-3 flex-1 min-w-[240px]">
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-xs font-medium shrink-0"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {isPlaying ? 'Pause' : 'Play'}
              </button>
              <input
                type="range"
                min={0}
                max={Math.max(0, currentFrames.length - 1)}
                value={Math.min(frameIdx, Math.max(0, currentFrames.length - 1))}
                onChange={(e) => {
                  setIsPlaying(false);
                  setFrameIdx(Number(e.target.value));
                }}
                aria-label="Radar timestamp slider"
                className="flex-1 accent-blue-600"
              />
              <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                {currentFrame
                  ? new Date(currentFrame.time * 1000).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : '--:--'}
              </span>
            </div>
          ) : (
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Live Open-Meteo grid points sampled across visible map region ({gridPoints.length} stations)
            </div>
          )}

          <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
            {activeLayer === 'temperature' && (
              <div className="flex items-center gap-1.5">
                <span>Legend:</span>
                <span className="w-3 h-3 rounded-sm bg-sky-400 inline-block" />
                <span>≤0°C</span>
                <span className="w-3 h-3 rounded-sm bg-emerald-500 inline-block" />
                <span>15°C</span>
                <span className="w-3 h-3 rounded-sm bg-amber-500 inline-block" />
                <span>25°C</span>
                <span className="w-3 h-3 rounded-sm bg-red-500 inline-block" />
                <span>35°C+</span>
              </div>
            )}
            {activeLayer === 'rain_radar' && (
              <span>RainViewer Precipitation Radar (Past & Nowcast)</span>
            )}
            {activeLayer === 'satellite' && <span>RainViewer Infrared Satellite Cloud Layer</span>}
            {activeLayer === 'wind' && (
              <span>Arrow indicates wind direction · Speed in {preferences.windSpeedUnit}</span>
            )}
            {activeLayer === 'clouds' && <span>Cloud fraction percentage (0%–100%)</span>}
            {activeLayer === 'precipitation' && <span>Measured surface precipitation (mm/hr)</span>}
          </div>
        </div>
      </div>
    </div>
  );
}
