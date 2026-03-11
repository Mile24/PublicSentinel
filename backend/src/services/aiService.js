import Report from "../models/Report.js";
import {
  classifyReport as classifyWithStub,
  scoreTrustImpact as scoreTrustImpactWithStub,
  getProviderMetadata as getStubMetadata
} from "../ai/providers/stubProvider.js";
import {
  classifyReport as classifyWithOpenRouter,
  scoreTrustImpact as scoreTrustImpactWithOpenRouter,
  getProviderMetadata as getOpenRouterMetadata,
  chat as chatWithOpenRouter
} from "../ai/providers/openrouterProvider.js";

const useOpenRouter = () => Boolean(process.env.OPENROUTER_API_KEY);

const getProviderMetadata = () =>
  useOpenRouter() ? getOpenRouterMetadata() : getStubMetadata();

const findDuplicateReport = async (reportLike, excludeId = null) => {
  const lat = Number(reportLike.location?.lat ?? reportLike.lat);
  const lng = Number(reportLike.location?.lng ?? reportLike.lng);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }

  const nearbyThreshold = 0.001;
  const since = new Date(Date.now() - 2 * 60 * 60 * 1000);

  const query = {
    "location.lat": { $gte: lat - nearbyThreshold, $lte: lat + nearbyThreshold },
    "location.lng": { $gte: lng - nearbyThreshold, $lte: lng + nearbyThreshold },
    createdAt: { $gte: since },
    status: { $ne: "rejected" }
  };

  if (excludeId) {
    query._id = { $ne: excludeId };
  }

  return Report.findOne(query).select("_id createdAt userId").lean();
};

// imagePaths: single path string OR array of paths
const classifyReport = async (reportLike, imagePaths = null) => {
  if (useOpenRouter()) {
    return classifyWithOpenRouter(reportLike, imagePaths);
  }
  return classifyWithStub(reportLike);
};

// role: "citizen" | "authority"
// messages: [{role: "user"|"assistant", content: string}]
const chat = async (role, messages) => {
  if (useOpenRouter()) {
    return chatWithOpenRouter(role, messages);
  }
  return "Chatbot is unavailable without an OpenRouter API key.";
};

const checkDuplicate = async (reportLike, excludeId = null) => {
  const duplicate = await findDuplicateReport(reportLike, excludeId);
  if (!duplicate) {
    return { isDuplicate: false, duplicateReportId: null };
  }

  return {
    isDuplicate: true,
    duplicateReportId: String(duplicate._id)
  };
};

const scoreTrustImpact = async (reportLike, decision) => {
  if (useOpenRouter()) {
    return scoreTrustImpactWithOpenRouter(reportLike, decision);
  }
  return scoreTrustImpactWithStub(reportLike, decision);
};

const processReport = async (reportId) => {
  const report = await Report.findById(reportId);
  if (!report) {
    throw new Error("Report not found");
  }

  const classification = await classifyReport(report);
  const duplicateCheck = await checkDuplicate(report, report._id);

  report.violationType = report.violationType === "other"
    ? classification.violationType
    : report.violationType;
  report.aiConfidenceScore = classification.confidence;
  report.aiSummary = classification.summary;
  report.aiProvider = classification.provider;
  report.aiProcessedAt = new Date();

  if (duplicateCheck.isDuplicate && !report.duplicateOf) {
    report.duplicateOf = duplicateCheck.duplicateReportId;
    if (!report.authorityComment) {
      report.authorityComment = `Possible duplicate of report ${duplicateCheck.duplicateReportId}`;
    }
  }

  await report.save();

  return {
    report,
    classification,
    duplicateCheck
  };
};

const getProviders = async () => {
  return getProviderMetadata();
};

export default {
  classifyReport,
  checkDuplicate,
  scoreTrustImpact,
  processReport,
  getProviders,
  chat
};
