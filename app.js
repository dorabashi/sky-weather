const DEFAULT_LOCATION = {
  lat: 37.5665,
  lon: 126.978,
  name: "서울",
  sub: "대한민국 · 기본 위치",
  sourceLabel: "기본 위치",
};

const state = {
  unit: loadUnit(),
  currentLocation: null,
  weatherData: null,
  airData: null,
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
  sunVal: document.getElementById("sunVal"),
  pressureNote: document.getElementById("pressureNote"),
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
    // Ignore storage errors in restricted environments
  }
}

function formatTemp(celsius) {
  if (typeof celsius !== "number" || Number.isNaN(celsius)) return "--°";
  const value = state.unit === "F" ? (celsius * 9) / 5 + 32 : celsius;
  return `${Math.round(value)}°`;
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
    return {
      label: "흐림",
      icon: "cloud",
      theme: "theme-cloudy",
      effect: "none",
    };
  }
  if (code === 45 || code === 48) {
    return {
      label: "안개",
      icon: "fog",
      theme: "theme-cloudy",
      effect: "none",
    };
  }
  if ([51, 53, 55, 56, 57].includes(code)) {
    return {
      label: "이슬비",
      icon: "rain",
      theme: "theme-rain",
      effect: "rain",
    };
  }
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) {
    const label = code === 65 || code === 82 ? "강한 비" : code >= 80 ? "소나기" : "비";
    return {
      label,
      icon: "rain",
      theme: "theme-rain",
      effect: "rain",
    };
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
    return {
      label: "뇌우",
      icon: "storm",
      theme: "theme-storm",
      effect: "rain",
    };
  }
  return {
    label: "구름",
    icon: "cloud",
    theme: "theme-cloudy",
    effect: "none",
  };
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
  const idx = Math.round(deg / 45) % 8;
  return `${dirs[idx]} (${Math.round(deg)}°)`;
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
  const hour = Number(hourPart.split(":")[0]);
  return `${hour}시`;
}

function formatSunTime(isoTime) {
  if (!isoTime || !isoTime.includes("T")) return "--:--";
  return isoTime.split("T")[1].slice(0, 5);
}

async function reverseGeocode(lat, lon) {
  try {
    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=ko`
    );
    if (res.ok) {
      const data = await res.json();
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
    }
  } catch {
    // Fallback below
  }

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&accept-language=ko`
    );
    if (res.ok) {
      const data = await res.json();
      const addr = data.address || {};
      const name =
        addr.borough || addr.suburb || addr.city || addr.town || addr.county || addr.state || "현재 위치";
      const sub = [addr.country, addr.state, addr.city].filter(Boolean).join(" · ") || "현재 위치";
      return { name, sub };
    }
  } catch {
    // Ignore fallback errors
  }

  return {
    name: "현재 위치",
    sub: `위도 ${lat.toFixed(3)}, 경도 ${lon.toFixed(3)}`,
  };
}

async function fetchWeatherAndAir(lat, lon) {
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
  airUrl.searchParams.set("current", "pm10,pm2_5");
  airUrl.searchParams.set("timezone", "auto");

  const [weatherRes, airRes] = await Promise.all([
    fetch(weatherUrl.toString()),
    fetch(airUrl.toString()).catch(() => null),
  ]);

  if (!weatherRes.ok) {
    throw new Error(`기상 서버 응답 오류 (${weatherRes.status})`);
  }

  const weatherData = await weatherRes.json();
  const airData = airRes && airRes.ok ? await airRes.json() : null;
  return { weatherData, airData };
}

