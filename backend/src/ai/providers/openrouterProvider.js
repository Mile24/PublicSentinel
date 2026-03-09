import fs from "fs";
import path from "path";

const OPENROUTER_API_URL = "https://openrouter.ai/api/v1/chat/completions";
const PRIMARY_MODEL = "nvidia/nemotron-nano-12b-v2-vl:free";

const VIOLATION_TYPES = [
  "helmet_violation",
  "seatbelt_violation",
  "mobile_usage",
  "signal_violation",
  "parking_violation",
  "speeding",
  "wrong_side",
  "littering",
  "noise_pollution",
  "public_smoking",
  "other"
];

const buildPrompt = (description) => `
You are a civic violation detection system. Analyze the provided image and the citizen's short description below.

Citizen description: "${description || "No description provided."}"

Based on the image and description, respond ONLY with a valid JSON object (no markdown, no extra text) in this exact format:
{
  "violationType": "<one of: helmet_violation, seatbelt_violation, mobile_usage, signal_violation, parking_violation, speeding, wrong_side, littering, noise_pollution, public_smoking, other>",
  "confidence": <number between 0.0 and 1.0>,
  "summary": "<detailed 2-3 sentence description of the violation observed, written for an authority officer>"
}
`.trim();

const parseModelResponse = (text) => {
  try {
    // Strip markdown code fences if present
    const cleaned = text.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```\s*$/i, "").trim();
    const parsed = JSON.parse(cleaned);

    const violationType = VIOLATION_TYPES.includes(parsed.violationType)
      ? parsed.violationType
      : "other";

    const confidence = typeof parsed.confidence === "number"
      ? Math.min(1, Math.max(0, parsed.confidence))
      : 0.7;

    const summary = typeof parsed.summary === "string" && parsed.summary.length > 0
      ? parsed.summary
      : "AI analysis completed. Please review the attached image for details.";

    return { violationType, confidence, summary };
  } catch {
    return {
      violationType: "other",
      confidence: 0.5,
      summary: "Could not parse AI response. Please review the image manually."
    };
  }
};

const imageToBase64DataUri = (filePath) => {
  const ext = path.extname(filePath).replace(".", "").toLowerCase();
  const mimeMap = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp" };
  const mime = mimeMap[ext] || "image/jpeg";
  const data = fs.readFileSync(filePath);
  return `data:${mime};base64,${data.toString("base64")}`;
};

export const classifyReport = async (reportLike, imagePath = null) => {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not set");
  }

  // Resolve image path: either passed directly or derived from mediaURL
  let resolvedImagePath = imagePath;
  if (!resolvedImagePath && reportLike.mediaURL) {
    // mediaURL is like /uploads/filename.jpg — resolve relative to backend root
    const uploadDir = path.resolve(process.cwd(), "uploads");
    const filename = path.basename(reportLike.mediaURL);
    resolvedImagePath = path.join(uploadDir, filename);
  }

  if (!resolvedImagePath || !fs.existsSync(resolvedImagePath)) {
    throw new Error("Image file not found for AI analysis");
  }

  const imageDataUri = imageToBase64DataUri(resolvedImagePath);
  const description = reportLike.description || "";

  const body = {
    model: PRIMARY_MODEL,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image_url",
            image_url: { url: imageDataUri }
          },
          {
            type: "text",
            text: buildPrompt(description)
          }
        ]
      }
    ],
    max_tokens: 512,
    temperature: 0.2
  };

  const response = await fetch(OPENROUTER_API_URL, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://publicsentinel.app",
      "X-Title": "PublicSentinel"
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`OpenRouter API error ${response.status}: ${errText}`);
  }

  const json = await response.json();
  const rawText = json?.choices?.[0]?.message?.content || "";
  const parsed = parseModelResponse(rawText);

  return {
    provider: PRIMARY_MODEL,
    violationType: parsed.violationType,
    confidence: parsed.confidence,
    summary: parsed.summary
  };
};

export const scoreTrustImpact = (reportLike, decision) => {
  const confidence = reportLike.aiConfidenceScore || 0;
  if (decision === "accepted") {
    return confidence >= 0.8 ? 1 : 0.5;
  }
  if (decision === "rejected") {
    return -1;
  }
  return 0;
};

export const getProviderMetadata = () => [
  {
    id: "openrouter",
    name: "OpenRouter Vision (Nemotron Nano 12B VL)",
    model: PRIMARY_MODEL,
    ready: Boolean(process.env.OPENROUTER_API_KEY),
    description: "Free vision-language model via OpenRouter API."
  }
];
