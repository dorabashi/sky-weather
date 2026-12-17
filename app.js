const DEFAULT_LOCATION = {
  lat: 37.5665,
  lon: 126.978,
  name: "서울",
  sub: "대한민국 · 서울특별시",
  sourceLabel: "기본 위치",
};

const state = {
  unit: loadUnit(),
  backendMode: "probing", // "node" | "static-store"
  backendLabel: "백엔드 API 연동",
  staticStore: null,
  currentLocation: null,
  weatherData: null,
  airData: null,
  history: [],
  locationsSummary: [],
  earthquakes: { updatedAt: null, items: [] },
  naturalEvents: { updatedAt: null, items: [] },
  storeMeta: null,
  searchTimer: null,
  requestSeq: 0,
};

const els = {
  body: document.body,
  weatherParticles: document.getElementById("weatherParticles"),
  searchWrap: document.getElementById("searchWrap"),
  searchForm: document.getElementById("searchForm"),
  cityInput: document.getElementById("cityInput"),
  searchResults: document.getElementById("searchResults"),
  locateBtn: document.getElementById("locateBtn"),
  unitBtns: document.querySelectorAll(".unit-btn"),
  quickChips: document.querySelectorAll(".chip"),
  backendModeBadge: document.getElementById("backendModeBadge"),
  backendMetaText: document.getElementById("backendMetaText"),
  ingestBtn: document.getElementById("ingestBtn"),
  statusBanner: document.getElementById("statusBanner"),
  statusText: document.getElementById("statusText"),
  statusClose: document.getElementById("statusClose"),
  locationSourceBadge: document.getElementById("locationSourceBadge"),
  locationName: document.getElementById("locationName"),
  locationSub: document.getElementById("locationSub"),
  updatedTime: document.getElementById("updatedTime"),
  heroIcon: document.getElementById("heroIcon"),
  currentTemp: document.getElementById("currentTemp"),
  weatherDesc: document.getElementById("weatherDesc"),
  feelsLike: document.getElementById("feelsLike"),
  todayMinMax: document.getElementById("todayMinMax"),
  precipChance: document.getElementById("precipChance"),
  coordText: document.getElementById("coordText"),
  hourlyList: document.getElementById("hourlyList"),
  dailyList: document.getElementById("dailyList"),
  airQualityBadge: document.getElementById("airQualityBadge"),
  humidityVal: document.getElementById("humidityVal"),
  humidityNote: document.getElementById("humidityNote"),
  windVal: document.getElementById("windVal"),
  windDirNote: document.getElementById("windDirNote"),
  uvVal: document.getElementById("uvVal"),
  uvNote: document.getElementById("uvNote"),
  pm10Val: document.getElementById("pm10Val"),
  pm10Note: document.getElementById("pm10Note"),
  pm25Val: document.getElementById("pm25Val"),
  pm25Note: document.getElementById("pm25Note"),
  gasVal: document.getElementById("gasVal"),
  aqiNote: document.getElementById("aqiNote"),
  sunVal: document.getElementById("sunVal"),
  pressureNote: document.getElementById("pressureNote"),
  storeCountLabel: document.getElementById("storeCountLabel"),
  storeCitiesGrid: document.getElementById("storeCitiesGrid"),
  historyTitle: document.getElementById("historyTitle"),
  historyCountSub: document.getElementById("historyCountSub"),
  historyTableBody: document.getElementById("historyTableBody"),
  usgsMeta: document.getElementById("usgsMeta"),
  earthquakeList: document.getElementById("earthquakeList"),
  nasaMeta: document.getElementById("nasaMeta"),
  naturalEventsList: document.getElementById("naturalEventsList"),
};

function loadUnit() {
  try {
    return localStorage.getItem("weather_unit") === "F" ? "F" : "C";
  } catch {
    return "C";
  }
}

function saveUnit(unit) {
  try {
    localStorage.setItem("weather_unit", unit);
  } catch {
    // Ignore storage errors
  }
}

function formatTemp(celsius) {
  if (typeof celsius !== "number" || Number.isNaN(celsius)) return "--°";
  const value = state.unit === "F" ? (celsius * 9) / 5 + 32 : celsius;
  return `${Math.round(value)}°`;
}

function formatIsoKst(iso) {
  if (!iso) return "--";
  try {
    const dt = new Date(iso);
    return dt.toLocaleString("ko-KR", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  } catch {
    return iso;
  }
}

function safeHttpUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    // Invalid URL
  }
  return "#";
}

function showStatus(message, isError = false) {
  els.statusText.textContent = message;
  els.statusBanner.classList.toggle("error", isError);
  els.statusBanner.classList.remove("hidden");
}

function hideStatus() {
  els.statusBanner.classList.add("hidden");
}

function setLoadingLocation(isLoading) {
  els.locateBtn.classList.toggle("loading", isLoading);
  els.locateBtn.disabled = isLoading;
}

function setIngesting(isLoading) {
  els.ingestBtn.classList.toggle("loading", isLoading);
  els.ingestBtn.disabled = isLoading;
}

