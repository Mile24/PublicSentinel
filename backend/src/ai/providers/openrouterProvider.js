import fs from "fs";
import path from "path";

const OPENROUTER_API_URL = "https://openrouter.ai/api/v1/chat/completions";
const VISION_MODEL = "nvidia/nemotron-nano-12b-v2-vl:free";
const CHAT_MODEL = "openrouter/hunter-alpha";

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

// ── Vision Analysis Prompt ──────────────────────────────────────────────────
const buildVisionPrompt = (description) => `
You are a civic violation detection system for real-world law enforcement. 
Citizen's description: "${description || "No description provided."}"

STEP 1 – Assess the image(s):
- Are the image(s) a REAL photograph taken in the real world?
- OR are they cartoons, illustrations, drawings, animations, memes, AI-art, diagrams, or any synthetic/non-photographic content?

STEP 2 – Based on your assessment, respond ONLY with a valid JSON object (no markdown, no extra text):

If the image IS a real photograph:
{
  "imageType": "real_photo",
  "violationType": "<one of: helmet_violation, seatbelt_violation, mobile_usage, signal_violation, parking_violation, speeding, wrong_side, littering, noise_pollution, public_smoking, other>",
  "confidence": <number between 0.0 and 1.0 — how confident you are a real civic violation is present>,
  "summary": "<detailed 2-3 sentence description of the violation observed, written for an authority officer>"
}

If the image is NOT a real photograph (cartoon, illustration, meme, drawing, animation, etc.):
{
  "imageType": "non_real",
  "violationType": "other",
  "confidence": <number between 0.0 and 0.35 — very low because image is not real evidence>,
  "summary": "The submitted image appears to be a cartoon, illustration, or non-photographic content. Real photograph evidence is required for a valid civic violation report."
}
`.trim();

