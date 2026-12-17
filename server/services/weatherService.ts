import axios from 'axios';
import type {
  AirQualityData,
  AlertsResponse,
  CurrentWeather,
  DailyForecastItem,
  HistoricalDay,
  HistoricalWeatherResponse,
  HourlyForecastItem,
  LocationResult,
  MapGridPoint,
  RadarMetadata,
  WeatherAlertItem,
  WeatherBundle,
} from '../../client/src/types/weather.ts';
import { CACHE_TTLS, cache } from '../cache.ts';

const http = axios.create({
  timeout: 12000,
  headers: { Accept: 'application/json' },
});

const WMO_LABELS: Record<number, string> = {
  0: 'Clear Sky',
  1: 'Mainly Clear',
  2: 'Partly Cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Depositing Rime Fog',
  51: 'Light Drizzle',
  53: 'Moderate Drizzle',
  55: 'Dense Drizzle',
  56: 'Light Freezing Drizzle',
  57: 'Dense Freezing Drizzle',
  61: 'Slight Rain',
  63: 'Moderate Rain',
  65: 'Heavy Rain',
  66: 'Light Freezing Rain',
  67: 'Heavy Freezing Rain',
  71: 'Slight Snowfall',
  73: 'Moderate Snowfall',
  75: 'Heavy Snowfall',
  77: 'Snow Grains',
  80: 'Slight Rain Showers',
  81: 'Moderate Rain Showers',
  82: 'Violent Rain Showers',
  85: 'Slight Snow Showers',
  86: 'Heavy Snow Showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm with Slight Hail',
  99: 'Thunderstorm with Heavy Hail',
};

export function describeWmoCode(code: number): string {
  return WMO_LABELS[code] ?? 'Variable Conditions';
}

async function getJson<T>(url: string, headers: Record<string, string> = {}): Promise<T> {
  try {
    const res = await http.get<T>(url, { headers });
    return res.data;
  } catch (err) {
    if (axios.isAxiosError(err)) {
      const status = err.response?.status;
      throw new Error(
        status ? `Upstream HTTP ${status}: ${err.message}` : `Upstream request failed: ${err.message}`,
      );
    }
    throw err;
  }
}

export async function searchLocations(query: string): Promise<LocationResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  const cacheKey = `geo:${trimmed.toLowerCase()}`;
  const cached = cache.get<LocationResult[]>(cacheKey);
  if (cached) return cached.value;

  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}&count=8&language=en&format=json`;
  const data = await getJson<{
    results?: Array<{
      id: number;
      name: string;
      admin1?: string;
      country?: string;
      country_code?: string;
      latitude: number;
      longitude: number;
      timezone?: string;
      population?: number;
    }>;
  }>(url);

  const results: LocationResult[] = (data.results ?? []).map((item) => ({
    id: String(item.id),
    city: item.name,
    region: item.admin1,
    country: item.country ?? item.country_code ?? 'Unknown',
    countryCode: item.country_code,
    latitude: item.latitude,
    longitude: item.longitude,
    timezone: item.timezone,
    population: item.population,
  }));

  cache.set(cacheKey, results, CACHE_TTLS.LOCATION_MS);
  return results;
}

export async function reverseGeocode(lat: number, lon: number): Promise<{
  city: string;
  region?: string;
  country: string;
}> {
  const key = `rev:${lat.toFixed(2)},${lon.toFixed(2)}`;
  const cached = cache.get<{ city: string; region?: string; country: string }>(key);
  if (cached) return cached.value;

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=10`;
    const data = await getJson<{
      address?: {
        city?: string;
        town?: string;
        village?: string;
        county?: string;
        state?: string;
        country?: string;
      };
    }>(url, { 'User-Agent': 'WeatherIntelligenceApp/1.0' });

    const resolved = {
      city:
        data.address?.city ||
        data.address?.town ||
        data.address?.village ||
        data.address?.county ||
        `Location (${lat.toFixed(2)}, ${lon.toFixed(2)})`,
      region: data.address?.state,
      country: data.address?.country || 'Earth',
    };
    cache.set(key, resolved, CACHE_TTLS.LOCATION_MS);
    return resolved;
  } catch {
    return {
      city: `Coordinates (${lat.toFixed(2)}, ${lon.toFixed(2)})`,
      country: 'Local',
    };
  }
}

