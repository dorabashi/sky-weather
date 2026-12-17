const http = require("http");
const fs = require("fs");
const path = require("path");
const { searchCities } = require("./sources");
const { readStore, findMatchingLocation } = require("./store");
const { ingestSingleLocation, runBatchIngestion } = require("./ingest");

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "127.0.0.1";
const ROOT_DIR = path.resolve(__dirname, "..");
const CACHE_TTL_MS = 10 * 60 * 1000;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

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

function serveStatic(reqUrl, res) {
  let reqPath = reqUrl.pathname === "/" ? "/index.html" : decodeURIComponent(reqUrl.pathname);
  // Prevent serving backend source files directly as static assets
  if (reqPath.startsWith("/backend/") || reqPath.startsWith("/.git")) {
    sendJson(res, 404, { error: "Not found" });
    return;
  }

  const resolved = path.resolve(ROOT_DIR, `.${reqPath}`);
  if (!resolved.startsWith(`${ROOT_DIR}${path.sep}`) && resolved !== path.join(ROOT_DIR, "index.html")) {
    sendJson(res, 403, { error: "Forbidden" });
    return;
  }

  fs.stat(resolved, (err, stats) => {
    if (err || !stats.isFile()) {
      sendJson(res, 404, { error: "File not found" });
      return;
    }
    const ext = path.extname(resolved).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
    });
    fs.createReadStream(resolved).pipe(res);
  });
}

async function handleApi(req, reqUrl, res) {
  if (req.method === "GET" && reqUrl.pathname === "/api/health") {
    const store = readStore();
    sendJson(res, 200, {
      ok: true,
      mode: "node-backend",
      updatedAt: store.meta.updatedAt,
      totalRuns: store.meta.totalRuns || 0,
      locationCount: Object.keys(store.locations || {}).length,
      earthquakeCount: store.earthquakes?.items?.length || 0,
      eventCount: store.naturalEvents?.items?.length || 0,
      sources: store.meta.sources || [],
    });
    return;
  }

  if (req.method === "GET" && reqUrl.pathname === "/api/store") {
    const store = readStore();
    sendJson(res, 200, {
      mode: "node-backend",
      meta: store.meta,
      locationsSummary: buildLocationsSummary(store),
      earthquakes: store.earthquakes,
      naturalEvents: store.naturalEvents,
      ingestionLog: store.ingestionLog || [],
    });
    return;
  }

  if (req.method === "GET" && reqUrl.pathname === "/api/weather") {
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
      // Update sourceLabel/name if user requested via GPS with fresher subtext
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
    return;
  }

  if (req.method === "GET" && reqUrl.pathname === "/api/search") {
    const q = (reqUrl.searchParams.get("q") || "").trim();
    if (!q) {
      sendJson(res, 200, { results: [] });
      return;
    }
    const results = await searchCities(q);
    sendJson(res, 200, { results });
    return;
  }

  if (req.method === "POST" && reqUrl.pathname === "/api/ingest") {
    const store = await runBatchIngestion("manual-api-trigger");
    sendJson(res, 200, {
      ok: true,
      mode: "node-backend",
      meta: store.meta,
      locationsSummary: buildLocationsSummary(store),
      earthquakes: store.earthquakes,
      naturalEvents: store.naturalEvents,
      ingestionLog: store.ingestionLog || [],
    });
    return;
  }

  sendJson(res, 404, { error: "API endpoint not found" });
}

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url, `http://${req.headers.host || `${HOST}:${PORT}`}`);
    if (reqUrl.pathname.startsWith("/api/")) {
      await handleApi(req, reqUrl, res);
      return;
    }
    serveStatic(reqUrl, res);
  } catch (err) {
    sendJson(res, 500, { error: err.message || "Internal server error" });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`SkyWeather backend running at http://${HOST}:${PORT}/`);
});
