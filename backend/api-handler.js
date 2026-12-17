const { searchCities } = require("./sources");
const { readStore, findMatchingLocation } = require("./store");
const { ingestSingleLocation, runBatchIngestion } = require("./ingest");

const CACHE_TTL_MS = 10 * 60 * 1000;

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function buildLocationsSummary(store) {
  return Object.values(store.locations || {}).map((loc) => ({
    key: loc.key,
    name: loc.name,
    sub: loc.sub,
    lat: loc.lat,
    lon: loc.lon,
    sourceLabel: loc.sourceLabel,
    updatedAt: loc.updatedAt,
    tempC: loc.weather?.current?.temperature_2m ?? null,
    weatherCode: loc.weather?.current?.weather_code ?? null,
    isDay: loc.weather?.current?.is_day ?? 1,
    pm25: loc.air?.current?.pm2_5 ?? null,
    usAqi: loc.air?.current?.us_aqi ?? null,
    historyCount: Array.isArray(loc.history) ? loc.history.length : 0,
  }));
}

function buildDashboardPayload(store, record, fromCache) {
  return {
    mode: "node-backend",
    fromCache,
    location: {
      key: record.key,
      name: record.name,
      sub: record.sub,
      lat: record.lat,
      lon: record.lon,
      sourceLabel: record.sourceLabel,
      updatedAt: record.updatedAt,
    },
    weather: record.weather,
    air: record.air,
    history: record.history || [],
    earthquakes: store.earthquakes,
    naturalEvents: store.naturalEvents,
    meta: store.meta,
    locationsSummary: buildLocationsSummary(store),
    ingestionLog: store.ingestionLog || [],
  };
}

function parseReqUrl(req) {
  return new URL(req.url, `http://${req.headers.host || "localhost"}`);
}

async function handleHealth(req, res) {
  if (req.method !== "GET") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }
  const store = readStore();
  sendJson(res, 200, {
    ok: true,
    mode: process.env.VERCEL ? "vercel-serverless" : "node-backend",
    updatedAt: store.meta.updatedAt,
    totalRuns: store.meta.totalRuns || 0,
    locationCount: Object.keys(store.locations || {}).length,
    earthquakeCount: store.earthquakes?.items?.length || 0,
    eventCount: store.naturalEvents?.items?.length || 0,
    sources: store.meta.sources || [],
  });
}

async function handleStore(req, res) {
  if (req.method !== "GET") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }
  const store = readStore();
  sendJson(res, 200, {
    mode: process.env.VERCEL ? "vercel-serverless" : "node-backend",
    meta: store.meta,
    locationsSummary: buildLocationsSummary(store),
    earthquakes: store.earthquakes,
    naturalEvents: store.naturalEvents,
    ingestionLog: store.ingestionLog || [],
  });
}

async function handleWeather(req, res) {
  if (req.method !== "GET") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }
  const reqUrl = parseReqUrl(req);
  const lat = Number(reqUrl.searchParams.get("lat"));
  const lon = Number(reqUrl.searchParams.get("lon"));
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    sendJson(res, 400, { error: "Valid lat and lon query parameters are required." });
    return;
  }

  const forceRefresh = reqUrl.searchParams.get("refresh") === "1";
  const resolveAddress = reqUrl.searchParams.get("resolveAddress") === "1";
  const name = reqUrl.searchParams.get("name") || undefined;
  const sub = reqUrl.searchParams.get("sub") || undefined;
  const sourceLabel = reqUrl.searchParams.get("sourceLabel") || undefined;

  const store = readStore();
  const existing = findMatchingLocation(store, lat, lon, 0.04);
  const isFresh =
    existing &&
    existing.updatedAt &&
    Date.now() - Date.parse(existing.updatedAt) < CACHE_TTL_MS &&
    (store.earthquakes?.items?.length || 0) > 0;

  if (existing && isFresh && !forceRefresh) {
    sendJson(res, 200, buildDashboardPayload(store, existing, true));
    return;
  }

  const { store: updatedStore, record } = await ingestSingleLocation({
    key: existing?.key,
    lat,
    lon,
    name: name || existing?.name,
    sub: sub || existing?.sub,
    sourceLabel: sourceLabel || existing?.sourceLabel || "백엔드 실시간 적재",
    resolveAddress: resolveAddress && !existing?.name,
    refreshGlobalFeeds: !isFresh || forceRefresh,
    trigger: forceRefresh ? "manual-location-refresh" : "location-miss-ingest",
  });

  sendJson(res, 200, buildDashboardPayload(updatedStore, record, false));
}

async function handleSearch(req, res) {
  if (req.method !== "GET") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }
  const reqUrl = parseReqUrl(req);
  const q = (reqUrl.searchParams.get("q") || "").trim();
  if (!q) {
    sendJson(res, 200, { results: [] });
    return;
  }
  const results = await searchCities(q);
  sendJson(res, 200, { results });
}

async function handleIngest(req, res) {
  if (req.method !== "POST" && req.method !== "GET") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }
  const store = await runBatchIngestion("manual-api-trigger");
  sendJson(res, 200, {
    ok: true,
    mode: process.env.VERCEL ? "vercel-serverless" : "node-backend",
    meta: store.meta,
    locationsSummary: buildLocationsSummary(store),
    earthquakes: store.earthquakes,
    naturalEvents: store.naturalEvents,
    ingestionLog: store.ingestionLog || [],
  });
}

function withErrorBoundary(handler) {
  return async (req, res) => {
    try {
      await handler(req, res);
    } catch (err) {
      sendJson(res, 500, { error: err.message || "Internal server error" });
    }
  };
}

module.exports = {
  sendJson,
  handleHealth: withErrorBoundary(handleHealth),
  handleStore: withErrorBoundary(handleStore),
  handleWeather: withErrorBoundary(handleWeather),
  handleSearch: withErrorBoundary(handleSearch),
  handleIngest: withErrorBoundary(handleIngest),
};