interface OpenMeteoForecastRaw {
  latitude: number;
  longitude: number;
  timezone: string;
  current: {
    time: string;
    temperature_2m: number;
    relative_humidity_2m: number;
    apparent_temperature: number;
    is_day: number;
    precipitation: number;
    weather_code: number;
    cloud_cover: number;
    pressure_msl: number;
    wind_speed_10m: number;
    wind_direction_10m: number;
    wind_gusts_10m: number;
  };
  hourly: {
    time: string[];
    temperature_2m: number[];
    relative_humidity_2m: number[];
    dew_point_2m: number[];
    apparent_temperature: number[];
    precipitation_probability: number[];
    precipitation: number[];
    weather_code: number[];
    pressure_msl: number[];
    cloud_cover: number[];
    visibility: number[];
    wind_speed_10m: number[];
    wind_direction_10m: number[];
    wind_gusts_10m: number[];
    uv_index: number[];
    is_day: number[];
  };
  daily: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    apparent_temperature_max: number[];
    apparent_temperature_min: number[];
    sunrise: string[];
    sunset: string[];
    uv_index_max: number[];
    precipitation_sum: number[];
    precipitation_probability_max: number[];
    wind_speed_10m_max: number[];
    wind_gusts_10m_max: number[];
    wind_direction_10m_dominant: number[];
  };
}

function buildDailySummary(item: {
  condition: string;
  tempMax: number;
  tempMin: number;
  rainProbability: number;
  windSpeedMax: number;
}): string {
  const rainNote =
    item.rainProbability >= 60
      ? `High likelihood of precipitation (${Math.round(item.rainProbability)}%).`
      : item.rainProbability >= 30
        ? `Scattered shower risk (${Math.round(item.rainProbability)}%).`
        : 'Low precipitation risk.';
  const windNote =
    item.windSpeedMax >= 35
      ? `Breezy with peak winds near ${Math.round(item.windSpeedMax)} km/h.`
      : '';
  return `${item.condition} with highs around ${Math.round(item.tempMax)}°C and lows near ${Math.round(item.tempMin)}°C. ${rainNote} ${windNote}`.trim();
}

