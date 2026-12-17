const http = require("http");
const fs = require("fs");
const path = require("path");
const {
  sendJson,
  handleHealth,
  handleStore,
  handleWeather,
  handleSearch,
  handleIngest,
} = require("./api-handler");

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "127.0.0.1";
const ROOT_DIR = path.resolve(__dirname, "..");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

const API_ROUTES = {
  "/api/health": handleHealth,
  "/api/store": handleStore,
  "/api/weather": handleWeather,
  "/api/search": handleSearch,
  "/api/ingest": handleIngest,
};

function serveStatic(reqUrl, res) {
  const reqPath = reqUrl.pathname === "/" ? "/index.html" : decodeURIComponent(reqUrl.pathname);
  if (reqPath.startsWith("/backend/") || reqPath.startsWith("/api/") || reqPath.startsWith("/.git")) {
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

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url, `http://${req.headers.host || `${HOST}:${PORT}`}`);
    const apiHandler = API_ROUTES[reqUrl.pathname];
    if (apiHandler) {
      await apiHandler(req, res);
      return;
    }
    if (reqUrl.pathname.startsWith("/api/")) {
      sendJson(res, 404, { error: "API endpoint not found" });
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
