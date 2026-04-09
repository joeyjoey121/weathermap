const express = require("express");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, "data", "reports.json");

if (!fs.existsSync(path.join(__dirname, "data"))) {
  fs.mkdirSync(path.join(__dirname, "data"));
}
if (!fs.existsSync(DATA_FILE)) {
  fs.writeFileSync(DATA_FILE, "[]");
}

app.use(express.json({ limit: "2mb" }));
app.use(express.static(path.join(__dirname, "public")));

// GET all reports
app.get("/api/reports", (req, res) => {
  try {
    const reports = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
    // Remove expired reports
    const now = Date.now();
    const active = reports.filter(r => r.expiresAt > now);
    if (active.length !== reports.length) {
      fs.writeFileSync(DATA_FILE, JSON.stringify(active));
    }
    res.json(active);
  } catch (e) {
    res.json([]);
  }
});

// POST new report
app.post("/api/reports", (req, res) => {
  try {
    const report = req.body;

    // Validate required fields
    if (!report.zipcode || !report.lat || !report.lng || !report.severity) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    report.id = Date.now().toString();
    report.createdAt = Date.now();
    // Duration in hours (max 48)
    const hours = Math.min(Math.max(parseInt(report.duration) || 1, 1), 48);
    report.expiresAt = Date.now() + hours * 60 * 60 * 1000;
    report.duration = hours;

    // Rate limit: only 1 report per zipcode per hour
    let reports = [];
    try { reports = JSON.parse(fs.readFileSync(DATA_FILE, "utf8")); } catch (_) {}

    const oneHourAgo = Date.now() - 60 * 60 * 1000;
    const recentFromZip = reports.find(r => r.zipcode === report.zipcode && r.createdAt > oneHourAgo);
    if (recentFromZip) {
      return res.status(429).json({ error: "A report from this zipcode was already filed in the last hour." });
    }

    reports.unshift(report);
    if (reports.length > 500) reports.length = 500;
    fs.writeFileSync(DATA_FILE, JSON.stringify(reports));
    res.json(report);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.listen(PORT, () => console.log(`WeatherMap running on port ${PORT}`));