export async function fetchWeatherBundle(
  lat: number,
  lon: number,
  locationMeta?: { name?: string; region?: string; country?: string },
  forecastDays = 7,
): Promise<WeatherBundle> {
  const clampedDays = Math.min(Math.max(forecastDays, 7), 16);
  const cacheKey = `weather:${lat.toFixed(3)},${lon.toFixed(3)}:d${clampedDays}`;
  const cached = cache.get<Omit<WeatherBundle, 'meta'> & { provider: string }>(cacheKey);

  let resolvedMeta = locationMeta;
  if (!resolvedMeta?.name) {
    const geo = await reverseGeocode(lat, lon);
    resolvedMeta = { name: geo.city, region: geo.region, country: geo.country };
  }

  if (cached) {
    return {
      ...cached.value,
      location: {
        ...cached.value.location,
        name: resolvedMeta.name || cached.value.location.name,
        region: resolvedMeta.region ?? cached.value.location.region,
        country: resolvedMeta.country || cached.value.location.country,
      },
      meta: {
        provider: cached.value.provider,
        fetchedAt: cached.fetchedAt,
        cached: true,
      },
    };
  }

  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    timezone: 'auto',
    forecast_days: String(clampedDays),
    current: [
      'temperature_2m',
      'relative_humidity_2m',
      'apparent_temperature',
      'is_day',
      'precipitation',
      'weather_code',
      'cloud_cover',
      'pressure_msl',
      'wind_speed_10m',
      'wind_direction_10m',
      'wind_gusts_10m',
    ].join(','),
    hourly: [
      'temperature_2m',
      'relative_humidity_2m',
      'dew_point_2m',
      'apparent_temperature',
      'precipitation_probability',
      'precipitation',
      'weather_code',
      'pressure_msl',
      'cloud_cover',
      'visibility',
      'wind_speed_10m',
      'wind_direction_10m',
      'wind_gusts_10m',
      'uv_index',
      'is_day',
    ].join(','),
    daily: [
      'weather_code',
      'temperature_2m_max',
      'temperature_2m_min',
      'apparent_temperature_max',
      'apparent_temperature_min',
      'sunrise',
      'sunset',
      'uv_index_max',
      'precipitation_sum',
      'precipitation_probability_max',
      'wind_speed_10m_max',
      'wind_gusts_10m_max',
      'wind_direction_10m_dominant',
    ].join(','),
  });

  const raw = await getJson<OpenMeteoForecastRaw>(
    `https://api.open-meteo.com/v1/forecast?${params.toString()}`,
  );

  const currentTimePrefix = raw.current.time.slice(0, 13);
  let startIdx = raw.hourly.time.findIndex((t) => t.slice(0, 13) >= currentTimePrefix);
  if (startIdx < 0) startIdx = 0;

  const hourly: HourlyForecastItem[] = raw.hourly.time
    .slice(startIdx, startIdx + 24)
    .map((time, offset) => {
      const i = startIdx + offset;
      const code = raw.hourly.weather_code[i] ?? 0;
      return {
        time,
        temperature: raw.hourly.temperature_2m[i] ?? 0,
        feelsLike: raw.hourly.apparent_temperature[i] ?? 0,
        humidity: raw.hourly.relative_humidity_2m[i] ?? 0,
        rainProbability: raw.hourly.precipitation_probability[i] ?? 0,
        precipitation: raw.hourly.precipitation[i] ?? 0,
        windSpeed: raw.hourly.wind_speed_10m[i] ?? 0,
        windDirection: raw.hourly.wind_direction_10m[i] ?? 0,
        windGusts: raw.hourly.wind_gusts_10m[i] ?? 0,
        cloudCover: raw.hourly.cloud_cover[i] ?? 0,
        pressure: raw.hourly.pressure_msl[i] ?? 1013,
        visibility: Number(((raw.hourly.visibility[i] ?? 10000) / 1000).toFixed(1)),
        dewPoint: raw.hourly.dew_point_2m[i] ?? 0,
        uvIndex: raw.hourly.uv_index[i] ?? 0,
        weatherCode: code,
        condition: describeWmoCode(code),
        isDay: raw.hourly.is_day[i] === 1,
      };
    });

  const daily: DailyForecastItem[] = raw.daily.time.map((date, idx) => {
    const code = raw.daily.weather_code[idx] ?? 0;
    const condition = describeWmoCode(code);
    const tempMax = raw.daily.temperature_2m_max[idx] ?? 0;
    const tempMin = raw.daily.temperature_2m_min[idx] ?? 0;
    const rainProbability = raw.daily.precipitation_probability_max[idx] ?? 0;
    const windSpeedMax = raw.daily.wind_speed_10m_max[idx] ?? 0;

    const dayHumidities: number[] = [];
    raw.hourly.time.forEach((t, hIdx) => {
      if (t.startsWith(date) && raw.hourly.relative_humidity_2m[hIdx] !== undefined) {
        dayHumidities.push(raw.hourly.relative_humidity_2m[hIdx]);
      }
    });
    const humidityMean =
      dayHumidities.length > 0
        ? Math.round(dayHumidities.reduce((a, b) => a + b, 0) / dayHumidities.length)
        : raw.current.relative_humidity_2m;

    return {
      date,
      tempMax,
      tempMin,
      feelsLikeMax: raw.daily.apparent_temperature_max[idx] ?? tempMax,
      feelsLikeMin: raw.daily.apparent_temperature_min[idx] ?? tempMin,
      weatherCode: code,
      condition,
      rainProbability,
      precipitationSum: raw.daily.precipitation_sum[idx] ?? 0,
      windSpeedMax,
      windGustsMax: raw.daily.wind_gusts_10m_max[idx] ?? windSpeedMax,
      windDirectionDominant: raw.daily.wind_direction_10m_dominant[idx] ?? 0,
      humidityMean,
      uvIndexMax: raw.daily.uv_index_max[idx] ?? 0,
      sunrise: raw.daily.sunrise[idx] ?? '',
      sunset: raw.daily.sunset[idx] ?? '',
      summary: buildDailySummary({ condition, tempMax, tempMin, rainProbability, windSpeedMax }),
    };
  });

  const currentHour = hourly[0];
  const today = daily[0];
  const current: CurrentWeather = {
    temperature: raw.current.temperature_2m,
    feelsLike: raw.current.apparent_temperature,
    tempMin: today?.tempMin ?? raw.current.temperature_2m,
    tempMax: today?.tempMax ?? raw.current.temperature_2m,
    humidity: raw.current.relative_humidity_2m,
    windSpeed: raw.current.wind_speed_10m,
    windDirection: raw.current.wind_direction_10m,
    windGusts: raw.current.wind_gusts_10m,
    pressure: raw.current.pressure_msl,
    visibility: currentHour?.visibility ?? 10,
    uvIndex: currentHour?.uvIndex ?? 0,
    cloudCover: raw.current.cloud_cover,
    dewPoint: currentHour?.dewPoint ?? raw.current.temperature_2m - 4,
    precipitation: raw.current.precipitation,
    weatherCode: raw.current.weather_code,
    condition: describeWmoCode(raw.current.weather_code),
    isDay: raw.current.is_day === 1,
    sunrise: today?.sunrise ?? '',
    sunset: today?.sunset ?? '',
    observedAt: raw.current.time,
  };

  const payload = {
    location: {
      name: resolvedMeta.name || 'Selected Location',
      region: resolvedMeta.region,
      country: resolvedMeta.country || '',
      latitude: raw.latitude,
      longitude: raw.longitude,
      timezone: raw.timezone,
    },
    current,
    hourly,
    daily,
    provider: 'Open-Meteo Meteorological API',
  };

  const fetchedAt = cache.set(cacheKey, payload, CACHE_TTLS.CURRENT_MS);

  return {
    location: payload.location,
    current: payload.current,
    hourly: payload.hourly,
    daily: payload.daily,
    meta: {
      provider: payload.provider,
      fetchedAt,
      cached: false,
    },
  };
}

