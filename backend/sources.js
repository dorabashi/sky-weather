/**
 * Keyless official/public data source clients:
 * - Open-Meteo Weather Forecast API (weather, hourly, 7-day daily, UV, sunrise/sunset)
 * - Open-Meteo Air Quality API (PM10, PM2.5, O3, NO2, US/EU AQI)
 * - USGS Earthquake Hazards Program API (East Asia seismic events)
 * - NASA EONET v3 API (global open natural events)
 * - BigDataCloud / OpenStreetMap Nominatim (reverse geocoding & city search)
 */

const PRESET_CITIES = [
  { key: "seoul", lat: 37.5665, lon: 126.978, name: "서울", sub: "대한민국 · 서울특별시" },
  { key: "busan", lat: 35.1796, lon: 129.0756, name: "부산", sub: "대한민국 · 부산광역시" },
  { key: "jeju", lat: 33.4996, lon: 126.5312, name: "제주", sub: "대한민국 · 제주특별자치도" },
  { key: "incheon", lat: 37.4563, lon: 126.7052, name: "인천", sub: "대한민국 · 인천광역시" },
  { key: "tokyo", lat: 35.6762, lon: 139.6503, name: "도쿄", sub: "일본 · 간토" },
  { key: "newyork", lat: 40.7128, lon: -74.006, name: "뉴욕", sub: "미국 · 뉴욕주" },
];

async function fetchJson(url, options = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), options.timeoutMs || 12000);
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "sky-weather-backend/2.0",
        ...(options.headers || {}),
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} from ${new URL(url).hostname}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timeoutId);
  }
}

async function fetchWeather(lat, lon) {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(lat));
  url.searchParams.set("longitude", String(lon));
  url.searchParams.set(
    "current",
    "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,surface_pressure,wind_speed_10m,wind_direction_10m"
  );
  url.searchParams.set("hourly", "temperature_2m,precipitation_probability,weather_code,is_day");
  url.searchParams.set(
    "daily",
    "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max"
  );
  url.searchParams.set("wind_speed_unit", "ms");
  url.searchParams.set("timezone", "auto");
  url.searchParams.set("forecast_days", "7");
  return fetchJson(url.toString());
}

async function fetchAirQuality(lat, lon) {
  const url = new URL("https://air-quality-api.open-meteo.com/v1/air-quality");
  url.searchParams.set("latitude", String(lat));
  url.searchParams.set("longitude", String(lon));
  url.searchParams.set("current", "pm10,pm2_5,ozone,nitrogen_dioxide,us_aqi,european_aqi");
  url.searchParams.set("timezone", "auto");
  return fetchJson(url.toString()).catch(() => null);
}

async function fetchUsgsEarthquakes() {
  const url = new URL("https://earthquake.usgs.gov/fdsnws/event/1/query");
  url.searchParams.set("format", "geojson");
  url.searchParams.set("limit", "8");
  url.searchParams.set("minmagnitude", "2.5");
  url.searchParams.set("minlatitude", "30");
  url.searchParams.set("maxlatitude", "45");
  url.searchParams.set("minlongitude", "120");
  url.searchParams.set("maxlongitude", "145");

  const data = await fetchJson(url.toString());
  const features = Array.isArray(data.features) ? data.features : [];
  return features.map((f) => ({
    id: f.id,
    place: f.properties?.place || "동아시아 해역",
    mag: typeof f.properties?.mag === "number" ? Number(f.properties.mag.toFixed(1)) : null,
    time: f.properties?.time ? new Date(f.properties.time).toISOString() : null,
    url: f.properties?.url || "https://earthquake.usgs.gov/",
    depthKm:
      Array.isArray(f.geometry?.coordinates) && typeof f.geometry.coordinates[2] === "number"
        ? Number(f.geometry.coordinates[2].toFixed(1))
        : null,
    lat: Array.isArray(f.geometry?.coordinates) ? f.geometry.coordinates[1] : null,
    lon: Array.isArray(f.geometry?.coordinates) ? f.geometry.coordinates[0] : null,
  }));
}

async function fetchNasaNaturalEvents() {
  const url = "https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=8";
  const data = await fetchJson(url);
  const events = Array.isArray(data.events) ? data.events : [];
  return events.map((ev) => {
    const latestGeo = Array.isArray(ev.geometry) && ev.geometry.length > 0 ? ev.geometry[ev.geometry.length - 1] : null;
    const category = Array.isArray(ev.categories) && ev.categories.length > 0 ? ev.categories[0].title : "자연현상";
    return {
      id: ev.id,
      title: ev.title || "자연 이벤트",
      category,
      date: latestGeo?.date || null,
      link: ev.link || "https://eonet.gsfc.nasa.gov/",
      coordinates: Array.isArray(latestGeo?.coordinates) ? latestGeo.coordinates : null,
    };
  });
}

async function reverseGeocode(lat, lon) {
  try {
    const data = await fetchJson(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=ko`
    );
    const locality = data.locality || data.city || data.principalSubdivision;
    const regionParts = [data.countryName, data.principalSubdivision, data.city]
      .filter(Boolean)
      .filter((v, idx, arr) => arr.indexOf(v) === idx);
    if (locality) {
      return {
        name: locality,
        sub: regionParts.join(" · ") || "현재 위치",
      };
    }
  } catch {
    // Fall through to Nominatim
  }

  try {
    const data = await fetchJson(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&accept-language=ko`
    );
    const addr = data.address || {};
    const name =
      addr.borough || addr.suburb || addr.city || addr.town || addr.county || addr.state || "현재 위치";
    const sub = [addr.country, addr.state, addr.city].filter(Boolean).join(" · ") || "현재 위치";
    return { name, sub };
  } catch {
    return {
      name: "현재 위치",
      sub: `위도 ${Number(lat).toFixed(3)}, 경도 ${Number(lon).toFixed(3)}`,
    };
  }
}

async function searchCities(query) {
  const openMeteoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    query
  )}&count=6&language=ko&format=json`;
  try {
    const data = await fetchJson(openMeteoUrl);
    if (Array.isArray(data.results) && data.results.length > 0) {
      return data.results.map((city) => ({
        name: city.name,
        latitude: city.latitude,
        longitude: city.longitude,
        sub: [city.country, city.admin1].filter(Boolean).join(" · "),
      }));
    }
  } catch {
    // Fall through to Nominatim
  }

  const nomUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
    query
  )}&format=jsonv2&accept-language=ko&addressdetails=1&limit=5`;
  const nomData = await fetchJson(nomUrl);
  return (Array.isArray(nomData) ? nomData : []).map((item) => {
    const addr = item.address || {};
    const admin = addr.state || addr.province || addr.city || addr.county || "";
    const sub = [addr.country, admin]
      .filter(Boolean)
      .filter((v, idx, arr) => arr.indexOf(v) === idx)
      .join(" · ");
    return {
      name: item.name || (item.display_name || "").split(",")[0] || query,
      latitude: Number(item.lat),
      longitude: Number(item.lon),
      sub,
    };
  });
}

module.exports = {
  PRESET_CITIES,
  fetchWeather,
  fetchAirQuality,
  fetchUsgsEarthquakes,
  fetchNasaNaturalEvents,
  reverseGeocode,
  searchCities,
};
