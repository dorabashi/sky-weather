# 하늘날씨 (SkyWeather)

브라우저 위치 서비스(`navigator.geolocation`)와 **API 키가 필요 없는 공식/공개 데이터 수집 백엔드**를 결합한 실시간 기상·환경·재난 대시보드입니다.

## 아키텍처

- **백엔드 수집 파이프라인 (`backend/sources.js`, `backend/ingest.js`, `backend/store.js`)**
  - **Open-Meteo Forecast API**: 현재 기온·체감·습도·풍속·기압, 24시간·7일 예보, UV, 일출/일몰
  - **Open-Meteo Air Quality API**: PM10, PM2.5, 오존(O₃), 이산화질소(NO₂), US/EU AQI
  - **USGS Earthquake Hazards Program API**: 동아시아(30~45°N, 120~145°E) M2.5+ 실시간 지진 정보
  - **NASA EONET v3 API**: 글로벌 진행 중 자연재난·기상 특이현상(열대성 저기압, 산불, 화산 등)
  - 수집된 데이터와 시계열 스냅샷은 `data/weather-store.json`에 적재·누적됩니다.
- **백엔드 REST API 서버 (`backend/server.js`)**
  - `GET /api/health`: 백엔드 상태 및 적재 건수 확인
  - `GET /api/store`: 적재된 지역 요약, 지진, 자연현상, 수집 이력 조회
  - `GET /api/weather?lat=...&lon=...`: 캐시 적재 데이터 반환 또는 신규 지역 실시간 수집·적재
  - `GET /api/search?q=...`: 한국어/영문 도시 검색
  - `POST /api/ingest`: 전체 공식 피드 수동 수집·적재 실행
- **프론트엔드 하이브리드 연동 (`index.html`, `style.css`, `app.js`)**
  - 로컬 Node.js 백엔드(`npm start`) 환경에서는 `/api/*`와 통신해 데이터를 실시간 적재·조회합니다.
  - GitHub Pages 정적 환경에서는 GitHub Actions(`.github/workflows/ingest.yml`)가 매시간 적재해 커밋하는 `data/weather-store.json`을 읽어 표시하며, 사용자 GPS·신규 도시 검색 시 실시간 API로 보강합니다.

## 로컬 실행 방법

```bash
# 1. 공식 데이터 수동 적재 실행
node backend/ingest.js

# 2. 백엔드 API 서버 + 프론트엔드 실행 (http://127.0.0.1:3000)
node backend/server.js
```
