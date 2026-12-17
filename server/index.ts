import 'dotenv/config';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { connectMongo, isMongoConnected } from './db.ts';
import {
  addSavedLocation,
  authenticateUser,
  createNotificationForUser,
  createUserAccount,
  deleteSavedLocation,
  getNotificationsForUser,
  getSavedLocationsForUser,
  getUserById,
  markNotificationRead,
  setDefaultSavedLocation,
  signAuthToken,
  updateUserPreferences,
  verifyAuthToken,
} from './services/authService.ts';
import {
  generateActivityRecommendations,
  generateDailySummary,
  generateTravelInsights,
  generateWeatherChatReply,
} from './services/geminiService.ts';
import {
  fetchAirQuality,
  fetchAlerts,
  fetchHistory,
  fetchMapGrid,
  fetchRadarFrames,
  fetchWeatherBundle,
  reverseGeocode,
  searchLocations,
} from './services/weatherService.ts';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const app = express();
app.set('trust proxy', 1);

// Configure CORS using CLIENT_ORIGIN (supports comma-separated origins) + localhost dev origins
const allowedOrigins = (process.env.CLIENT_ORIGIN || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // Allow same-origin / non-browser requests with no Origin header
      if (!origin) {
        callback(null, true);
        return;
      }
      if (allowedOrigins.length === 0) {
        // When CLIENT_ORIGIN is not explicitly restricted, reflect the caller origin for single-origin / preview usage
        callback(null, true);
        return;
      }
      if (allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
  }),
);

app.use(express.json({ limit: '1mb' }));

interface AuthenticatedRequest extends Request {
  authUserId?: string;
}

function extractBearerUserId(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  const verified = verifyAuthToken(token);
  return verified ? verified.userId : null;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const userId = extractBearerUserId(req);
  if (!userId) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  req.authUserId = userId;
  next();
}

function requireMongo(_req: Request, res: Response, next: NextFunction) {
  if (!isMongoConnected()) {
    res.status(503).json({
      error:
        'MongoDB is not connected yet. Add MONGODB_URI to your environment variables (server/.env or Settings > Secrets) to enable accounts and saved data.',
    });
    return;
  }
  next();
}

function parseCoords(req: Request) {
  const schema = z.object({
    lat: z.coerce.number().min(-90).max(90),
    lon: z.coerce.number().min(-180).max(180),
    name: z.string().max(120).optional(),
    region: z.string().max(120).optional(),
    country: z.string().max(120).optional(),
    days: z.coerce.number().int().min(1).max(16).optional(),
  });
  return schema.safeParse(req.query);
}

// ============================================================================
// HEALTH CHECK
// ============================================================================

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    mongodbConnected: isMongoConnected(),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
  });
});

// ============================================================================
// WEATHER APIs
// ============================================================================

app.get('/api/weather/bundle', async (req: Request, res: Response) => {
  const parsed = parseCoords(req);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid latitude or longitude parameters.' });
    return;
  }
  const { lat, lon, name, region, country, days } = parsed.data;
  try {
    const bundle = await fetchWeatherBundle(lat, lon, { name, region, country }, days ?? 7);
    res.json(bundle);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to fetch weather data.',
    });
  }
});

app.get('/api/weather/current', async (req: Request, res: Response) => {
  const parsed = parseCoords(req);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid coordinates.' });
    return;
  }
  try {
    const bundle = await fetchWeatherBundle(parsed.data.lat, parsed.data.lon, parsed.data);
    res.json({ location: bundle.location, current: bundle.current, meta: bundle.meta });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Weather fetch failed.' });
  }
});

app.get('/api/weather/hourly', async (req: Request, res: Response) => {
  const parsed = parseCoords(req);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid coordinates.' });
    return;
  }
  try {
    const bundle = await fetchWeatherBundle(parsed.data.lat, parsed.data.lon, parsed.data);
    res.json({ location: bundle.location, hourly: bundle.hourly, meta: bundle.meta });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Hourly fetch failed.' });
  }
});