function classifyUsEpaAqi(aqi: number): {
  category: AirQualityData['category'];
  healthAdvice: string;
} {
  if (aqi <= 50) {
    return {
      category: 'Good',
      healthAdvice: 'Air quality is satisfactory, and air pollution poses little or no risk.',
    };
  }
  if (aqi <= 100) {
    return {
      category: 'Moderate',
      healthAdvice:
        'Air quality is acceptable. Unusually sensitive individuals should consider limiting prolonged outdoor exertion.',
    };
  }
  if (aqi <= 150) {
    return {
      category: 'Unhealthy for Sensitive Groups',
      healthAdvice:
        'Members of sensitive groups (asthma, heart/lung conditions, children, older adults) may experience health effects.',
    };
  }
  if (aqi <= 200) {
    return {
      category: 'Unhealthy',
      healthAdvice:
        'Everyone may begin to experience health effects; sensitive groups should avoid prolonged outdoor exertion.',
    };
  }
  if (aqi <= 300) {
    return {
      category: 'Very Unhealthy',
      healthAdvice:
        'Health alert: the risk of health effects is increased for everyone. Avoid strenuous outdoor activity.',
    };
  }
  return {
    category: 'Hazardous',
    healthAdvice:
      'Health warning of emergency conditions: everyone is more likely to be affected. Stay indoors with filtered air.',
  };
}

