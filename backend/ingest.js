const {
  PRESET_CITIES,
  fetchWeather,
  fetchAirQuality,
  fetchUsgsEarthquakes,
  fetchNasaNaturalEvents,
  reverseGeocode,
} = require("./sources");
const {
  readStore,
  writeStore,
  upsertLocationRecord,
  appendIngestionLog,
} = require("./store");

async function ingestSingleLocation({
  key,
  lat,
  lon,
  name,
  sub,
  sourceLabel = "백엔드 실시간 수집",
  resolveAddress = false,
  refreshGlobalFeeds = true,
  trigger = "api-request",
}) {
  const store = readStore();
  const nowIso = new Date().toISOString();

  const [weather, air, resolved, earthquakes, naturalEvents] = await Promise.all([
    fetchWeather(lat, lon),
    fetchAirQuality(lat, lon),
    resolveAddress ? reverseGeocode(lat, lon) : Promise.resolve({ name, sub }),
    refreshGlobalFeeds ? fetchUsgsEarthquakes().catch(() => null) : Promise.resolve(null),
    refreshGlobalFeeds ? fetchNasaNaturalEvents().catch(() => null) : Promise.resolve(null),
  ]);

  const record = upsertLocationRecord(store, {
    key,
    lat,
    lon,
    name: resolved?.name || name,
    sub: resolved?.sub || sub,
    sourceLabel,
    updatedAt: nowIso,
    weather,
    air,
  });

  if (Array.isArray(earthquakes)) {
    store.earthquakes = { updatedAt: nowIso, items: earthquakes };
  }
  if (Array.isArray(naturalEvents)) {
    store.naturalEvents = { updatedAt: nowIso, items: naturalEvents };
  }

  store.meta.updatedAt = nowIso;
  store.meta.totalRuns = (store.meta.totalRuns || 0) + 1;

  appendIngestionLog(store, {
    runAt: nowIso,
    trigger,
    target: record.name,
    locationCount: Object.keys(store.locations).length,
    earthquakeCount: store.earthquakes.items.length,
    eventCount: store.naturalEvents.items.length,
    status: "ok",
  });

  writeStore(store);
  return { store, record };
}

async function runBatchIngestion(trigger = "cli-batch") {
  const store = readStore();
  const nowIso = new Date().toISOString();

  // Merge preset cities with any previously saved custom cities (limit custom to 10 recent)
  const existingCustom = Object.values(store.locations || {}).filter(
    (loc) => !PRESET_CITIES.some((p) => p.key === loc.key)
  );
  const targets = [
    ...PRESET_CITIES.map((c) => ({ ...c, sourceLabel: "공식 배치 수집" })),
    ...existingCustom.slice(0, 10).map((c) => ({
      key: c.key,
      lat: c.lat,
      lon: c.lon,
      name: c.name,
      sub: c.sub,
      sourceLabel: c.sourceLabel || "사용자 조회 이력",
    })),
  ];

  const [cityResults, earthquakes, naturalEvents] = await Promise.all([
    Promise.allSettled(
      targets.map(async (target) => {
        const [weather, air] = await Promise.all([
          fetchWeather(target.lat, target.lon),
          fetchAirQuality(target.lat, target.lon),
        ]);
        return { target, weather, air };
      })
    ),
    fetchUsgsEarthquakes().catch(() => null),
    fetchNasaNaturalEvents().catch(() => null),
  ]);

  let successCount = 0;
  for (const res of cityResults) {
    if (res.status === "fulfilled") {
      const { target, weather, air } = res.value;
      upsertLocationRecord(store, {
        key: target.key,
        lat: target.lat,
        lon: target.lon,
        name: target.name,
        sub: target.sub,
        sourceLabel: target.sourceLabel,
        updatedAt: nowIso,
        weather,
        air,
      });
      successCount += 1;
    }
  }

  if (Array.isArray(earthquakes)) {
    store.earthquakes = { updatedAt: nowIso, items: earthquakes };
  }
  if (Array.isArray(naturalEvents)) {
    store.naturalEvents = { updatedAt: nowIso, items: naturalEvents };
  }

  store.meta.updatedAt = nowIso;
  store.meta.totalRuns = (store.meta.totalRuns || 0) + 1;

  appendIngestionLog(store, {
    runAt: nowIso,
    trigger,
    target: `${successCount}/${targets.length}개 지역`,
    locationCount: Object.keys(store.locations).length,
    earthquakeCount: store.earthquakes.items.length,
    eventCount: store.naturalEvents.items.length,
    status: successCount > 0 ? "ok" : "partial",
  });

  writeStore(store);
  return store;
}

if (require.main === module) {
  runBatchIngestion("cli-batch")
    .then((store) => {
      const locs = Object.keys(store.locations).length;
      const eq = store.earthquakes.items.length;
      const ev = store.naturalEvents.items.length;
      console.log(`Ingestion complete: locations=${locs}, earthquakes=${eq}, naturalEvents=${ev}`);
    })
    .catch((err) => {
      console.error("Ingestion failed:", err);
      process.exitCode = 1;
    });
}

module.exports = {
  ingestSingleLocation,
  runBatchIngestion,
};