function getWeatherMeta(code, isDay = 1) {
  const day = Boolean(isDay);
  if (code === 0) {
    return {
      label: "맑음",
      icon: day ? "sun" : "moon",
      theme: day ? "theme-clear-day" : "theme-clear-night",
      effect: "none",
    };
  }
  if (code === 1) {
    return {
      label: "대체로 맑음",
      icon: day ? "partly-sun" : "partly-moon",
      theme: day ? "theme-clear-day" : "theme-clear-night",
      effect: "none",
    };
  }
  if (code === 2) {
    return {
      label: "구름 조금",
      icon: day ? "partly-sun" : "partly-moon",
      theme: "theme-cloudy",
      effect: "none",
    };
  }
  if (code === 3) {
    return { label: "흐림", icon: "cloud", theme: "theme-cloudy", effect: "none" };
  }
  if (code === 45 || code === 48) {
    return { label: "안개", icon: "fog", theme: "theme-cloudy", effect: "none" };
  }
  if ([51, 53, 55, 56, 57].includes(code)) {
    return { label: "이슬비", icon: "rain", theme: "theme-rain", effect: "rain" };
  }
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) {
    const label = code === 65 || code === 82 ? "강한 비" : code >= 80 ? "소나기" : "비";
    return { label, icon: "rain", theme: "theme-rain", effect: "rain" };
  }
  if ([71, 73, 75, 77, 85, 86].includes(code)) {
    return {
      label: code === 75 || code === 86 ? "강한 눈" : "눈",
      icon: "snow",
      theme: "theme-snow",
      effect: "snow",
    };
  }
  if ([95, 96, 99].includes(code)) {
    return { label: "뇌우", icon: "storm", theme: "theme-storm", effect: "rain" };
  }
  return { label: "구름", icon: "cloud", theme: "theme-cloudy", effect: "none" };
}

function getWeatherSvg(iconType) {
  switch (iconType) {
    case "sun":
      return `
        <svg viewBox="0 0 64 64" fill="none">
          <circle cx="32" cy="32" r="13" fill="#FFD166"/>
          <g stroke="#FFD166" stroke-width="3.2" stroke-linecap="round">
            <path d="M32 6v6M32 52v6M6 32h6M52 32h6M13.6 13.6l4.2 4.2M46.2 46.2l4.2 4.2M50.4 13.6l-4.2 4.2M17.8 46.2l-4.2 4.2"/>
          </g>
        </svg>`;
    case "moon":
      return `
        <svg viewBox="0 0 64 64" fill="none">
          <path d="M41.5 43.8A17 17 0 0 1 20.2 22.5a17 17 0 1 0 21.3 21.3Z" fill="#DCE8FF"/>
          <circle cx="44" cy="18" r="2.2" fill="#FFF2B2"/>
          <circle cx="49" cy="26" r="1.4" fill="#FFF2B2"/>
        </svg>`;
    case "partly-sun":
      return `
        <svg viewBox="0 0 64 64" fill="none">
          <circle cx="24" cy="23" r="10" fill="#FFD166"/>
          <g stroke="#FFD166" stroke-width="2.6" stroke-linecap="round">
            <path d="M24 7v4M24 35v4M8 23h4M12.7 11.7l2.8 2.8M35.3 11.7l-2.8 2.8"/>
          </g>
          <path d="M22 48h24a10 10 0 0 0 1.6-19.9A13.5 13.5 0 0 0 21.2 26a11 11 0 0 0 .8 22Z" fill="#F1F5F9"/>
        </svg>`;
    case "partly-moon":
      return `
        <svg viewBox="0 0 64 64" fill="none">
          <path d="M31 28a11 11 0 0 1-11.5-11.5A11 11 0 1 0 34 29.8 11 11 0 0 1 31 28Z" fill="#CFE0FF"/>
          <path d="M22 49h24a9.5 9.5 0 0 0 1.4-18.9A13 13 0 0 0 22 28a10.5 10.5 0 0 0 0 21Z" fill="#E2E8F0"/>
        </svg>`;
    case "rain":
      return `
        <svg viewBox="0 0 64 64" fill="none">
          <path d="M19 40h27a10 10 0 0 0 1.4-19.9A13.5 13.5 0 0 0 21 18a11 11 0 0 0-2 22Z" fill="#E2E8F0"/>
          <g stroke="#7DD3FC" stroke-width="3" stroke-linecap="round">
            <path d="M23 46l-3 8M33 46l-3 8M43 46l-3 8"/>
          </g>
        </svg>`;
    case "snow":
      return `
        <svg viewBox="0 0 64 64" fill="none">
          <path d="M19 39h27a10 10 0 0 0 1.4-19.9A13.5 13.5 0 0 0 21 17a11 11 0 0 0-2 22Z" fill="#F1F5F9"/>
          <g fill="#E0F2FE">
            <circle cx="23" cy="48" r="2.6"/>
            <circle cx="33" cy="51" r="2.6"/>
            <circle cx="43" cy="47" r="2.6"/>
          </g>
        </svg>`;
    case "storm":
      return `
        <svg viewBox="0 0 64 64" fill="none">
          <path d="M19 38h27a10 10 0 0 0 1.4-19.9A13.5 13.5 0 0 0 21 16a11 11 0 0 0-2 22Z" fill="#CBD5E1"/>
          <path d="M34 39l-6 10h6l-3 9 11-13h-6l4-6h-6Z" fill="#FACC15"/>
        </svg>`;
    case "fog":
      return `
        <svg viewBox="0 0 64 64" fill="none">
          <path d="M18 33h28a9 9 0 0 0 1.2-17.9A12 12 0 0 0 23.5 13 10 10 0 0 0 18 33Z" fill="#CBD5E1"/>
          <g stroke="#E2E8F0" stroke-width="3" stroke-linecap="round">
            <path d="M14 41h36M18 48h28"/>
          </g>
        </svg>`;
    default:
      return `
        <svg viewBox="0 0 64 64" fill="none">
          <path d="M18 45h28a10 10 0 0 0 1.5-19.9A14 14 0 0 0 20 23a11 11 0 0 0-2 22Z" fill="#E2E8F0"/>
        </svg>`;
  }
}

