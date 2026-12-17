const fs = require("fs");
const os = require("os");
const path = require("path");

const DATA_DIR = path.resolve(__dirname, "..", "data");
const BUNDLED_STORE_PATH = path.join(DATA_DIR, "weather-store.json");
const IS_VERCEL = Boolean(process.env.VERCEL);
const STORE_PATH = IS_VERCEL ? path.join(os.tmpdir(), "weather-store.json") : BUNDLED_STORE_PATH;
const MAX_HISTORY_PER_LOCATION = 48;
const MAX_INGESTION_LOGS = 20;

function createEmptyStore() {
  return {
    meta: {
      schemaVersion: 1,
      updatedAt: null,
      totalRuns: 0,
      sources: [
        "Open-Meteo Forecast API (기상·예보)",
        "Open-Meteo Air Quality API (미세먼지·오존·AQI)",
        "USGS Earthquake Hazards Program (동아시아 지진)",
        "NASA EONET v3 (글로벌 자연재난)",
      ],
    },
    locations: {},
    earthquakes: {
      updatedAt: null,
      items: [],
    },
    naturalEvents: {
      updatedAt: null,
      items: [],
    },
    ingestionLog: [],
  };
}

function readStore() {
  try {
    const targetPath = fs.existsSync(STORE_PATH)
      ? STORE_PATH
      : IS_VERCEL && fs.existsSync(BUNDLED_STORE_PATH)
        ? BUNDLED_STORE_PATH
        : null;
    if (!targetPath) {
      return createEmptyStore();
    }
    const raw = fs.readFileSync(targetPath, "utf8");
    const parsed = JSON.parse(raw);
    return {
      ...createEmptyStore(),
      ...parsed,
      meta: {
        ...createEmptyStore().meta,
        ...(parsed.meta || {}),
      },
      locations: parsed.locations || {},
      earthquakes: parsed.earthquakes || { updatedAt: null, items: [] },
      naturalEvents: parsed.naturalEvents || { updatedAt: null, items: [] },
      ingestionLog: Array.isArray(parsed.ingestionLog) ? parsed.ingestionLog : [],
    };
  } catch {
    return createEmptyStore();
  }
}

function writeStore(store) {
  fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true });
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), "utf8");
  fs.renameSync(tmpPath, STORE_PATH);
}

function makeLocationKey(lat, lon, explicitKey) {
  if (explicitKey) return explicitKey;
  return `geo_${Number(lat).toFixed(2)}_${Number(lon).toFixed(2)}`;
}

function findMatchingLocation(store, lat, lon, toleranceDeg = 0.05) {
  const entries = Object.values(store.locations || {});
  return (
    entries.find(
      (loc) =>
        Math.abs(Number(loc.lat) - Number(lat)) <= toleranceDeg &&
        Math.abs(Number(loc.lon) - Number(lon)) <= toleranceDeg
    ) || null
  );
}

function upsertLocationRecord(store, payload) {
  const key = makeLocationKey(payload.lat, payload.lon, payload.key);
  const existing = store.locations[key] || {};
  const prevHistory = Array.isArray(existing.history) ? existing.history : [];

  const cur = payload.weather?.current || {};
  const aq = payload.air?.current || {};
  const observationTime = cur.time || payload.updatedAt;

  const snapshot = {
    capturedAt: payload.updatedAt,
    observationTime,
    tempC: typeof cur.temperature_2m === "number" ? Number(cur.temperature_2m.toFixed(1)) : null,
    feelsLikeC: typeof cur.apparent_temperature === "number" ? Number(cur.apparent_temperature.toFixed(1)) : null,
    humidity: typeof cur.relative_humidity_2m === "number" ? Math.round(cur.relative_humidity_2m) : null,
    windMs: typeof cur.wind_speed_10m === "number" ? Number(cur.wind_speed_10m.toFixed(1)) : null,
    weatherCode: typeof cur.weather_code === "number" ? cur.weather_code : null,
    pm10: typeof aq.pm10 === "number" ? Number(aq.pm10.toFixed(1)) : null,
    pm25: typeof aq.pm2_5 === "number" ? Number(aq.pm2_5.toFixed(1)) : null,
    usAqi: typeof aq.us_aqi === "number" ? Math.round(aq.us_aqi) : null,
  };

  // Avoid duplicate consecutive snapshots for the same observation timestamp and temperature
  const last = prevHistory[0];
  const isDuplicate =
    last &&
    last.observationTime === snapshot.observationTime &&
    last.tempC === snapshot.tempC &&
    last.pm25 === snapshot.pm25;

  const nextHistory = isDuplicate ? prevHistory : [snapshot, ...prevHistory].slice(0, MAX_HISTORY_PER_LOCATION);

  store.locations[key] = {
    key,
    name: payload.name || existing.name || "알 수 없는 위치",
    sub: payload.sub || existing.sub || "",
    lat: Number(payload.lat),
    lon: Number(payload.lon),
    sourceLabel: payload.sourceLabel || existing.sourceLabel || "백엔드 적재 데이터",
    updatedAt: payload.updatedAt,
    weather: payload.weather,
    air: payload.air || null,
    history: nextHistory,
  };

  return store.locations[key];
}

function appendIngestionLog(store, entry) {
  store.ingestionLog = [entry, ...(store.ingestionLog || [])].slice(0, MAX_INGESTION_LOGS);
}

module.exports = {
  STORE_PATH,
  readStore,
  writeStore,
  makeLocationKey,
  findMatchingLocation,
  upsertLocationRecord,
  appendIngestionLog,
};