app.get('/api/weather/forecast', async (req: Request, res: Response) => {
  const parsed = parseCoords(req);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid coordinates.' });
    return;
  }
  try {
    const bundle = await fetchWeatherBundle(
      parsed.data.lat,
      parsed.data.lon,
      parsed.data,
      parsed.data.days ?? 7,
    );
    res.json({ location: bundle.location, daily: bundle.daily, meta: bundle.meta });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Forecast fetch failed.' });
  }
});

app.get('/api/weather/details', async (req: Request, res: Response) => {
  const parsed = parseCoords(req);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid coordinates.' });
    return;
  }
  try {
    const bundle = await fetchWeatherBundle(parsed.data.lat, parsed.data.lon, parsed.data);
    res.json({ location: bundle.location, details: bundle.current, meta: bundle.meta });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Details fetch failed.' });
  }
});

app.get('/api/weather/air-quality', async (req: Request, res: Response) => {
  const parsed = parseCoords(req);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid coordinates.' });
    return;
  }
  try {
    const aqi = await fetchAirQuality(parsed.data.lat, parsed.data.lon);
    res.json(aqi);
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Air quality fetch failed.' });
  }
});

app.get('/api/weather/history', async (req: Request, res: Response) => {
  const schema = z.object({
    lat: z.coerce.number().min(-90).max(90),
    lon: z.coerce.number().min(-180).max(180),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  });
  const parsed = schema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide valid lat, lon, startDate, and endDate (YYYY-MM-DD).' });
    return;
  }
  try {
    const history = await fetchHistory(
      parsed.data.lat,
      parsed.data.lon,
      parsed.data.startDate,
      parsed.data.endDate,
    );
    res.json(history);
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'History fetch failed.' });
  }
});

app.get('/api/weather/alerts', async (req: Request, res: Response) => {
  const parsed = parseCoords(req);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid coordinates.' });
    return;
  }
  try {
    const alerts = await fetchAlerts(
      parsed.data.lat,
      parsed.data.lon,
      parsed.data.name || 'Selected Location',
    );
    res.json(alerts);
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Alerts fetch failed.' });
  }
});

app.get('/api/weather/radar', async (_req: Request, res: Response) => {
  try {
    const frames = await fetchRadarFrames();
    res.json(frames);
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Radar fetch failed.' });
  }
});

app.get('/api/weather/map-grid', async (req: Request, res: Response) => {
  const schema = z.object({
    north: z.coerce.number().min(-90).max(90),
    south: z.coerce.number().min(-90).max(90),
    east: z.coerce.number().min(-180).max(180),
    west: z.coerce.number().min(-180).max(180),
  });
  const parsed = schema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid bounding box.' });
    return;
  }
  try {
    const points = await fetchMapGrid(
      parsed.data.north,
      parsed.data.south,
      parsed.data.east,
      parsed.data.west,
    );
    res.json({ points });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Grid fetch failed.' });
  }
});

// ============================================================================
// LOCATION APIs
// ============================================================================

app.get('/api/locations/search', async (req: Request, res: Response) => {
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  if (q.trim().length < 2) {
    res.json({ results: [] });
    return;
  }
  try {
    const results = await searchLocations(q);
    res.json({ results });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Location search failed.' });
  }
});

app.get('/api/locations/reverse', async (req: Request, res: Response) => {
  const parsed = parseCoords(req);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid coordinates.' });
    return;
  }
  const resolved = await reverseGeocode(parsed.data.lat, parsed.data.lon);
  res.json(resolved);
});

app.get(
  '/api/locations/saved',
  requireMongo,
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const locations = await getSavedLocationsForUser(req.authUserId!);
    res.json({ locations });
  },
);

