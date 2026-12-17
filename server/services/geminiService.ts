import { GoogleGenAI } from '@google/genai';
import type {
  AiDailySummary,
  AiRecommendationsResponse,
  AiTravelInsight,
  AirQualityData,
  WeatherBundle,
} from '../../client/src/types/weather.ts';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function buildCompactWeatherContext(
  weather: WeatherBundle,
  aqi: AirQualityData | null,
): string {
  return JSON.stringify({
    location: weather.location,
    dataFetchedAt: weather.meta.fetchedAt,
    observedCurrent: weather.current,
    next12HoursForecast: weather.hourly.slice(0, 12).map((h) => ({
      time: h.time,
      tempC: h.temperature,
      feelsLikeC: h.feelsLike,
      condition: h.condition,
      rainProbPct: h.rainProbability,
      precipMm: h.precipitation,
      windKmh: h.windSpeed,
      humidityPct: h.humidity,
      uvIndex: h.uvIndex,
    })),
    next7DaysForecast: weather.daily.slice(0, 7).map((d) => ({
      date: d.date,
      condition: d.condition,
      maxC: d.tempMax,
      minC: d.tempMin,
      rainProbPct: d.rainProbability,
      precipMm: d.precipitationSum,
      windMaxKmh: d.windSpeedMax,
      uvMax: d.uvIndexMax,
      sunrise: d.sunrise,
      sunset: d.sunset,
    })),
    airQuality: aqi
      ? {
          standard: aqi.standard,
          aqi: aqi.aqi,
          category: aqi.category,
          pollutantsUgM3: aqi.pollutants,
        }
      : 'Unavailable',
  });
}

export async function generateWeatherChatReply(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  primaryWeather: WeatherBundle;
  primaryAqi: AirQualityData | null;
  compareWeather?: Array<{ weather: WeatherBundle; aqi: AirQualityData | null }>;
  preferredTempUnit: 'celsius' | 'fahrenheit';
}): Promise<string> {
  const ai = getAiClient();

  const contextBlocks = [
    `PRIMARY LOCATION DATA:\n${buildCompactWeatherContext(params.primaryWeather, params.primaryAqi)}`,
  ];

  if (params.compareWeather && params.compareWeather.length > 0) {
    params.compareWeather.forEach((c, idx) => {
      contextBlocks.push(
        `COMPARISON LOCATION ${idx + 1} DATA:\n${buildCompactWeatherContext(c.weather, c.aqi)}`,
      );
    });
  }

  const systemInstruction = [
    'You are the Weather Intelligence AI Assistant.',
    'STRICT GROUNDING RULES:',
    '1. Answer ONLY using the real meteorological and air quality data provided below. Never invent or hallucinate weather numbers, storms, or dates.',
    '2. Always explicitly name the location and the forecast period or observation time you are referring to.',
    '3. Clearly distinguish confirmed current observations (observedCurrent) from forecast predictions (next12HoursForecast / next7DaysForecast).',
    '4. Include brief uncertainty qualifiers for forecasts (especially beyond 48 hours or rain probability percentages).',
    '5. Never claim to replace official emergency authorities.',
    `6. Present temperatures primarily in ${params.preferredTempUnit === 'fahrenheit' ? 'Fahrenheit (°F) (converting accurately from °C)' : 'Celsius (°C)'}.`,
    '7. Be concise, clear, helpful, and structured in plain language.',
    '',
    contextBlocks.join('\n\n'),
  ].join('\n');

  const historyText = params.history
    .slice(-8)
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
    .join('\n');

  const fullPrompt = historyText
    ? `${historyText}\nUser: ${params.message}`
    : params.message;

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input: fullPrompt,
    system_instruction: systemInstruction,
    generation_config: { thinking_level: 'low' },
    store: false,
  });

  return interaction.output_text?.trim() || 'Unable to generate a weather response right now.';
}

export async function generateDailySummary(
  weather: WeatherBundle,
  aqi: AirQualityData | null,
): Promise<AiDailySummary> {
  const ai = getAiClient();

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input: `Generate a smart daily weather summary and risk analysis for ${weather.location.name}, ${weather.location.country} using this real weather data:\n${buildCompactWeatherContext(weather, aqi)}`,
    system_instruction:
      'Use ONLY the supplied weather and US EPA AQI data. Distinguish current observations from upcoming forecasts. State uncertainty where rain probability or later hours vary. Remind users this analysis does not replace official emergency warnings.',
    generation_config: { thinking_level: 'low' },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          summary: { type: 'string' },
          highlights: {
            type: 'array',
            items: { type: 'string' },
          },
          risks: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                level: { type: 'string', enum: ['Low', 'Moderate', 'High'] },
                title: { type: 'string' },
                detail: { type: 'string' },
              },
              required: ['level', 'title', 'detail'],
            },
          },
          uncertaintyNote: { type: 'string' },
        },
        required: ['summary', 'highlights', 'risks', 'uncertaintyNote'],
      },
    },
  });

  const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as Omit<
    AiDailySummary,
    'generatedAt'
  >;

  return {
    summary: parsed.summary || 'Weather summary unavailable.',
    highlights: Array.isArray(parsed.highlights) ? parsed.highlights : [],
    risks: Array.isArray(parsed.risks) ? parsed.risks : [],
    uncertaintyNote:
      parsed.uncertaintyNote ||
      'Forecast predictions carry inherent uncertainty and do not replace official safety warnings.',
    generatedAt: new Date().toISOString(),
  };
}