// ── Parse / validate model JSON response ────────────────────────────────────
const parseModelResponse = (text) => {
  try {
    const cleaned = text
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```\s*$/i, "")
      .trim();
    const parsed = JSON.parse(cleaned);

    const imageType = parsed.imageType === "non_real" ? "non_real" : "real_photo";

    const violationType = VIOLATION_TYPES.includes(parsed.violationType)
      ? parsed.violationType
      : "other";

    // Hard-cap confidence for non-real images
    let confidence = typeof parsed.confidence === "number"
      ? Math.min(1, Math.max(0, parsed.confidence))
      : 0.5;
    if (imageType === "non_real") {
      confidence = Math.min(confidence, 0.35);
    }

    const summary = typeof parsed.summary === "string" && parsed.summary.length > 0
      ? parsed.summary
      : "AI analysis completed. Please review the attached image for details.";

    return { imageType, violationType, confidence, summary };
  } catch {
    return {
      imageType: "real_photo",
      violationType: "other",
      confidence: 0.5,
      summary: "Could not parse AI response. Please review the image manually."
    };
  }
};

// ── Convert image file to base64 data URI ───────────────────────────────────
const imageToBase64DataUri = (filePath) => {
  const ext = path.extname(filePath).replace(".", "").toLowerCase();
  const mimeMap = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp" };
  const mime = mimeMap[ext] || "image/jpeg";
  const data = fs.readFileSync(filePath);
  return `data:${mime};base64,${data.toString("base64")}`;
};

// ── Shared fetch helper for OpenRouter ──────────────────────────────────────
const callOpenRouter = async (apiKey, body) => {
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
  return json?.choices?.[0]?.message?.content || "";
};

// ── Multimodal Vision Classification ────────────────────────────────────────
// imagePaths: single path string OR array of paths
export const classifyReport = async (reportLike, imagePaths = null) => {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new Error("OPENROUTER_API_KEY is not set");

  // Resolve image paths
  let resolvedPaths = [];

  if (imagePaths) {
    resolvedPaths = Array.isArray(imagePaths) ? imagePaths : [imagePaths];
  } else if (reportLike.mediaURLs && Array.isArray(reportLike.mediaURLs)) {
    const uploadDir = path.resolve(process.cwd(), "uploads");
    resolvedPaths = reportLike.mediaURLs.map((url) =>
      path.join(uploadDir, path.basename(url))
    );
  } else if (reportLike.mediaURL) {
    const uploadDir = path.resolve(process.cwd(), "uploads");
    resolvedPaths = [path.join(uploadDir, path.basename(reportLike.mediaURL))];
  }

  // Filter to existing files
  resolvedPaths = resolvedPaths.filter((p) => fs.existsSync(p));

  if (resolvedPaths.length === 0) {
    throw new Error("Image file not found for AI analysis");
  }

  const description = reportLike.description || "";

  // Build multimodal content: all images + text prompt
  const imageContent = resolvedPaths.map((p) => ({
    type: "image_url",
    image_url: { url: imageToBase64DataUri(p) }
  }));

  const body = {
    model: VISION_MODEL,
    messages: [
      {
        role: "user",
        content: [
          ...imageContent,
          {
            type: "text",
            text: buildVisionPrompt(description)
          }
        ]
      }
    ],
    max_tokens: 512,
    temperature: 0.1  // very low temp for deterministic classification
  };

  const rawText = await callOpenRouter(apiKey, body);
  const parsed = parseModelResponse(rawText);

  return {
    provider: VISION_MODEL,
    imageType: parsed.imageType,
    violationType: parsed.violationType,
    confidence: parsed.confidence,
    summary: parsed.summary
  };
};

// ── Trust Score Impact ────────────────────────────────────────────────────────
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

// ── Chatbot Chat ──────────────────────────────────────────────────────────────
// role: "citizen" | "authority"
// messages: [{role: "user"|"assistant", content: string}]
export const chat = async (role, messages) => {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new Error("OPENROUTER_API_KEY is not set");

  const systemPrompts = {
    citizen: `You are LexGuard, a friendly and knowledgeable AI legal assistant embedded in the PublicSentinel civic reporting platform. 
You help citizens understand their legal rights and obligations related to civic violations.

Your areas of expertise:
- Traffic violations (helmet, seatbelt, mobile usage, signal, parking, speeding, wrong-side driving)
- Civic violations (littering, noise pollution, public smoking)
- Fine payment procedures and deadlines
- Appeal processes and how to contest a fine
- Legal rights during enforcement
- What to expect after a report is filed against someone

Tone: Supportive, clear, non-judgmental. Use plain language. Always remind users to consult a qualified lawyer for serious legal matters.
Keep responses concise and practical (under 200 words unless detail is needed).
You are operating in India, so reference Indian traffic laws (Motor Vehicles Act), IPC, and local municipal regulations where relevant.`,

    authority: `You are SentinelOps, an AI assistant for authority officers on the PublicSentinel platform.
You help enforcement officers manage their workload efficiently and follow correct procedures.

Your areas of expertise:
- Report review and acceptance/rejection criteria
- Evidence quality assessment
- Case escalation and investigation procedures  
- Fine issuance and collection workflow (online vs manual collection)
- Task management (investigation queue, manual collection tasks)
- Trust score system and how it affects citizen reports
- Inter-department coordination
- Legal defensibility of accepted reports

Tone: Professional, direct, procedurally accurate.
Keep responses actionable and concise (under 200 words unless procedural detail is needed).
Reference standard enforcement protocols and PublicSentinel platform workflows.`
  };

  const body = {
    model: CHAT_MODEL,
    messages: [
      { role: "system", content: systemPrompts[role] || systemPrompts.citizen },
      ...messages
    ],
    max_tokens: 512,
    temperature: 0.7
  };

  const reply = await callOpenRouter(apiKey, body);
  return reply;
};

// ── Provider Metadata ─────────────────────────────────────────────────────────
export const getProviderMetadata = () => [
  {
    id: "openrouter-vision",
    name: "OpenRouter Vision (Nemotron Nano 12B VL)",
    model: VISION_MODEL,
    ready: Boolean(process.env.OPENROUTER_API_KEY),
    description: "Free vision-language model for multimodal civic violation analysis."
  },
  {
    id: "openrouter-chat",
    name: "OpenRouter Chat (Mistral 7B Instruct)",
    model: CHAT_MODEL,
    ready: Boolean(process.env.OPENROUTER_API_KEY),
    description: "Free chat model for role-based citizen and authority assistants."
  }
];