function renderAll() {
  const loc = state.currentLocation;
  const weather = state.weatherData;
  const air = state.airData;
  if (!loc || !weather) return;

  const current = weather.current;
  const daily = weather.daily;
  const hourly = weather.hourly;
  const meta = getWeatherMeta(current.weather_code, current.is_day);

  applyTheme(meta.theme, meta.effect);

  // Header / Hero
  els.locationSourceBadge.textContent = loc.sourceLabel;
  els.locationName.textContent = loc.name;
  els.locationSub.textContent = loc.sub;

  const nowTime = current.time ? current.time.replace("T", " ") : "";
  const tzLabel = weather.timezone_abbreviation || "";
  els.updatedTime.textContent = `현지 기준 ${nowTime} (${tzLabel}) 업데이트`;

  els.heroIcon.innerHTML = getWeatherSvg(meta.icon);
  els.currentTemp.textContent = formatTemp(current.temperature_2m);
  els.weatherDesc.textContent = meta.label;
  els.feelsLike.textContent = formatTemp(current.apparent_temperature);
  els.todayMinMax.textContent = `${formatTemp(daily.temperature_2m_max[0])} / ${formatTemp(
    daily.temperature_2m_min[0]
  )}`;
  const todayPrecip = daily.precipitation_probability_max?.[0];
  els.precipChance.textContent = typeof todayPrecip === "number" ? `${todayPrecip}%` : "--%";
  els.coordText.textContent = `${loc.lat.toFixed(2)}, ${loc.lon.toFixed(2)}`;

  // Hourly forecast (24h starting from location's current hour)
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

  // Daily forecast (7 days with global min-max bar)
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

  // Detailed metrics
  const humidity = current.relative_humidity_2m;
  els.humidityVal.textContent = `${Math.round(humidity)}%`;
  els.humidityNote.textContent = getHumidityNote(humidity);

  els.windVal.textContent = `${current.wind_speed_10m.toFixed(1)} m/s`;
  els.windDirNote.textContent = getWindDirectionText(current.wind_direction_10m);

  const uv = daily.uv_index_max?.[0];
  els.uvVal.textContent = typeof uv === "number" ? uv.toFixed(1) : "--";
  els.uvNote.textContent = getUvNote(uv);

  const pm10 = air?.current?.pm10;
  const pm25 = air?.current?.pm2_5;
  const pm10Grade = getPm10Grade(pm10);
  const pm25Grade = getPm25Grade(pm25);

  els.pm10Val.textContent = typeof pm10 === "number" ? `${Math.round(pm10)} ㎍/㎥` : "--";
  els.pm10Note.textContent = pm10Grade.text;
  els.pm25Val.textContent = typeof pm25 === "number" ? `${Math.round(pm25)} ㎍/㎥` : "--";
  els.pm25Note.textContent = pm25Grade.text;

  const worstLevel = Math.max(pm10Grade.level, pm25Grade.level);
  const gradeTexts = ["정보 없음", "대기질 좋음", "대기질 보통", "대기질 나쁨", "대기질 매우 나쁨"];
  els.airQualityBadge.textContent = gradeTexts[worstLevel] || "정보 없음";

  els.sunVal.textContent = `${formatSunTime(daily.sunrise?.[0])} / ${formatSunTime(daily.sunset?.[0])}`;
  els.pressureNote.textContent = `기압 ${Math.round(current.surface_pressure || 0)} hPa`;

  // Highlight active quick chip if matching
  els.quickChips.forEach((chip) => {
    const cLat = Number(chip.dataset.lat);
    const cLon = Number(chip.dataset.lon);
    const isSame = Math.abs(cLat - loc.lat) < 0.05 && Math.abs(cLon - loc.lon) < 0.05;
    chip.classList.toggle("active", isSame);
  });
}

async function loadLocationWeather({ lat, lon, name, sub, sourceLabel, resolveAddress = false }) {
  const seq = ++state.requestSeq;
  try {
    const weatherPromise = fetchWeatherAndAir(lat, lon);
    const geoPromise = resolveAddress ? reverseGeocode(lat, lon) : Promise.resolve({ name, sub });

    const [{ weatherData, airData }, resolved] = await Promise.all([weatherPromise, geoPromise]);
    if (seq !== state.requestSeq) return;

    state.currentLocation = {
      lat,
      lon,
      name: resolved.name || name,
      sub: resolved.sub || sub,
      sourceLabel,
    };
    state.weatherData = weatherData;
    state.airData = airData;
    renderAll();
  } catch (err) {
    if (seq !== state.requestSeq) return;
    showStatus(`날씨 데이터를 불러오지 못했습니다: ${err.message}`, true);
  }
}

function requestBrowserLocation({ fallbackOnError = false } = {}) {
  if (!("geolocation" in navigator)) {
    showStatus("이 브라우저는 위치 서비스(Geolocation)를 지원하지 않습니다. 도시 검색을 이용해 주세요.", true);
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
      let msg = "위치 정보를 가져오지 못했습니다.";
      if (error.code === error.PERMISSION_DENIED) {
        msg = "위치 권한이 거부되었습니다. 브라우저 주소창의 위치 권한을 허용하거나 도시를 검색해 주세요.";
      } else if (error.code === error.POSITION_UNAVAILABLE) {
        msg = "현재 위치 정보를 사용할 수 없습니다. 도시를 직접 검색해 주세요.";
      } else if (error.code === error.TIMEOUT) {
        msg = "위치 확인 시간이 초과되었습니다. 다시 시도하거나 도시를 검색해 주세요.";
      }

      if (window.location.protocol === "file:") {
        msg += " (참고: 일부 브라우저는 file:// 경로에서 위치 기능을 제한하므로 로컬 서버 실행을 권장합니다.)";
      }

      showStatus(msg, true);
      if (fallbackOnError && !state.weatherData) {
        loadLocationWeather(DEFAULT_LOCATION);
      }
    },
    {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 300000,
    }
  );
}

async function fetchCityCandidates(query) {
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

  const nominatimUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
    query
  )}&format=jsonv2&accept-language=ko&addressdetails=1&limit=5`;
  const nomRes = await fetch(nominatimUrl);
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
  if (trimmed.length < 1) {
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
      subSpan.textContent = city.sub;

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
          sourceLabel: "도시 검색",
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
        sourceLabel: "빠른 선택",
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

initEvents();
requestBrowserLocation({ fallbackOnError: true });