export async function fetchAirQuality(lat: number, lon: number): Promise<AirQualityData> {
  const cacheKey = `aqi:${lat.toFixed(3)},${lon.toFixed(3)}`;
  const cached = cache.get<Omit<AirQualityData, 'cached' | 'fetchedAt'>>(cacheKey);
  if (cached) {
    return {
      ...cached.value,
      fetchedAt: cached.fetchedAt,
      cached: true,
    };
  }

  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    timezone: 'auto',
    past_days: '1',
    forecast_days: '2',
    current: 'us_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone',
    hourly: 'us_aqi,pm2_5,pm10,ozone',
  });

  const raw = await getJson<{
    current: {
      us_aqi: number;
      pm10: number;
      pm2_5: number;
      carbon_monoxide: number;
      nitrogen_dioxide: number;
      sulphur_dioxide: number;
      ozone: number;
    };
    hourly: {
      time: string[];
      us_aqi: number[];
      pm2_5: number[];
      pm10: number[];
      ozone: number[];
    };
  }>(`https://air-quality-api.open-meteo.com/v1/air-quality?${params.toString()}`);

  const aqi = Math.round(raw.current?.us_aqi ?? 0);
  const { category, healthAdvice } = classifyUsEpaAqi(aqi);

  const hourlyTrend = (raw.hourly?.time ?? []).slice(0, 36).map((time, i) => ({
    time,
    aqi: Math.round(raw.hourly.us_aqi?.[i] ?? 0),
    pm2_5: Number((raw.hourly.pm2_5?.[i] ?? 0).toFixed(1)),
    pm10: Number((raw.hourly.pm10?.[i] ?? 0).toFixed(1)),
    o3: Number((raw.hourly.ozone?.[i] ?? 0).toFixed(1)),
  }));

  const payload: Omit<AirQualityData, 'cached' | 'fetchedAt'> = {
    standard: 'US EPA AQI',
    aqi,
    category,
    healthAdvice,
    pollutants: {
      pm2_5: Number((raw.current?.pm2_5 ?? 0).toFixed(1)),
      pm10: Number((raw.current?.pm10 ?? 0).toFixed(1)),
      co: Number((raw.current?.carbon_monoxide ?? 0).toFixed(1)),
      no2: Number((raw.current?.nitrogen_dioxide ?? 0).toFixed(1)),
      o3: Number((raw.current?.ozone ?? 0).toFixed(1)),
      so2: Number((raw.current?.sulphur_dioxide ?? 0).toFixed(1)),
    },
    hourlyTrend,
  };

  const fetchedAt = cache.set(cacheKey, payload, CACHE_TTLS.AIR_QUALITY_MS);
  return {
    ...payload,
    fetchedAt,
    cached: false,
  };
}

export async function fetchHistory(
  lat: number,
  lon: number,
  startDate: string,
  endDate: string,
): Promise<HistoricalWeatherResponse> {
  const cacheKey = `hist:${lat.toFixed(2)},${lon.toFixed(2)}:${startDate}:${endDate}`;
  const cached = cache.get<Omit<HistoricalWeatherResponse, 'cached' | 'fetchedAt'>>(cacheKey);
  if (cached) {
    return {
      ...cached.value,
      fetchedAt: cached.fetchedAt,
      cached: true,
    };
  }

  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const effectiveEnd = endDate > yesterday ? yesterday : endDate;
  const effectiveStart = startDate > effectiveEnd ? effectiveEnd : startDate;

  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    start_date: effectiveStart,
    end_date: effectiveEnd,
    timezone: 'auto',
    daily: [
      'weather_code',
      'temperature_2m_max',
      'temperature_2m_min',
      'temperature_2m_mean',
      'precipitation_sum',
      'relative_humidity_2m_mean',
      'wind_speed_10m_max',
    ].join(','),
  });

  const raw = await getJson<{
    latitude: number;
    longitude: number;
    timezone: string;
    daily?: {
      time: string[];
      weather_code: number[];
      temperature_2m_max: number[];
      temperature_2m_min: number[];
      temperature_2m_mean: number[];
      precipitation_sum: number[];
      relative_humidity_2m_mean: number[];
      wind_speed_10m_max: number[];
    };
  }>(`https://archive-api.open-meteo.com/v1/archive?${params.toString()}`);

  const days: HistoricalDay[] = (raw.daily?.time ?? []).map((date, i) => {
    const code = raw.daily?.weather_code?.[i] ?? 0;
    return {
      date,
      tempMax: raw.daily?.temperature_2m_max?.[i] ?? 0,
      tempMin: raw.daily?.temperature_2m_min?.[i] ?? 0,
      tempMean: raw.daily?.temperature_2m_mean?.[i] ?? 0,
      precipitationSum: raw.daily?.precipitation_sum?.[i] ?? 0,
      humidityMean: Math.round(raw.daily?.relative_humidity_2m_mean?.[i] ?? 0),
      windSpeedMax: raw.daily?.wind_speed_10m_max?.[i] ?? 0,
      weatherCode: code,
      condition: describeWmoCode(code),
    };
  });

  const payload: Omit<HistoricalWeatherResponse, 'cached' | 'fetchedAt'> = {
    location: {
      latitude: raw.latitude,
      longitude: raw.longitude,
      timezone: raw.timezone,
    },
    startDate: effectiveStart,
    endDate: effectiveEnd,
    days,
  };

  const fetchedAt = cache.set(cacheKey, payload, CACHE_TTLS.HISTORY_MS);
  return {
    ...payload,
    fetchedAt,
    cached: false,
  };
}