function renderParticles(effect) {
  els.weatherParticles.innerHTML = "";
  if (effect === "none") return;

  const count = effect === "rain" ? 36 : 24;
  const fragment = document.createDocumentFragment();

  for (let i = 0; i < count; i += 1) {
    const el = document.createElement("span");
    el.className = effect === "rain" ? "particle-rain" : "particle-snow";
    el.style.left = `${Math.random() * 100}%`;
    el.style.animationDuration =
      effect === "rain" ? `${0.7 + Math.random() * 0.55}s` : `${4.5 + Math.random() * 4.5}s`;
    el.style.animationDelay = `${-Math.random() * 5}s`;
    el.style.opacity = `${0.35 + Math.random() * 0.55}`;
    fragment.appendChild(el);
  }

  els.weatherParticles.appendChild(fragment);
}

function applyTheme(themeClass, effect) {
  els.body.className = themeClass;
  renderParticles(effect);
}

function getWindDirectionText(deg) {
  if (typeof deg !== "number") return "풍향 정보 없음";
  const dirs = ["북풍", "북동풍", "동풍", "남동풍", "남풍", "남서풍", "서풍", "북서풍"];
  return `${dirs[Math.round(deg / 45) % 8]} (${Math.round(deg)}°)`;
}

function getUvNote(uv) {
  if (typeof uv !== "number") return "--";
  if (uv <= 2) return "낮음 · 야외활동 무난";
  if (uv <= 5) return "보통 · 자외선 차단 권장";
  if (uv <= 7) return "높음 · 선크림 필수";
  if (uv <= 10) return "매우 높음 · 그늘 휴식";
  return "위험 · 외출 자제";
}

function getHumidityNote(humidity) {
  if (typeof humidity !== "number") return "--";
  if (humidity < 35) return "건조함";
  if (humidity <= 65) return "쾌적한 습도";
  return "다소 습함";
}

function getPm10Grade(val) {
  if (typeof val !== "number") return { text: "정보 없음", level: 0 };
  if (val <= 30) return { text: "좋음", level: 1 };
  if (val <= 80) return { text: "보통", level: 2 };
  if (val <= 150) return { text: "나쁨", level: 3 };
  return { text: "매우 나쁨", level: 4 };
}

function getPm25Grade(val) {
  if (typeof val !== "number") return { text: "정보 없음", level: 0 };
  if (val <= 15) return { text: "좋음", level: 1 };
  if (val <= 35) return { text: "보통", level: 2 };
  if (val <= 75) return { text: "나쁨", level: 3 };
  return { text: "매우 나쁨", level: 4 };
}

function formatShortDay(dateStr, index) {
  if (index === 0) return "오늘";
  if (index === 1) return "내일";
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  const days = ["일", "월", "화", "수", "목", "금", "토"];
  return `${m}/${d} (${days[dt.getDay()]})`;
}

function formatHourLabel(isoTime, isFirst) {
  if (isFirst) return "지금";
  const hourPart = isoTime.split("T")[1] || "00:00";
  return `${Number(hourPart.split(":")[0])}시`;
}

function formatSunTime(isoTime) {
  if (!isoTime || !isoTime.includes("T")) return "--:--";
  return isoTime.split("T")[1].slice(0, 5);
}

