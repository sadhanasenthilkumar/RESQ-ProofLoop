import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  fetchEstimatedRoute,
  fetchNearbyRescueFacilities,
  fetchOpenMeteoWeather,
  geocodeLocation,
} from './src/server/externalApis.ts';
import {
  getChennaiFloodIntelligence,
  getNilgirisLandslideIntelligence,
} from './src/server/hazardApis.ts';
import {
  buildDeterministicAgentsReport,
  runCooperatingAiAgentsWithGemini,
  validateAndSanitizeAgentsInput,
} from './src/server/resqAgents.ts';
import { CHENNAI_CENTER, NILGIRIS_CENTER } from './src/shared/tamilNaduData.ts';
import {
  sanitizePlainText,
  validateCoordinates,
  validateSearchQuery,
} from './src/shared/validation.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function safeUpstreamError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const msg = err.message;
  // Preserve explicit user-safe upstream/validation messages without exposing stack traces or filesystem paths
  if (
    /returned HTTP \d+|timed out|not configured|at least 2 characters|Invalid|No drivable|rate-limited|missing current/i.test(
      msg
    )
  ) {
    return sanitizePlainText(msg, 220);
  }
  return fallback;
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
    next();
  });

  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'RESQ ProofLoop API',
      timestamp: new Date().toISOString(),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()),
    });
  });

  app.get('/api/weather/geocode', async (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q : '';
    const check = validateSearchQuery(query);
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }

    try {
      const data = await geocodeLocation(check.sanitized);
      res.json(data);
    } catch (err) {
      res.status(502).json({ error: safeUpstreamError(err, 'Geocoding lookup failed.') });
    }
  });

  app.get('/api/weather/forecast', async (req, res) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    const name = typeof req.query.name === 'string' ? sanitizePlainText(req.query.name, 120) : '';

    if (!validateCoordinates(lat, lon)) {
      res.status(400).json({ error: 'Valid numeric lat and lon query parameters are required.' });
      return;
    }

    try {
      const report = await fetchOpenMeteoWeather(lat, lon, name);
      res.json(report);
    } catch (err) {
      res.status(502).json({ error: safeUpstreamError(err, 'Weather forecast lookup failed.') });
    }
  });

  app.get('/api/resq/chennai-flood', async (req, res) => {
    const lat =
      req.query.lat !== undefined ? Number(req.query.lat) : CHENNAI_CENTER.latitude;
    const lon =
      req.query.lon !== undefined ? Number(req.query.lon) : CHENNAI_CENTER.longitude;

    if (!validateCoordinates(lat, lon)) {
      res.status(400).json({ error: 'Valid numeric lat and lon query parameters are required.' });
      return;
    }

    try {
      const payload = await getChennaiFloodIntelligence(lat, lon);
      res.json(payload);
    } catch (err) {
      res.status(502).json({
        error: safeUpstreamError(err, 'Chennai Flood intelligence query failed.'),
      });
    }
  });

  app.get('/api/resq/nilgiris-landslide', async (req, res) => {
    const lat =
      req.query.lat !== undefined ? Number(req.query.lat) : NILGIRIS_CENTER.latitude;
    const lon =
      req.query.lon !== undefined ? Number(req.query.lon) : NILGIRIS_CENTER.longitude;

    if (!validateCoordinates(lat, lon)) {
      res.status(400).json({ error: 'Valid numeric lat and lon query parameters are required.' });
      return;
    }

    try {
      const payload = await getNilgirisLandslideIntelligence(lat, lon);
      res.json(payload);
    } catch (err) {
      res.status(502).json({
        error: safeUpstreamError(err, 'Nilgiris Landslide intelligence query failed.'),
      });
    }
  });

  app.get('/api/resq/infrastructure', async (req, res) => {
    const region = req.query.region === 'nilgiris' ? 'nilgiris' : 'chennai';
    const defaultLat = region === 'nilgiris' ? 11.379 : 13.025;
    const defaultLon = region === 'nilgiris' ? 76.742 : 80.228;
    const defaultLabel =
      region === 'nilgiris' ? 'The Nilgiris Priority Sectors' : 'Chennai Flood Basins';
    const defaultRadius = region === 'nilgiris' ? 12000 : 10000;

    const lat = req.query.lat !== undefined ? Number(req.query.lat) : defaultLat;
    const lon = req.query.lon !== undefined ? Number(req.query.lon) : defaultLon;
    const rawRadius = req.query.radius !== undefined ? Number(req.query.radius) : defaultRadius;
    const radius = Number.isFinite(rawRadius)
      ? Math.max(500, Math.min(15000, Math.round(rawRadius)))
      : defaultRadius;
    const label =
      typeof req.query.label === 'string' && req.query.label.trim()
        ? sanitizePlainText(req.query.label, 120)
        : defaultLabel;

    if (!validateCoordinates(lat, lon)) {
      res.status(400).json({ error: 'Valid numeric lat and lon query parameters are required.' });
      return;
    }

    try {
      const data = await fetchNearbyRescueFacilities(lat, lon, radius, label);
      res.json(data);
    } catch (err) {
      res.status(502).json({
        error: safeUpstreamError(err, 'OpenStreetMap facility query failed.'),
      });
    }
  });

  app.get('/api/rescue/route', async (req, res) => {
    const fromLat = Number(req.query.fromLat);
    const fromLon = Number(req.query.fromLon);
    const toLat = Number(req.query.toLat);
    const toLon = Number(req.query.toLon);

    if (!validateCoordinates(fromLat, fromLon) || !validateCoordinates(toLat, toLon)) {
      res.status(400).json({ error: 'Valid origin and destination coordinates are required.' });
      return;
    }

    try {
      const data = await fetchEstimatedRoute(fromLat, fromLon, toLat, toLon);
      res.json(data);
    } catch (err) {
      res.status(502).json({
        error: safeUpstreamError(err, 'Estimated route calculation failed.'),
      });
    }
  });

  app.post('/api/resq/agents', async (req, res) => {
    const validated = validateAndSanitizeAgentsInput(req.body);
    if (!validated.valid) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const mode =
      req.body && typeof req.body === 'object' && (req.body as { mode?: unknown }).mode === 'gemini'
        ? 'gemini'
        : 'deterministic';

    if (mode !== 'gemini') {
      res.json(buildDeterministicAgentsReport(validated.input));
      return;
    }

    try {
      const report = await runCooperatingAiAgentsWithGemini(validated.input);
      res.json(report);
    } catch (err) {
      const message = safeUpstreamError(err, 'Cooperating Gemini Agents failed.');
      const status = message.includes('not configured') ? 503 : 502;
      res.status(status).json({ error: message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`RESQ ProofLoop server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start RESQ ProofLoop server:', err);
  process.exit(1);
});
