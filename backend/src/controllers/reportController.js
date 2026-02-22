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

    if (!description) {
      return res.status(400).json({ message: "Description is required" });
    }

    if (lat === null || lng === null) {
      return res.status(400).json({ message: "Valid location coordinates are required" });
    }

    if (!req.file) {
      return res.status(400).json({ message: "Media file is required" });
    }

    const duplicateCheck = await aiService.checkDuplicate({ lat, lng });

    const report = await Report.create({
      userId: req.user._id,
      mediaURL: `/uploads/${req.file.filename}`,
      description,
      location: { lat, lng },
      violationType,
      status: "pending",
      aiProvider: "stub",
      duplicateOf: duplicateCheck.isDuplicate ? duplicateCheck.duplicateReportId : null,
      authorityComment: duplicateCheck.isDuplicate
        ? `Possible duplicate of report ${duplicateCheck.duplicateReportId}`
        : ""
    });

    const processed = await aiService.processReport(report._id);

    await logCaseEvent({
      caseId: report._id,
      eventType: "REPORT_SUBMITTED",
      message: "Citizen submitted a new report",
      actorId: req.user._id,
      payload: {
        violationType: report.violationType,
        duplicateCheck
      }
    });

    return res.status(201).json({
      message: "Report submitted successfully",
      duplicateCheck,
      report: processed.report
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
