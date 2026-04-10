import Report from "../models/Report.js";

const OPENROUTER_API_URL = "https://openrouter.ai/api/v1/chat/completions";
const FORECAST_MODEL = "meta-llama/llama-4-scout:free";

// ── Aggregate last N days of reports by date + violationType ─────────────
const aggregateRecentReports = async (days = 90) => {
  const since = new Date();
  since.setDate(since.getDate() - days);

  const data = await Report.aggregate([
    { $match: { createdAt: { $gte: since } } },
    {
      $group: {
        _id: {
          date: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          violationType: "$violationType"
        },
        count: { $sum: 1 }
      }
    },
    { $sort: { "_id.date": 1 } }
  ]);

  // Pivot: date → { violationType: count, ... }
  const byDate = {};
  for (const row of data) {
    const { date, violationType } = row._id;
    if (!byDate[date]) byDate[date] = { date, total: 0 };
    byDate[date][violationType] = row.count;
    byDate[date].total += row.count;
  }

  return Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date));
};

// ── Call OpenRouter with time-series data for a forecast ─────────────────
const callForecastModel = async (historicalData) => {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new Error("OPENROUTER_API_KEY is not set");

  // Summarise last 30 days for the prompt (compact)
  const last30 = historicalData.slice(-30);
  const summaryLines = last30.map(
    (d) => `${d.date}: ${d.total} reports`
  ).join("\n");

  const violationCounts = {};
  for (const d of historicalData) {
    for (const [key, val] of Object.entries(d)) {
      if (key === "date" || key === "total") continue;
      violationCounts[key] = (violationCounts[key] || 0) + val;
    }
  }
  const topViolations = Object.entries(violationCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([type, count]) => `${type}: ${count}`)
    .join(", ");

  const today = new Date().toISOString().split("T")[0];

  const prompt = `You are a crime analytics assistant for a civic violation reporting platform in India.

Here is the daily report count for the last 30 days (today: ${today}):
${summaryLines}

Top violation types overall (last 90 days): ${topViolations}

Based on this time-series data, please:
1. Identify any weekly or trend patterns.
2. Forecast the expected number of daily reports for the NEXT 7 days (${today} onwards).
3. Write a brief 2-3 sentence trend summary for administrators.

Respond ONLY with a valid JSON object in this exact format (no markdown, no extra text):
{
  "forecast": [
    { "date": "YYYY-MM-DD", "predicted": <number> },
    ... (7 entries)
  ],
  "trendSummary": "<2-3 sentence trend analysis>"
}`;

  const response = await fetch(OPENROUTER_API_URL, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://publicsentinel.app",
      "X-Title": "PublicSentinel"
    },
    body: JSON.stringify({
      model: FORECAST_MODEL,
      messages: [{ role: "user", content: prompt }],
      max_tokens: 600,
      temperature: 0.3
    })
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`OpenRouter forecast error ${response.status}: ${errText}`);
  }

  const json = await response.json();
  const rawText = json?.choices?.[0]?.message?.content || "";

  try {
    const cleaned = rawText
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```\s*$/i, "")
      .trim();
    return JSON.parse(cleaned);
  } catch {
    // Fallback: generate a simple naive forecast (7-day avg)
    return buildNaiveForecast(historicalData, today);
  }
};

// ── Naive fallback forecast using 7-day rolling average ──────────────────
const buildNaiveForecast = (historicalData, today) => {
  const recent = historicalData.slice(-14).map((d) => d.total || 0);
  const avg = recent.length
    ? Math.round(recent.reduce((s, v) => s + v, 0) / recent.length)
    : 0;

  const forecast = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(today);
    d.setDate(d.getDate() + i);
    forecast.push({ date: d.toISOString().split("T")[0], predicted: avg });
  }

  return {
    forecast,
    trendSummary:
      "Based on the 14-day rolling average, report volumes have been relatively stable. Forecast uses a naive average baseline. AI model response was not available."
  };
};

// ── GET /api/admin/forecast ───────────────────────────────────────────────
export const getForecast = async (req, res) => {
  try {
    const historicalData = await aggregateRecentReports(90);

    // Always return historical; forecast may gracefully degrade
    let forecastResult;
    try {
      forecastResult = await callForecastModel(historicalData);
    } catch (aiError) {
      const today = new Date().toISOString().split("T")[0];
      forecastResult = buildNaiveForecast(historicalData, today);
    }

    return res.status(200).json({
      historicalData,
      forecast: forecastResult.forecast || [],
      trendSummary: forecastResult.trendSummary || ""
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};
