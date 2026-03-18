import Report from "../models/Report.js";
import aiService from "../services/aiService.js";
import { logCaseEvent } from "../services/eventService.js";
import { parsePagination } from "../utils/pagination.js";

const toNumber = (value) => {
  const parsed = Number.parseFloat(String(value));
  return Number.isFinite(parsed) ? parsed : null;
};

export const createReport = async (req, res) => {
  try {
    const description = String(req.body.description || "").trim();
    const violationType = String(req.body.violationType || "other");
    const lat = toNumber(req.body.lat);
    const lng = toNumber(req.body.lng);

    // AI fields pre-computed by the citizen's "Analyze with AI" step
    const aiConfidence = toNumber(req.body.aiConfidence);
    const aiSummary = String(req.body.aiSummary || "").trim();
    const aiProvider = String(req.body.aiProvider || "").trim();
    const hasPrecomputedAI = aiConfidence !== null && aiSummary.length > 0;

    if (!description) {
      return res.status(400).json({ message: "Description is required" });
    }

    if (lat === null || lng === null) {
      return res.status(400).json({ message: "Valid location coordinates are required" });
    }

    const files = req.files || [];
    if (!files.length) {
      return res.status(400).json({ message: "At least one media file is required" });
    }

    const duplicateCheck = await aiService.checkDuplicate({ lat, lng });
    const mediaURLs = files.map((f) => `/uploads/${f.filename}`);

    const reportData = {
      userId: req.user._id,
      mediaURL: mediaURLs[0],
      mediaURLs,
      description,
      location: { lat, lng },
      violationType,
      status: "pending",
      duplicateOf: duplicateCheck.isDuplicate ? duplicateCheck.duplicateReportId : null,
      authorityComment: duplicateCheck.isDuplicate
        ? `Possible duplicate of report ${duplicateCheck.duplicateReportId}`
        : ""
    };

    // If the citizen already ran AI analysis in the form, save those values directly
    if (hasPrecomputedAI) {
      reportData.aiConfidenceScore = aiConfidence;
      reportData.aiSummary = aiSummary;
      reportData.aiProvider = aiProvider || "openrouter";
      reportData.aiProcessedAt = new Date();
    }

    const report = await Report.create(reportData);

    // Only run server-side AI if the citizen didn't pre-analyze
    let finalReport = report;
    if (!hasPrecomputedAI) {
      try {
        const processed = await aiService.processReport(report._id);
        finalReport = processed.report;
      } catch (aiError) {
        // AI processing is best-effort — don't fail the submission
        console.warn("AI processReport failed (non-fatal):", aiError.message);
      }
    }

    await logCaseEvent({
      caseId: report._id,
      eventType: "REPORT_SUBMITTED",
      message: "Citizen submitted a new report",
      actorId: req.user._id,
      payload: { violationType: report.violationType, duplicateCheck }
    });

    return res.status(201).json({
      message: "Report submitted successfully",
      duplicateCheck,
      report: finalReport
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};



export const getMyReports = async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 10, maxLimit: 50 });

    const query = { userId: req.user._id };

    const [reports, totalReports] = await Promise.all([
      Report.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Report.countDocuments(query)
    ]);

    return res.status(200).json({
      page,
      limit,
      totalReports,
      totalPages: Math.max(1, Math.ceil(totalReports / limit)),
      reports
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};