function summarizeStoreLocations(store) {
  return Object.values(store?.locations || {}).map((loc) => ({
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

async function detectBackendAndStore() {
  try {
    const res = await fetch("/api/health", { cache: "no-store" });
    if (res.ok) {
      const health = await res.json();
      state.backendMode = "node";
      state.backendLabel =
        health.mode === "vercel-serverless" ? "Vercel 서버리스 API 연동" : "Node.js 백엔드 API 연동";
      return;
    }
  } catch {
    // Not running behind Node backend
  }

  state.backendMode = "static-store";
  try {
    const storeRes = await fetch(`./data/weather-store.json?t=${Date.now()}`, { cache: "no-store" });
    if (storeRes.ok) {
      state.staticStore = await storeRes.json();
      state.storeMeta = state.staticStore.meta || null;
      state.locationsSummary = summarizeStoreLocations(state.staticStore);
      state.earthquakes = state.staticStore.earthquakes || { updatedAt: null, items: [] };
      state.naturalEvents = state.staticStore.naturalEvents || { updatedAt: null, items: [] };
    }
  } catch {
    state.staticStore = null;
  }
}

async function directFetchWeatherBundle(lat, lon) {
  const weatherUrl = new URL("https://api.open-meteo.com/v1/forecast");
  weatherUrl.searchParams.set("latitude", lat);
  weatherUrl.searchParams.set("longitude", lon);
  weatherUrl.searchParams.set(
    "current",
    "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,surface_pressure,wind_speed_10m,wind_direction_10m"
  );
  weatherUrl.searchParams.set("hourly", "temperature_2m,precipitation_probability,weather_code,is_day");
  weatherUrl.searchParams.set(
    "daily",
    "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max"
  );
  weatherUrl.searchParams.set("wind_speed_unit", "ms");
  weatherUrl.searchParams.set("timezone", "auto");
  weatherUrl.searchParams.set("forecast_days", "7");

  const airUrl = new URL("https://air-quality-api.open-meteo.com/v1/air-quality");
  airUrl.searchParams.set("latitude", lat);
  airUrl.searchParams.set("longitude", lon);
  airUrl.searchParams.set("current", "pm10,pm2_5,ozone,nitrogen_dioxide,us_aqi,european_aqi");
  airUrl.searchParams.set("timezone", "auto");

  const [weatherRes, airRes] = await Promise.all([
    fetch(weatherUrl.toString()),
    fetch(airUrl.toString()).catch(() => null),
  ]);
  if (!weatherRes.ok) throw new Error(`기상 서버 응답 오류 (${weatherRes.status})`);

  return {
    weatherData: await weatherRes.json(),
    airData: airRes && airRes.ok ? await airRes.json() : null,
  };
}

async function directReverseGeocode(lat, lon) {
  try {
    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=ko`
    );
    if (res.ok) {
      const data = await res.json();
      const locality = data.locality || data.city || data.principalSubdivision;
      const sub = [data.countryName, data.principalSubdivision, data.city]
        .filter(Boolean)
        .filter((v, idx, arr) => arr.indexOf(v) === idx)
        .join(" · ");
      if (locality) return { name: locality, sub: sub || "현재 위치" };
    }
  } catch {
    // Fallback
  }
  return { name: "현재 위치", sub: `위도 ${lat.toFixed(3)}, 경도 ${lon.toFixed(3)}` };
}

function renderPipelineBar() {
  const isNode = state.backendMode === "node";
  els.backendModeBadge.textContent = isNode ? state.backendLabel : "GitHub 저장소 적재 데이터";
  els.backendModeBadge.classList.toggle("static-mode", !isNode);

  const meta = state.storeMeta;
  const count = state.locationsSummary.length;
  const eqCount = state.earthquakes?.items?.length || 0;
  const evCount = state.naturalEvents?.items?.length || 0;
  const updated = meta?.updatedAt ? formatIsoKst(meta.updatedAt) : "--";
  els.backendMetaText.textContent = `적재 지역 ${count}곳 · 지진 ${eqCount}건 · 자연현상 ${evCount}건 · 최근 수집 ${updated}`;
}

function renderStoreAndHistory() {
  const list = state.locationsSummary || [];
  els.storeCountLabel.textContent = `적재된 지역 ${list.length}곳`;
  els.storeCitiesGrid.innerHTML = "";

  if (list.length === 0) {
    els.storeCitiesGrid.innerHTML = `<p class="card-sub">적재된 지역 데이터가 없습니다.</p>`;
  } else {
    const frag = document.createDocumentFragment();
    list.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      const isCurrent =
        state.currentLocation &&
        Math.abs(Number(item.lat) - Number(state.currentLocation.lat)) < 0.05 &&
        Math.abs(Number(item.lon) - Number(state.currentLocation.lon)) < 0.05;
      btn.className = `store-city-tile${isCurrent ? " active" : ""}`;

      const top = document.createElement("div");
      top.className = "tile-top";
      const nameEl = document.createElement("span");
      nameEl.className = "tile-name";
      nameEl.textContent = item.name;
      const tempEl = document.createElement("span");
      tempEl.className = "tile-temp";
      tempEl.textContent = formatTemp(item.tempC);
      top.appendChild(nameEl);
      top.appendChild(tempEl);

      const meta = document.createElement("div");
      meta.className = "tile-meta";
      const pmEl = document.createElement("span");
      pmEl.textContent = typeof item.pm25 === "number" ? `PM2.5 ${Math.round(item.pm25)}` : "대기질 --";
      const histEl = document.createElement("span");
      histEl.textContent = `이력 ${item.historyCount || 0}건`;
      meta.appendChild(pmEl);
      meta.appendChild(histEl);

      btn.appendChild(top);
      btn.appendChild(meta);
      btn.addEventListener("click", () => {
        hideStatus();
        loadLocationWeather({
          lat: item.lat,
          lon: item.lon,
          name: item.name,
          sub: item.sub,
          sourceLabel: "백엔드 적재 데이터",
        });
      });
      frag.appendChild(btn);
    });
    els.storeCitiesGrid.appendChild(frag);
  }

  // History table for active city
  const history = state.history || [];
  els.historyTitle.textContent = `${state.currentLocation?.name || "선택 지역"} 적재 스냅샷 이력`;
  els.historyCountSub.textContent = `총 ${history.length}건 저장됨`;
  els.historyTableBody.innerHTML = "";

  if (history.length === 0) {
    els.historyTableBody.innerHTML = `<tr><td colspan="7" class="empty-cell">이 지역의 누적 적재 이력이 아직 없습니다.</td></tr>`;
    return;
  }

  const rowsFrag = document.createDocumentFragment();
  history.slice(0, 10).forEach((snap) => {
    const tr = document.createElement("tr");
    const cells = [
      formatIsoKst(snap.capturedAt || snap.observationTime),
      formatTemp(snap.tempC),
      formatTemp(snap.feelsLikeC),
      typeof snap.humidity === "number" ? `${snap.humidity}%` : "--",
      typeof snap.windMs === "number" ? `${snap.windMs.toFixed(1)} m/s` : "--",
      typeof snap.pm25 === "number" ? `${snap.pm25} ㎍/㎥` : "--",
      typeof snap.usAqi === "number" ? `${snap.usAqi}` : "--",
    ];
    cells.forEach((txt) => {
      const td = document.createElement("td");
      td.textContent = txt;
      tr.appendChild(td);
    });
    rowsFrag.appendChild(tr);
  });
  els.historyTableBody.appendChild(rowsFrag);
}

function renderOfficialFeeds() {
  // USGS Earthquakes
  const eqItems = state.earthquakes?.items || [];
  els.usgsMeta.textContent = state.earthquakes?.updatedAt
    ? `USGS 공식 · ${formatIsoKst(state.earthquakes.updatedAt)}`
    : "USGS 공식 피드";
  els.earthquakeList.innerHTML = "";

  if (eqItems.length === 0) {
    els.earthquakeList.innerHTML = `<p class="card-sub">최근 동아시아 M2.5+ 지진 기록이 없습니다.</p>`;
  } else {
    const frag = document.createDocumentFragment();
    eqItems.forEach((eq) => {
      const a = document.createElement("a");
      a.className = "feed-item";
      a.href = safeHttpUrl(eq.url);
      a.target = "_blank";
      a.rel = "noopener noreferrer";

      const main = document.createElement("div");
      main.className = "feed-main";
      const title = document.createElement("span");
      title.className = "feed-title";
      title.textContent = eq.place;
      const sub = document.createElement("span");
      sub.className = "feed-sub";
      const depthTxt = typeof eq.depthKm === "number" ? `깊이 ${eq.depthKm}km` : "깊이 --";
      sub.textContent = `${formatIsoKst(eq.time)} · ${depthTxt}`;
      main.appendChild(title);
      main.appendChild(sub);

      const badge = document.createElement("span");
      const magVal = typeof eq.mag === "number" ? eq.mag : 0;
      badge.className = `mag-badge${magVal >= 5 ? " mag-high" : magVal >= 4 ? " mag-mid" : ""}`;
      badge.textContent = `M ${typeof eq.mag === "number" ? eq.mag.toFixed(1) : "--"}`;

      a.appendChild(main);
      a.appendChild(badge);
      frag.appendChild(a);
    });
    els.earthquakeList.appendChild(frag);
  }

  // NASA EONET Natural Events
  const evItems = state.naturalEvents?.items || [];
  els.nasaMeta.textContent = state.naturalEvents?.updatedAt
    ? `NASA EONET · ${formatIsoKst(state.naturalEvents.updatedAt)}`
    : "NASA EONET 공식 피드";
  els.naturalEventsList.innerHTML = "";

  if (evItems.length === 0) {
    els.naturalEventsList.innerHTML = `<p class="card-sub">수집된 자연현상 피드가 없습니다.</p>`;
  } else {
    const frag = document.createDocumentFragment();
    evItems.forEach((ev) => {
      const a = document.createElement("a");
      a.className = "feed-item";
      a.href = safeHttpUrl(ev.link);
      a.target = "_blank";
      a.rel = "noopener noreferrer";

      const main = document.createElement("div");
      main.className = "feed-main";
      const title = document.createElement("span");
      title.className = "feed-title";
      title.textContent = ev.title;
      const sub = document.createElement("span");
      sub.className = "feed-sub";
      sub.textContent = ev.date ? `최근 관측 ${formatIsoKst(ev.date)}` : "진행 중 이벤트";
      main.appendChild(title);
      main.appendChild(sub);

      const badge = document.createElement("span");
      badge.className = "category-badge";
      badge.textContent = ev.category;

      a.appendChild(main);
      a.appendChild(badge);
      frag.appendChild(a);
    });
    els.naturalEventsList.appendChild(frag);
  }
}

function renderAll() {
  renderPipelineBar();
  renderStoreAndHistory();
  renderOfficialFeeds();

  const loc = state.currentLocation;
  const weather = state.weatherData;
  const air = state.airData;
  if (!loc || !weather) return;

  const current = weather.current;
  const daily = weather.daily;
  const hourly = weather.hourly;
  const meta = getWeatherMeta(current.weather_code, current.is_day);

  applyTheme(meta.theme, meta.effect);

  els.locationSourceBadge.textContent = loc.sourceLabel || "백엔드 적재 데이터";
  els.locationName.textContent = loc.name;
  els.locationSub.textContent = loc.sub || "--";

  const nowTime = current.time ? current.time.replace("T", " ") : "";
  const tzLabel = weather.timezone_abbreviation || "";
  els.updatedTime.textContent = `현지 기준 ${nowTime} (${tzLabel}) · 적재 ${formatIsoKst(loc.updatedAt)}`;

  els.heroIcon.innerHTML = getWeatherSvg(meta.icon);
  els.currentTemp.textContent = formatTemp(current.temperature_2m);
  els.weatherDesc.textContent = meta.label;
  els.feelsLike.textContent = formatTemp(current.apparent_temperature);
  els.todayMinMax.textContent = `${formatTemp(daily.temperature_2m_max[0])} / ${formatTemp(
    daily.temperature_2m_min[0]
  )}`;
  const todayPrecip = daily.precipitation_probability_max?.[0];
  els.precipChance.textContent = typeof todayPrecip === "number" ? `${todayPrecip}%` : "--%";
  els.coordText.textContent = `${Number(loc.lat).toFixed(2)}, ${Number(loc.lon).toFixed(2)}`;

  // Hourly forecast
  const currentHourPrefix = (current.time || "").slice(0, 13);
  let startIdx = hourly.time.findIndex((t) => t.slice(0, 13) >= currentHourPrefix);
  if (startIdx < 0) startIdx = 0;

  const hourlyFragment = document.createDocumentFragment();
  const sliceEnd = Math.min(startIdx + 24, hourly.time.length);
  for (let i = startIdx; i < sliceEnd; i += 1) {
    const isNow = i === startIdx;
    const item = document.createElement("div");
    item.className = `hourly-item${isNow ? " is-now" : ""}`;

    const hMeta = getWeatherMeta(hourly.weather_code[i], hourly.is_day[i]);
    const rainProb = hourly.precipitation_probability?.[i];
    item.innerHTML = `
      <span class="hourly-time">${formatHourLabel(hourly.time[i], isNow)}</span>
      <div class="hourly-icon">${getWeatherSvg(hMeta.icon)}</div>
      <strong class="hourly-temp">${formatTemp(hourly.temperature_2m[i])}</strong>
      <span class="hourly-rain">${rainProb > 0 ? `${rainProb}%` : ""}</span>
    `;
    hourlyFragment.appendChild(item);
  }
  els.hourlyList.innerHTML = "";
  els.hourlyList.appendChild(hourlyFragment);

  // Daily forecast
  const weekMin = Math.min(...daily.temperature_2m_min);
  const weekMax = Math.max(...daily.temperature_2m_max);
  const weekSpan = Math.max(weekMax - weekMin, 1);

  const dailyFragment = document.createDocumentFragment();
  for (let i = 0; i < daily.time.length; i += 1) {
    const dMin = daily.temperature_2m_min[i];
    const dMax = daily.temperature_2m_max[i];
    const leftPct = ((dMin - weekMin) / weekSpan) * 100;
    const widthPct = Math.max(((dMax - dMin) / weekSpan) * 100, 8);
    const dMeta = getWeatherMeta(daily.weather_code[i], 1);

    const row = document.createElement("div");
    row.className = "daily-row";
    row.innerHTML = `
      <span class="daily-day">${formatShortDay(daily.time[i], i)}</span>
      <div class="daily-icon" title="${dMeta.label}">${getWeatherSvg(dMeta.icon)}</div>
      <span class="daily-min">${formatTemp(dMin)}</span>
      <div class="daily-bar-track">
        <div class="daily-bar-fill" style="left: ${leftPct.toFixed(1)}%; width: ${widthPct.toFixed(1)}%;"></div>
      </div>
      <span class="daily-max">${formatTemp(dMax)}</span>
    `;
    dailyFragment.appendChild(row);
  }
  els.dailyList.innerHTML = "";
  els.dailyList.appendChild(dailyFragment);

  // Metrics
  const humidity = current.relative_humidity_2m;
  els.humidityVal.textContent = `${Math.round(humidity)}%`;
  els.humidityNote.textContent = getHumidityNote(humidity);

  els.windVal.textContent = `${current.wind_speed_10m.toFixed(1)} m/s`;
  els.windDirNote.textContent = getWindDirectionText(current.wind_direction_10m);

  const uv = daily.uv_index_max?.[0];
  els.uvVal.textContent = typeof uv === "number" ? uv.toFixed(1) : "--";
  els.uvNote.textContent = getUvNote(uv);

  const aq = air?.current || {};
  const pm10 = aq.pm10;
  const pm25 = aq.pm2_5;
  const pm10Grade = getPm10Grade(pm10);
  const pm25Grade = getPm25Grade(pm25);

  els.pm10Val.textContent = typeof pm10 === "number" ? `${Math.round(pm10)} ㎍/㎥` : "--";
  els.pm10Note.textContent = pm10Grade.text;
  els.pm25Val.textContent = typeof pm25 === "number" ? `${Math.round(pm25)} ㎍/㎥` : "--";
  els.pm25Note.textContent = pm25Grade.text;

  const o3 = typeof aq.ozone === "number" ? `${Math.round(aq.ozone)}` : "--";
  const no2 = typeof aq.nitrogen_dioxide === "number" ? `${Math.round(aq.nitrogen_dioxide)}` : "--";
  els.gasVal.textContent = `${o3} / ${no2} ㎍/㎥`;
  els.aqiNote.textContent =
    typeof aq.us_aqi === "number"
      ? `US AQI ${Math.round(aq.us_aqi)} · EU AQI ${Math.round(aq.european_aqi || 0)}`
      : "AQI 정보 없음";

  const worstLevel = Math.max(pm10Grade.level, pm25Grade.level);
  const gradeTexts = ["정보 없음", "대기질 좋음", "대기질 보통", "대기질 나쁨", "대기질 매우 나쁨"];
  els.airQualityBadge.textContent = gradeTexts[worstLevel] || "정보 없음";

  els.sunVal.textContent = `${formatSunTime(daily.sunrise?.[0])} / ${formatSunTime(daily.sunset?.[0])}`;
  els.pressureNote.textContent = `기압 ${Math.round(current.surface_pressure || 0)} hPa`;

  els.quickChips.forEach((chip) => {
    const cLat = Number(chip.dataset.lat);
    const cLon = Number(chip.dataset.lon);
    const isSame = Math.abs(cLat - loc.lat) < 0.05 && Math.abs(cLon - loc.lon) < 0.05;
    chip.classList.toggle("active", isSame);
  });
}

async function loadLocationWeather({
  lat,
  lon,
  name,
  sub,
  sourceLabel,
  resolveAddress = false,
  forceRefresh = false,
}) {
  const seq = ++state.requestSeq;
  try {
    if (state.backendMode === "node") {
      const apiUrl = new URL("/api/weather", window.location.origin);
      apiUrl.searchParams.set("lat", String(lat));
      apiUrl.searchParams.set("lon", String(lon));
      if (name) apiUrl.searchParams.set("name", name);
      if (sub) apiUrl.searchParams.set("sub", sub);
      if (sourceLabel) apiUrl.searchParams.set("sourceLabel", sourceLabel);
      if (resolveAddress) apiUrl.searchParams.set("resolveAddress", "1");
      if (forceRefresh) apiUrl.searchParams.set("refresh", "1");

      const res = await fetch(apiUrl.toString(), { cache: "no-store" });
      if (!res.ok) throw new Error(`백엔드 API 오류 (${res.status})`);
      const data = await res.json();
      if (seq !== state.requestSeq) return;

      state.currentLocation = data.location;
      state.weatherData = data.weather;
      state.airData = data.air;
      state.history = data.history || [];
      state.locationsSummary = data.locationsSummary || [];
      state.earthquakes = data.earthquakes || state.earthquakes;
      state.naturalEvents = data.naturalEvents || state.naturalEvents;
      state.storeMeta = data.meta || state.storeMeta;
      renderAll();
      return;
    }

    // Static Store Mode (GitHub Pages): match stored city first unless forceRefresh
    const storedMatch = Object.values(state.staticStore?.locations || {}).find(
      (item) => Math.abs(Number(item.lat) - Number(lat)) < 0.05 && Math.abs(Number(item.lon) - Number(lon)) < 0.05
    );

    if (storedMatch && !forceRefresh) {
      if (seq !== state.requestSeq) return;
      state.currentLocation = {
        lat: storedMatch.lat,
        lon: storedMatch.lon,
        name: storedMatch.name,
        sub: storedMatch.sub,
        sourceLabel: sourceLabel || storedMatch.sourceLabel || "GitHub Actions 적재 데이터",
        updatedAt: storedMatch.updatedAt,
      };
      state.weatherData = storedMatch.weather;
      state.airData = storedMatch.air;
      state.history = storedMatch.history || [];
      renderAll();
      return;
    }

    // Live fetch fallback for GPS / searched cities outside static store
    const [{ weatherData, airData }, resolved] = await Promise.all([
      directFetchWeatherBundle(lat, lon),
      resolveAddress ? directReverseGeocode(lat, lon) : Promise.resolve({ name, sub }),
    ]);
    if (seq !== state.requestSeq) return;

    state.currentLocation = {
      lat,
      lon,
      name: resolved.name || name,
      sub: resolved.sub || sub,
      sourceLabel: sourceLabel || "실시간 API 조회",
      updatedAt: new Date().toISOString(),
    };
    state.weatherData = weatherData;
    state.airData = airData;
    state.history = storedMatch?.history || [];
    renderAll();
  } catch (err) {
    if (seq !== state.requestSeq) return;
    showStatus(`데이터를 불러오지 못했습니다: ${err.message}`, true);
  }
}

async function triggerManualIngest() {
  setIngesting(true);
  showStatus("공식 API(Open-Meteo · USGS · NASA EONET)에서 최신 데이터를 수집해 적재하고 있습니다...");
  try {
    if (state.backendMode === "node") {
      const res = await fetch("/api/ingest", { method: "POST" });
      if (!res.ok) throw new Error(`수집 API 오류 (${res.status})`);
      const data = await res.json();
      state.storeMeta = data.meta;
      state.locationsSummary = data.locationsSummary || [];
      state.earthquakes = data.earthquakes || state.earthquakes;
      state.naturalEvents = data.naturalEvents || state.naturalEvents;

      const cur = state.currentLocation || DEFAULT_LOCATION;
      await loadLocationWeather({
        lat: cur.lat,
        lon: cur.lon,
        name: cur.name,
        sub: cur.sub,
        sourceLabel: cur.sourceLabel,
        forceRefresh: false,
      });
      showStatus("공식 데이터 수집 및 백엔드 저장소 적재가 완료되었습니다.");
      return;
    }

    // Static store mode reload + live refresh current location
    await detectBackendAndStore();
    const cur = state.currentLocation || DEFAULT_LOCATION;
    await loadLocationWeather({
      lat: cur.lat,
      lon: cur.lon,
      name: cur.name,
      sub: cur.sub,
      sourceLabel: cur.sourceLabel,
      forceRefresh: true,
    });
    showStatus("저장소 데이터와 현재 지역 기상 정보를 최신화했습니다.");
  } catch (err) {
    showStatus(`수집 실패: ${err.message}`, true);
  } finally {
    setIngesting(false);
  }
}

function requestBrowserLocation({ fallbackOnError = false } = {}) {
  if (!("geolocation" in navigator)) {
    showStatus("이 브라우저는 위치 서비스(Geolocation)를 지원하지 않습니다.", true);
    if (fallbackOnError) {
      loadLocationWeather(DEFAULT_LOCATION);
    }
    return;
  }

  setLoadingLocation(true);
  showStatus("브라우저에서 현재 위치를 확인하고 있습니다...");

  navigator.geolocation.getCurrentPosition(
    async (position) => {
      setLoadingLocation(false);
      const { latitude, longitude, accuracy } = position.coords;
      const accuracyText = accuracy ? `정확도 약 ±${Math.round(accuracy)}m` : "브라우저 GPS";
      hideStatus();
      await loadLocationWeather({
        lat: latitude,
        lon: longitude,
        name: "현재 위치",
        sub: accuracyText,
        sourceLabel: `브라우저 GPS · ${accuracyText}`,
        resolveAddress: true,
      });
    },
    (error) => {
      setLoadingLocation(false);
      let msg = "위치 정보를 가져오지 못했습니다. 적재된 기본 지역(서울)을 표시합니다.";
      if (error.code === error.PERMISSION_DENIED) {
        msg = "위치 권한이 거부되어 적재된 기본 지역(서울)을 표시합니다.";
      } else if (error.code === error.TIMEOUT) {
        msg = "위치 확인 시간이 초과되어 적재된 기본 지역(서울)을 표시합니다.";
      }
      showStatus(msg, false);
      if (fallbackOnError && !state.weatherData) {
        loadLocationWeather(DEFAULT_LOCATION);
      }
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 }
  );
}

async function fetchCityCandidates(query) {
  if (state.backendMode === "node") {
    const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
    if (res.ok) {
      const data = await res.json();
      return data.results || [];
    }
  }

  const openMeteoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    query
  )}&count=6&language=ko&format=json`;
  try {
    const res = await fetch(openMeteoUrl);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.results) && data.results.length > 0) {
        return data.results.map((city) => ({
          name: city.name,
          latitude: city.latitude,
          longitude: city.longitude,
          sub: [city.country, city.admin1].filter(Boolean).join(" · "),
        }));
      }
    }
  } catch {
    // Fall through to Nominatim
  }

  const nomRes = await fetch(
    `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
      query
    )}&format=jsonv2&accept-language=ko&addressdetails=1&limit=5`
  );
  if (!nomRes.ok) throw new Error("도시 검색 오류");
  const nomData = await nomRes.json();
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

async function searchCities(query) {
  const trimmed = query.trim();
  if (!trimmed) {
    els.searchResults.classList.add("hidden");
    els.searchResults.innerHTML = "";
    return;
  }

  try {
    const results = await fetchCityCandidates(trimmed);
    if (results.length === 0) {
      els.searchResults.innerHTML = `<li><button type="button" disabled>검색 결과가 없습니다.</button></li>`;
      els.searchResults.classList.remove("hidden");
      return;
    }

    const fragment = document.createDocumentFragment();
    results.forEach((city) => {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";

      const titleSpan = document.createElement("span");
      titleSpan.textContent = city.name;
      const subSpan = document.createElement("span");
      subSpan.className = "search-result-sub";
      subSpan.textContent = city.sub || "";

      btn.appendChild(titleSpan);
      btn.appendChild(subSpan);
      btn.addEventListener("click", () => {
        els.searchResults.classList.add("hidden");
        els.cityInput.value = city.name;
        hideStatus();
        loadLocationWeather({
          lat: city.latitude,
          lon: city.longitude,
          name: city.name,
          sub: city.sub || "검색된 도시",
          sourceLabel: state.backendMode === "node" ? "도시 검색 · 백엔드 적재" : "도시 검색",
          resolveAddress: false,
        });
      });
      li.appendChild(btn);
      fragment.appendChild(li);
    });

    els.searchResults.innerHTML = "";
    els.searchResults.appendChild(fragment);
    els.searchResults.classList.remove("hidden");
  } catch {
    showStatus("도시 검색 중 네트워크 오류가 발생했습니다.", true);
  }
}

function initEvents() {
  els.locateBtn.addEventListener("click", () => {
    requestBrowserLocation({ fallbackOnError: false });
  });

  els.ingestBtn.addEventListener("click", triggerManualIngest);
  els.statusClose.addEventListener("click", hideStatus);

  els.unitBtns.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.unit === state.unit);
    btn.addEventListener("click", () => {
      const nextUnit = btn.dataset.unit;
      if (state.unit === nextUnit) return;
      state.unit = nextUnit;
      saveUnit(nextUnit);
      els.unitBtns.forEach((b) => b.classList.toggle("active", b.dataset.unit === nextUnit));
      renderAll();
    });
  });

  els.quickChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      hideStatus();
      loadLocationWeather({
        lat: Number(chip.dataset.lat),
        lon: Number(chip.dataset.lon),
        name: chip.dataset.name,
        sub: "빠른 선택 도시",
        sourceLabel: "백엔드 적재 데이터",
        resolveAddress: false,
      });
    });
  });

  els.searchForm.addEventListener("submit", (e) => {
    e.preventDefault();
    searchCities(els.cityInput.value);
  });

  els.cityInput.addEventListener("input", () => {
    clearTimeout(state.searchTimer);
    const val = els.cityInput.value.trim();
    if (!val) {
      els.searchResults.classList.add("hidden");
      return;
    }
    state.searchTimer = setTimeout(() => searchCities(val), 280);
  });

  document.addEventListener("click", (e) => {
    if (!els.searchWrap.contains(e.target)) {
      els.searchResults.classList.add("hidden");
    }
  });
}

async function bootstrap() {
  initEvents();
  await detectBackendAndStore();
  // Immediately render default stored data first so UI is never blank while GPS resolves
  await loadLocationWeather(DEFAULT_LOCATION);
  requestBrowserLocation({ fallbackOnError: true });
}

bootstrap();