export async function generateActivityRecommendations(
  weather: WeatherBundle,
  aqi: AirQualityData | null,
): Promise<AiRecommendationsResponse> {
  const ai = getAiClient();

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input: `Provide practical outdoor activity, commuting, umbrella, and clothing recommendations for ${weather.location.name} based strictly on:\n${buildCompactWeatherContext(weather, aqi)}`,
    system_instruction:
      'Use ONLY the real weather and AQI figures provided. Cover Walking, Cycling, Outdoor Exercise, and Commuting & Travel. Specify exact time windows from the hourly forecast.',
    generation_config: { thinking_level: 'low' },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          overallTone: { type: 'string' },
          umbrellaNeeded: { type: 'boolean' },
          clothingSuggestion: { type: 'string' },
          recommendations: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                activity: { type: 'string' },
                suitability: {
                  type: 'string',
                  enum: ['Optimal', 'Good', 'Caution', 'Not Recommended'],
                },
                bestTimeWindow: { type: 'string' },
                guidance: { type: 'string' },
              },
              required: ['activity', 'suitability', 'bestTimeWindow', 'guidance'],
            },
          },
        },
        required: ['overallTone', 'umbrellaNeeded', 'clothingSuggestion', 'recommendations'],
      },
    },
  });

  const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as Omit<
    AiRecommendationsResponse,
    'generatedAt'
  >;

  return {
    overallTone: parsed.overallTone || '',
    umbrellaNeeded: Boolean(parsed.umbrellaNeeded),
    clothingSuggestion: parsed.clothingSuggestion || '',
    recommendations: Array.isArray(parsed.recommendations) ? parsed.recommendations : [],
    generatedAt: new Date().toISOString(),
  };
}

export async function generateTravelInsights(params: {
  destination: string;
  travelDate: string;
  weather: WeatherBundle | null;
}): Promise<AiTravelInsight> {
  const ai = getAiClient();

  const matchingDay = params.weather?.daily.find((d) => d.date === params.travelDate) ?? null;
  const withinForecastRange = Boolean(matchingDay);

  const forecastScopeText = withinForecastRange && matchingDay
    ? `FORECAST DATA FOR ${params.destination} ON ${params.travelDate}:\n${JSON.stringify(matchingDay)}`
    : `NO FORECAST COVERAGE: The requested date ${params.travelDate} is outside the available 16-day forecast window (${params.weather?.daily[0]?.date ?? 'today'} to ${params.weather?.daily[params.weather.daily.length - 1]?.date ?? '+16d'}). Do NOT invent a forecast for ${params.travelDate}. Clearly state that extended forecast data is unavailable for that date and give general preparation advice while referencing only the nearest available outlook if helpful.`;

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input: `Prepare travel weather insights for ${params.destination} on ${params.travelDate}.\n${forecastScopeText}`,
    system_instruction:
      'Never invent temperatures or rain forecasts for dates beyond the available forecast window. Explicitly report forecast limitations when withinForecastRange is false.',
    generation_config: { thinking_level: 'low' },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          forecastWindowNote: { type: 'string' },
          expectedConditions: { type: 'string' },
          expectedTempRange: { type: 'string' },
          rainOutlook: { type: 'string' },
          preparationTips: {
            type: 'array',
            items: { type: 'string' },
          },
        },
        required: [
          'forecastWindowNote',
          'expectedConditions',
          'expectedTempRange',
          'rainOutlook',
          'preparationTips',
        ],
      },
    },
  });

  const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as {
    forecastWindowNote?: string;
    expectedConditions?: string;
    expectedTempRange?: string;
    rainOutlook?: string;
    preparationTips?: string[];
  };

  return {
    destination: params.destination,
    travelDate: params.travelDate,
    withinForecastRange,
    forecastWindowNote:
      parsed.forecastWindowNote ||
      (withinForecastRange
        ? `Covered by live ${params.weather?.daily.length ?? 16}-day forecast window.`
        : 'Date falls outside the available 16-day meteorological forecast window.'),
    expectedConditions: parsed.expectedConditions || 'Unavailable outside forecast range',
    expectedTempRange: parsed.expectedTempRange || 'N/A',
    rainOutlook: parsed.rainOutlook || 'N/A',
    preparationTips: Array.isArray(parsed.preparationTips) ? parsed.preparationTips : [],
    generatedAt: new Date().toISOString(),
  };
}