app.post(
  '/api/locations/save',
  requireMongo,
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const schema = z.object({
      city: z.string().min(1).max(120),
      region: z.string().max(120).optional(),
      country: z.string().min(1).max(120),
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
      timezone: z.string().max(80).optional(),
      isDefault: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid location payload.' });
      return;
    }
    const saved = await addSavedLocation(req.authUserId!, {
      city: parsed.data.city,
      region: parsed.data.region,
      country: parsed.data.country,
      latitude: parsed.data.latitude,
      longitude: parsed.data.longitude,
      timezone: parsed.data.timezone,
      isDefault: Boolean(parsed.data.isDefault),
    });
    res.status(201).json({ location: saved });
  },
);

app.patch(
  '/api/locations/:id/default',
  requireMongo,
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const locations = await setDefaultSavedLocation(req.authUserId!, String(req.params.id));
      res.json({ locations });
    } catch {
      res.status(404).json({ error: 'Saved location not found.' });
    }
  },
);

app.delete(
  '/api/locations/:id',
  requireMongo,
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const deleted = await deleteSavedLocation(req.authUserId!, String(req.params.id));
    if (!deleted) {
      res.status(404).json({ error: 'Saved location not found.' });
      return;
    }
    res.json({ success: true });
  },
);

app.get('/api/locations/compare', async (req: Request, res: Response) => {
  const rawList = typeof req.query.locations === 'string' ? req.query.locations : '';
  const items = rawList
    .split('|')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .slice(0, 4);

  if (items.length === 0) {
    res.status(400).json({ error: 'Provide at least one location to compare.' });
    return;
  }

  try {
    const comparisons = await Promise.all(
      items.map(async (entry, index) => {
        const [latStr, lonStr, city = `City ${index + 1}`, country = ''] = entry.split(',');
        const lat = Number(latStr);
        const lon = Number(lonStr);
        if (Number.isNaN(lat) || Number.isNaN(lon)) {
          throw new Error('Invalid comparison coordinates.');
        }
        const [bundle, aqi] = await Promise.all([
          fetchWeatherBundle(lat, lon, {
            name: decodeURIComponent(city),
            country: decodeURIComponent(country),
          }),
          fetchAirQuality(lat, lon).catch(() => null),
        ]);
        return {
          location: {
            id: `${lat},${lon}`,
            city: bundle.location.name,
            country: bundle.location.country,
            latitude: bundle.location.latitude,
            longitude: bundle.location.longitude,
            timezone: bundle.location.timezone,
          },
          current: bundle.current,
          daily: bundle.daily,
          airQuality: aqi,
        };
      }),
    );
    res.json({ comparisons });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Comparison failed.' });
  }
});

// ============================================================================
// AI APIs
// ============================================================================