export async function fetchAlerts(
  lat: number,
  lon: number,
  locationName: string,
): Promise<AlertsResponse> {
  const cacheKey = `alerts:${lat.toFixed(2)},${lon.toFixed(2)}`;
  const cached = cache.get<Omit<AlertsResponse, 'cached' | 'fetchedAt'>>(cacheKey);
  if (cached) {
    return {
      ...cached.value,
      fetchedAt: cached.fetchedAt,
      cached: true,
    };
  }

  const alerts: WeatherAlertItem[] = [];
  let officialSourceAvailable = false;

  try {
    const nws = await getJson<{
      features?: Array<{
        id: string;
        properties: {
          headline?: string;
          event?: string;
          severity?: string;
          description?: string;
          instruction?: string;
          areaDesc?: string;
          effective?: string;
          expires?: string;
        };
      }>;
    }>(`https://api.weather.gov/alerts/active?point=${lat.toFixed(4)},${lon.toFixed(4)}`, {
      'User-Agent': 'WeatherIntelligencePlatform/1.0 (contact@weatherintelligence.local)',
    });

    officialSourceAvailable = true;
    for (const f of nws.features ?? []) {
      const p = f.properties;
      const sevRaw = (p.severity ?? 'Moderate') as WeatherAlertItem['severity'];
      const severity: WeatherAlertItem['severity'] =
        sevRaw === 'Extreme' || sevRaw === 'Severe' || sevRaw === 'Moderate' || sevRaw === 'Minor'
          ? sevRaw
          : 'Moderate';

      alerts.push({
        id: f.id,
        title: p.headline || p.event || 'Weather Alert',
        event: p.event || 'Weather Alert',
        severity,
        source: 'official_nws',
        sourceLabel: 'National Weather Service (Official)',
        description: p.description || '',
        instruction: p.instruction || undefined,
        areaDesc: p.areaDesc || locationName,
        effective: p.effective || new Date().toISOString(),
        expires: p.expires || new Date(Date.now() + 6 * 3600 * 1000).toISOString(),
      });
    }
  } catch {
    officialSourceAvailable = false;
  }

  try {
    const bundle = await fetchWeatherBundle(lat, lon, { name: locationName });
    const next24h = bundle.hourly;
    const maxWind = Math.max(...next24h.map((h) => h.windGusts), bundle.current.windGusts);
    const maxRainProb = Math.max(...next24h.map((h) => h.rainProbability));
    const totalPrecip24h = next24h.reduce((sum, h) => sum + h.precipitation, 0);
    const maxTemp = Math.max(...next24h.map((h) => h.temperature), bundle.current.temperature);
    const minTemp = Math.min(...next24h.map((h) => h.temperature), bundle.current.temperature);
    const hasThunder = next24h.some((h) => h.weatherCode >= 95);
    const maxUv = Math.max(...next24h.map((h) => h.uvIndex), bundle.current.uvIndex);

    const nowIso = new Date().toISOString();
    const in24hIso = new Date(Date.now() + 24 * 3600 * 1000).toISOString();

    if (hasThunder) {
      alerts.push({
        id: 'adv-thunder',
        title: 'Thunderstorm Risk in 24h Forecast',
        event: 'Thunderstorm Risk',
        severity: 'Severe',
        source: 'forecast_advisory',
        sourceLabel: 'Forecast Threshold Advisory',
        description: `Open-Meteo hourly forecast indicates thunderstorm activity near ${locationName} within the next 24 hours.`,
        instruction: 'Monitor local official weather channels and avoid exposed open areas during storm cells.',
        areaDesc: locationName,
        effective: nowIso,
        expires: in24hIso,
      });
    }

    if (totalPrecip24h >= 20 || maxRainProb >= 80) {
      alerts.push({
        id: 'adv-rain',
        title: 'Elevated Rainfall Outlook',
        event: 'Heavy Rainfall Advisory',
        severity: totalPrecip24h >= 40 ? 'Severe' : 'Moderate',
        source: 'forecast_advisory',
        sourceLabel: 'Forecast Threshold Advisory',
        description: `Forecast precipitation totals ${totalPrecip24h.toFixed(1)} mm over the next 24 hours (peak probability ${Math.round(maxRainProb)}%).`,
        instruction: 'Plan indoor alternatives or carry waterproof protection; watch for localized street ponding.',
        areaDesc: locationName,
        effective: nowIso,
        expires: in24hIso,
      });
    }

    if (maxWind >= 55) {
      alerts.push({
        id: 'adv-wind',
        title: 'Strong Wind Gusts Expected',
        event: 'Strong Wind Advisory',
        severity: maxWind >= 75 ? 'Severe' : 'Moderate',
        source: 'forecast_advisory',
        sourceLabel: 'Forecast Threshold Advisory',
        description: `Wind gusts are forecast up to ${Math.round(maxWind)} km/h over the next 24 hours.`,
        instruction: 'Secure loose outdoor items and exercise caution when driving high-profile vehicles.',
        areaDesc: locationName,
        effective: nowIso,
        expires: in24hIso,
      });
    }

    if (maxTemp >= 35) {
      alerts.push({
        id: 'adv-heat',
        title: 'High Temperature Advisory',
        event: 'Heat Risk',
        severity: maxTemp >= 40 ? 'Severe' : 'Moderate',
        source: 'forecast_advisory',
        sourceLabel: 'Forecast Threshold Advisory',
        description: `Temperatures are forecast to reach ${Math.round(maxTemp)}°C in the next 24 hours.`,
        instruction: 'Stay hydrated and limit strenuous midday sun exposure.',
        areaDesc: locationName,
        effective: nowIso,
        expires: in24hIso,
      });
    }

    if (minTemp <= 0) {
      alerts.push({
        id: 'adv-freeze',
        title: 'Freezing Temperatures Forecast',
        event: 'Freeze / Cold Advisory',
        severity: minTemp <= -10 ? 'Severe' : 'Minor',
        source: 'forecast_advisory',
        sourceLabel: 'Forecast Threshold Advisory',
        description: `Temperatures are forecast to drop to ${Math.round(minTemp)}°C within 24 hours.`,
        instruction: 'Dress in insulated layers and watch for icy road surfaces.',
        areaDesc: locationName,
        effective: nowIso,
        expires: in24hIso,
      });
    }

    if (maxUv >= 8) {
      alerts.push({
        id: 'adv-uv',
        title: 'Very High UV Exposure',
        event: 'UV Index Advisory',
        severity: 'Minor',
        source: 'forecast_advisory',
        sourceLabel: 'Forecast Threshold Advisory',
        description: `Peak UV index is forecast at ${maxUv.toFixed(1)} today.`,
        instruction: 'Use broad-spectrum SPF 30+ sunscreen, sunglasses, and shade between 10:00 and 16:00.',
        areaDesc: locationName,
        effective: nowIso,
        expires: in24hIso,
      });
    }
  } catch {
    // Ignore advisory derivation errors
  }

  const payload: Omit<AlertsResponse, 'cached' | 'fetchedAt'> = {
    alerts,
    officialSourceAvailable,
    officialSourceName: officialSourceAvailable
      ? 'US National Weather Service (NWS)'
      : 'Forecast Threshold Advisories (Official NWS alerts available for US locations)',
  };

  const fetchedAt = cache.set(cacheKey, payload, CACHE_TTLS.ALERTS_MS);
  return {
    ...payload,
    fetchedAt,
    cached: false,
  };
}

