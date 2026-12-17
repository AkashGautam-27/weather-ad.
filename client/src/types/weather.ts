export type TemperatureUnit = 'celsius' | 'fahrenheit';
export type WindSpeedUnit = 'kmh' | 'mph';
export type DistanceUnit = 'km' | 'miles';
export type ThemeMode = 'dark' | 'light';

export interface UserPreferences {
  temperatureUnit: TemperatureUnit;
  windSpeedUnit: WindSpeedUnit;
  distanceUnit: DistanceUnit;
  theme: ThemeMode;
  autoLocate: boolean;
  defaultLocation: {
    city: string;
    country: string;
    latitude: number;
    longitude: number;
  } | null;
  notificationsEnabled: boolean;
  pushEnabled: boolean;
  alertThresholdSeverity: 'all' | 'moderate' | 'severe';
  language: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  preferences: UserPreferences;
  createdAt: string;
}

export interface LocationResult {
  id: string;
  city: string;
  region?: string;
  country: string;
  countryCode?: string;
  latitude: number;
  longitude: number;
  timezone?: string;
  population?: number;
}

export interface SavedLocation {
  id: string;
  userId: string;
  city: string;
  region?: string;
  country: string;
  latitude: number;
  longitude: number;
  timezone?: string;
  isDefault: boolean;
  createdAt: string;
}

export interface CurrentWeather {
  temperature: number; // °C
  feelsLike: number; // °C
  tempMin: number; // °C
  tempMax: number; // °C
  humidity: number; // %
  windSpeed: number; // km/h
  windDirection: number; // degrees
  windGusts: number; // km/h
  pressure: number; // hPa
  visibility: number; // km
  uvIndex: number;
  cloudCover: number; // %
  dewPoint: number; // °C
  precipitation: number; // mm
  weatherCode: number;
  condition: string;
  isDay: boolean;
  sunrise: string;
  sunset: string;
  observedAt: string;
}

export interface HourlyForecastItem {
  time: string;
  temperature: number;
  feelsLike: number;
  humidity: number;
  rainProbability: number;
  precipitation: number;
  windSpeed: number;
  windDirection: number;
  windGusts: number;
  cloudCover: number;
  pressure: number;
  visibility: number;
  dewPoint: number;
  uvIndex: number;
  weatherCode: number;
  condition: string;
  isDay: boolean;
}

export interface DailyForecastItem {
  date: string;
  tempMax: number;
  tempMin: number;
  feelsLikeMax: number;
  feelsLikeMin: number;
  weatherCode: number;
  condition: string;
  rainProbability: number;
  precipitationSum: number;
  windSpeedMax: number;
  windGustsMax: number;
  windDirectionDominant: number;
  humidityMean: number;
  uvIndexMax: number;
  sunrise: string;
  sunset: string;
  summary: string;
}

export interface WeatherBundle {
  location: {
    name: string;
    region?: string;
    country: string;
    latitude: number;
    longitude: number;
    timezone: string;
  };
  current: CurrentWeather;
  hourly: HourlyForecastItem[];
  daily: DailyForecastItem[];
  meta: {
    provider: string;
    fetchedAt: string;
    cached: boolean;
  };
}

export interface AirQualityData {
  standard: 'US EPA AQI';
  aqi: number;
  category: 'Good' | 'Moderate' | 'Unhealthy for Sensitive Groups' | 'Unhealthy' | 'Very Unhealthy' | 'Hazardous';
  healthAdvice: string;
  pollutants: {
    pm2_5: number;
    pm10: number;
    co: number;
    no2: number;
    o3: number;
    so2: number;
  };
  hourlyTrend: {
    time: string;
    aqi: number;
    pm2_5: number;
    pm10: number;
    o3: number;
  }[];
  fetchedAt: string;
  cached: boolean;
}

export interface WeatherAlertItem {
  id: string;
  title: string;
  event: string;
  severity: 'Extreme' | 'Severe' | 'Moderate' | 'Minor';
  source: 'official_nws' | 'forecast_advisory';
  sourceLabel: string;
  description: string;
  instruction?: string;
  areaDesc: string;
  effective: string;
  expires: string;
}

export interface AlertsResponse {
  alerts: WeatherAlertItem[];
  officialSourceAvailable: boolean;
  officialSourceName: string;
  fetchedAt: string;
  cached: boolean;
}

export interface HistoricalDay {
  date: string;
  tempMax: number;
  tempMin: number;
  tempMean: number;
  precipitationSum: number;
  humidityMean: number;
  windSpeedMax: number;
  weatherCode: number;
  condition: string;
}

export interface HistoricalWeatherResponse {
  location: {
    latitude: number;
    longitude: number;
    timezone: string;
  };
  startDate: string;
  endDate: string;
  days: HistoricalDay[];
  fetchedAt: string;
  cached: boolean;
}

export interface ComparisonCityData {
  location: LocationResult;
  current: CurrentWeather;
  daily: DailyForecastItem[];
  airQuality: AirQualityData | null;
}

export interface AppNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: 'alert' | 'advisory' | 'system';
  severity: 'Extreme' | 'Severe' | 'Moderate' | 'Minor' | 'Info';
  locationName: string;
  isRead: boolean;
  createdAt: string;
}

export interface RadarFrame {
  time: number;
  path: string;
}

export interface RadarMetadata {
  host: string;
  radarPast: RadarFrame[];
  radarNowcast: RadarFrame[];
  satelliteInfrared: RadarFrame[];
  generated: number;
}

export interface MapGridPoint {
  latitude: number;
  longitude: number;
  temperature: number;
  windSpeed: number;
  windDirection: number;
  cloudCover: number;
  precipitation: number;
  weatherCode: number;
}

export interface AiDailySummary {
  summary: string;
  highlights: string[];
  risks: {
    level: 'Low' | 'Moderate' | 'High';
    title: string;
    detail: string;
  }[];
  uncertaintyNote: string;
  generatedAt: string;
}

export interface AiActivityRecommendation {
  activity: string;
  suitability: 'Optimal' | 'Good' | 'Caution' | 'Not Recommended';
  bestTimeWindow: string;
  guidance: string;
}

export interface AiRecommendationsResponse {
  overallTone: string;
  umbrellaNeeded: boolean;
  clothingSuggestion: string;
  recommendations: AiActivityRecommendation[];
  generatedAt: string;
}

export interface AiTravelInsight {
  destination: string;
  travelDate: string;
  withinForecastRange: boolean;
  forecastWindowNote: string;
  expectedConditions: string;
  expectedTempRange: string;
  rainOutlook: string;
  preparationTips: string[];
  generatedAt: string;
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  locationContext?: string;
}