app.post('/api/ai/chat', async (req: Request, res: Response) => {
  const schema = z.object({
    message: z.string().min(1).max(1500),
    history: z
      .array(
        z.object({
          role: z.enum(['user', 'assistant']),
          content: z.string().max(3000),
        }),
      )
      .max(20)
      .optional(),
    location: z.object({
      lat: z.number().min(-90).max(90),
      lon: z.number().min(-180).max(180),
      name: z.string().max(120),
      country: z.string().max(120).optional(),
    }),
    compareLocations: z
      .array(
        z.object({
          lat: z.number().min(-90).max(90),
          lon: z.number().min(-180).max(180),
          name: z.string().max(120),
          country: z.string().max(120).optional(),
        }),
      )
      .max(3)
      .optional(),
    preferredTempUnit: z.enum(['celsius', 'fahrenheit']).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid AI chat request.' });
    return;
  }

  try {
    const [primaryWeather, primaryAqi] = await Promise.all([
      fetchWeatherBundle(parsed.data.location.lat, parsed.data.location.lon, {
        name: parsed.data.location.name,
        country: parsed.data.location.country,
      }),
      fetchAirQuality(parsed.data.location.lat, parsed.data.location.lon).catch(() => null),
    ]);

    const compareWeather = parsed.data.compareLocations
      ? await Promise.all(
          parsed.data.compareLocations.map(async (c) => ({
            weather: await fetchWeatherBundle(c.lat, c.lon, { name: c.name, country: c.country }),
            aqi: await fetchAirQuality(c.lat, c.lon).catch(() => null),
          })),
        )
      : [];

    const reply = await generateWeatherChatReply({
      message: parsed.data.message,
      history: parsed.data.history ?? [],
      primaryWeather,
      primaryAqi,
      compareWeather,
      preferredTempUnit: parsed.data.preferredTempUnit ?? 'celsius',
    });

    res.json({
      reply,
      locationContext: `${primaryWeather.location.name}, ${primaryWeather.location.country}`,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'AI Weather Assistant is temporarily unavailable.',
    });
  }
});

app.post('/api/ai/summary', async (req: Request, res: Response) => {
  const schema = z.object({
    lat: z.number().min(-90).max(90),
    lon: z.number().min(-180).max(180),
    name: z.string().max(120),
    country: z.string().max(120).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid location for summary.' });
    return;
  }

  try {
    const [weather, aqi] = await Promise.all([
      fetchWeatherBundle(parsed.data.lat, parsed.data.lon, {
        name: parsed.data.name,
        country: parsed.data.country,
      }),
      fetchAirQuality(parsed.data.lat, parsed.data.lon).catch(() => null),
    ]);
    const summary = await generateDailySummary(weather, aqi);
    res.json(summary);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to generate AI daily summary.',
    });
  }
});

app.post('/api/ai/recommendations', async (req: Request, res: Response) => {
  const schema = z.object({
    lat: z.number().min(-90).max(90),
    lon: z.number().min(-180).max(180),
    name: z.string().max(120),
    country: z.string().max(120).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid location for recommendations.' });
    return;
  }

  try {
    const [weather, aqi] = await Promise.all([
      fetchWeatherBundle(parsed.data.lat, parsed.data.lon, {
        name: parsed.data.name,
        country: parsed.data.country,
      }),
      fetchAirQuality(parsed.data.lat, parsed.data.lon).catch(() => null),
    ]);
    const result = await generateActivityRecommendations(weather, aqi);
    res.json(result);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to generate recommendations.',
    });
  }
});

app.post('/api/ai/travel', async (req: Request, res: Response) => {
  const schema = z.object({
    destination: z.string().min(2).max(120),
    travelDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide destination name and travelDate (YYYY-MM-DD).' });
    return;
  }

  try {
    const matches = await searchLocations(parsed.data.destination);
    if (matches.length === 0) {
      res.status(404).json({ error: `Could not find destination "${parsed.data.destination}".` });
      return;
    }
    const target = matches[0];
    const weather = await fetchWeatherBundle(
      target.latitude,
      target.longitude,
      { name: target.city, region: target.region, country: target.country },
      16,
    );
    const insights = await generateTravelInsights({
      destination: `${target.city}, ${target.country}`,
      travelDate: parsed.data.travelDate,
      weather,
    });
    res.json(insights);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to generate travel insights.',
    });
  }
});

// ============================================================================
// AUTHENTICATION APIs (MongoDB + Email & Password)
// ============================================================================

app.post('/api/auth/register', requireMongo, async (req: Request, res: Response) => {
  const schema = z.object({
    name: z.string().min(2).max(80),
    email: z.string().email().max(160),
    password: z.string().min(8).max(128),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Please enter a valid name, email address, and password (at least 8 characters).',
    });
    return;
  }

  try {
    const user = await createUserAccount(
      parsed.data.name,
      parsed.data.email,
      parsed.data.password,
    );
    const token = signAuthToken(user.id);
    res.status(201).json({ user, token });
  } catch (err) {
    if (err instanceof Error && err.message === 'EMAIL_EXISTS') {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    res.status(500).json({ error: 'Unable to create account.' });
  }
});