export async function fetchRadarFrames(): Promise<RadarMetadata> {
  const cacheKey = 'radar:rainviewer';
  const cached = cache.get<RadarMetadata>(cacheKey);
  if (cached) return cached.value;

  const raw = await getJson<{
    host: string;
    generated: number;
    radar?: {
      past?: Array<{ time: number; path: string }>;
      nowcast?: Array<{ time: number; path: string }>;
    };
    satellite?: {
      infrared?: Array<{ time: number; path: string }>;
    };
  }>('https://api.rainviewer.com/public/weather-maps.json');

  const result: RadarMetadata = {
    host: raw.host || 'https://tilecache.rainviewer.com',
    radarPast: raw.radar?.past ?? [],
    radarNowcast: raw.radar?.nowcast ?? [],
    satelliteInfrared: raw.satellite?.infrared ?? [],
    generated: raw.generated || Math.floor(Date.now() / 1000),
  };

  cache.set(cacheKey, result, CACHE_TTLS.RADAR_MS);
  return result;
}

export async function fetchMapGrid(
  north: number,
  south: number,
  east: number,
  west: number,
): Promise<MapGridPoint[]> {
  const clampLat = (v: number) => Math.max(-85, Math.min(85, v));
  const n = clampLat(north);
  const s = clampLat(south);
  const latStep = (n - s) / 3;
  const lonSpan = east - west;
  const lonStep = lonSpan / 3;

  const coords: Array<{ lat: number; lon: number }> = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const lat = Number((s + r * latStep).toFixed(2));
      let lon = Number((west + c * lonStep).toFixed(2));
      if (lon > 180) lon -= 360;
      if (lon < -180) lon += 360;
      coords.push({ lat, lon });
    }
  }

  const key = `grid:${coords.map((c) => `${c.lat},${c.lon}`).join(';')}`;
  const cached = cache.get<MapGridPoint[]>(key);
  if (cached) return cached.value;

  const params = new URLSearchParams({
    latitude: coords.map((c) => c.lat).join(','),
    longitude: coords.map((c) => c.lon).join(','),
    current: 'temperature_2m,wind_speed_10m,wind_direction_10m,cloud_cover,precipitation,weather_code',
  });

  const raw = await getJson<
    | Array<{
        latitude: number;
        longitude: number;
        current: {
          temperature_2m: number;
          wind_speed_10m: number;
          wind_direction_10m: number;
          cloud_cover: number;
          precipitation: number;
          weather_code: number;
        };
      }>
    | {
        latitude: number;
        longitude: number;
        current: {
          temperature_2m: number;
          wind_speed_10m: number;
          wind_direction_10m: number;
          cloud_cover: number;
          precipitation: number;
          weather_code: number;
        };
      }
  >(`https://api.open-meteo.com/v1/forecast?${params.toString()}`);

  const list = Array.isArray(raw) ? raw : [raw];
  const points: MapGridPoint[] = list.map((item) => ({
    latitude: item.latitude,
    longitude: item.longitude,
    temperature: item.current.temperature_2m,
    windSpeed: item.current.wind_speed_10m,
    windDirection: item.current.wind_direction_10m,
    cloudCover: item.current.cloud_cover,
    precipitation: item.current.precipitation,
    weatherCode: item.current.weather_code,
  }));

  cache.set(key, points, CACHE_TTLS.CURRENT_MS);
  return points;
}
