// Relay server: receives JPEG frames from ESP32-CAM, serves MJPEG to browsers.
// Deploy free/cheap on Render, Railway, Fly.io, or any VPS.
const express = require("express");
const cors = require("cors");
const app = express();

const API_KEY = process.env.API_KEY || "77271dfd1a3e54cf46c4cdd9486d65f7";
let latest = null;
let lastTime = 0;
const viewers = new Set();

app.use(cors());

app.post("/upload", express.raw({ type: "image/jpeg", limit: "2mb" }), (req, res) => {
  if (req.headers["x-api-key"] !== API_KEY) return res.sendStatus(401);
  latest = req.body;
  lastTime = Date.now();
  for (const v of viewers) {
    if (v.writableNeedDrain) continue; // viewer too slow: drop frame instead of queuing lag
    v.write(`--frame\r\nContent-Type: image/jpeg\r\nContent-Length: ${latest.length}\r\n\r\n`);
    v.write(latest);
    v.write("\r\n");
  }
  res.sendStatus(200);
});

app.get("/stream", (req, res) => {
  res.writeHead(200, {
    "Content-Type": "multipart/x-mixed-replace; boundary=frame",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  viewers.add(res);
  req.on("close", () => viewers.delete(res));
});

app.get("/snapshot.jpg", (req, res) => {
  if (!latest) return res.sendStatus(503);
  res.set("Content-Type", "image/jpeg").send(latest);
});

app.get("/status", (req, res) =>
  res.json({ online: Date.now() - lastTime < 10000, viewers: viewers.size })
);

app.listen(process.env.PORT || 3000, () => console.log("Relay running"));