app.post('/api/auth/login', requireMongo, async (req: Request, res: Response) => {
  const schema = z.object({
    email: z.string().email().max(160),
    password: z.string().min(1).max(128),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid email and password.' });
    return;
  }

  const user = await authenticateUser(parsed.data.email, parsed.data.password);
  if (!user) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const token = signAuthToken(user.id);
  res.json({ user, token });
});

app.post('/api/auth/logout', (_req: Request, res: Response) => {
  res.json({ success: true });
});

app.get(
  '/api/auth/me',
  requireMongo,
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const user = await getUserById(req.authUserId!);
    if (!user) {
      res.status(401).json({ error: 'Account not found.' });
      return;
    }
    res.json({ user });
  },
);

app.patch(
  '/api/auth/preferences',
  requireMongo,
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const schema = z.object({
      temperatureUnit: z.enum(['celsius', 'fahrenheit']).optional(),
      windSpeedUnit: z.enum(['kmh', 'mph']).optional(),
      distanceUnit: z.enum(['km', 'miles']).optional(),
      theme: z.enum(['dark', 'light']).optional(),
      autoLocate: z.boolean().optional(),
      defaultLocation: z
        .object({
          city: z.string().max(120),
          country: z.string().max(120),
          latitude: z.number().min(-90).max(90),
          longitude: z.number().min(-180).max(180),
        })
        .nullable()
        .optional(),
      notificationsEnabled: z.boolean().optional(),
      pushEnabled: z.boolean().optional(),
      alertThresholdSeverity: z.enum(['all', 'moderate', 'severe']).optional(),
      language: z.string().max(20).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid preferences update.' });
      return;
    }

    const updated = await updateUserPreferences(req.authUserId!, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    res.json({ user: updated });
  },
);

// ============================================================================
// NOTIFICATION APIs
// ============================================================================

app.get(
  '/api/notifications',
  requireMongo,
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const notifications = await getNotificationsForUser(req.authUserId!);
    res.json({ notifications });
  },
);

app.post(
  '/api/notifications',
  requireMongo,
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const schema = z.object({
      title: z.string().min(1).max(160),
      message: z.string().min(1).max(600),
      type: z.enum(['alert', 'advisory', 'system']),
      severity: z.enum(['Extreme', 'Severe', 'Moderate', 'Minor', 'Info']),
      locationName: z.string().min(1).max(120),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid notification payload.' });
      return;
    }
    const notification = await createNotificationForUser(req.authUserId!, parsed.data);
    res.status(201).json({ notification });
  },
);

app.patch(
  '/api/notifications/:id',
  requireMongo,
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const updated = await markNotificationRead(req.authUserId!, String(req.params.id));
    if (!updated) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    res.json({ notification: updated });
  },
);

app.post(
  '/api/notifications/subscribe',
  requireMongo,
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const updated = await updateUserPreferences(req.authUserId!, {
      pushEnabled: true,
      notificationsEnabled: true,
    });
    res.json({ user: updated });
  },
);

app.delete(
  '/api/notifications/subscribe',
  requireMongo,
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const updated = await updateUserPreferences(req.authUserId!, { pushEnabled: false });
    res.json({ user: updated });
  },
);

// ============================================================================
// CLIENT SERVING (Vite dev middleware in dev, client/dist in production)
// ============================================================================

async function startServer() {
  await connectMongo();

  const clientConfigPath = path.resolve(process.cwd(), 'client/vite.config.ts');
  const clientDistPath = path.resolve(process.cwd(), 'client/dist');
  const rootDistPath = path.resolve(process.cwd(), 'dist');

  if (!IS_PROD && fs.existsSync(clientConfigPath)) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      configFile: clientConfigPath,
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const serveDir = fs.existsSync(clientDistPath) ? clientDistPath : rootDistPath;
    if (fs.existsSync(serveDir)) {
      app.use(express.static(serveDir));
      app.get('*splat', (_req: Request, res: Response) => {
        res.sendFile(path.join(serveDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Weather Intelligence server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
