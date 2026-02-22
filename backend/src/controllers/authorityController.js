import Report from "../models/Report.js";
import Reward from "../models/Reward.js";
import User from "../models/User.js";
import Fine from "../models/Fine.js";
import mongoose from "mongoose";
import { parsePagination } from "../utils/pagination.js";
import { logCaseEvent } from "../services/eventService.js";

const FINE_BY_TYPE = {
  speeding: 150,
  signal_violation: 120,
  mobile_usage: 100,
  parking_violation: 80,
  helmet_violation: 60,
  seatbelt_violation: 60,
  other: 50
};

const ensureFine = async (report, options = {}) => {
  const existing = await Fine.findOne({ reportId: report._id });
  if (existing) {
    return existing;
  }

  const amount = FINE_BY_TYPE[report.violationType] ?? FINE_BY_TYPE.other;
  const dueDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
  const liableUserId = options.liableUserId || null;
  const liablePartyType = liableUserId ? "platform_user" : "external_offender";
  const collectionMode = options.collectionMode || (liableUserId ? "online" : "manual");
  const status = liableUserId ? "pending" : "draft";

  return Fine.create({
    reportId: report._id,
    liablePartyType,
    liableUserId,
    offenderReference: options.offenderReference || {},
    amount,
    dueDate,
    status,
    collectionMode
  });
};

const addBadgeIfMissing = async (user, badgeName, description) => {
  if (user.badges.includes(badgeName)) {
    return;
  }
  user.badges.push(badgeName);
  await Reward.create({
    userId: user._id,
    type: "badge",
    value: badgeName,
    description
  });
};

const applyDecisionEffects = async (report, previousStatus, nextStatus, fineOptions = {}) => {
  const user = await User.findById(report.userId);
  if (!user) {
    return null;
  }

  let trustDelta = 0;
  let rewardDelta = 0;

  if (previousStatus !== "accepted" && nextStatus === "accepted") {
    trustDelta += 1;
    rewardDelta += 50;

    await Reward.create({
      userId: user._id,
      reportId: report._id,
      type: "points",
      value: 50,
      description: `Report accepted: ${report.violationType}`
    });

    await ensureFine(report, fineOptions);
  }

  if (previousStatus === "accepted" && nextStatus !== "accepted") {
    trustDelta -= 1;
    rewardDelta -= 50;

    await Reward.create({
      userId: user._id,
      reportId: report._id,
      type: "points",
      value: -50,
      description: "Accepted report reverted"
    });

    const existingFine = await Fine.findOne({ reportId: report._id });
    if (existingFine && ["draft", "pending", "overdue"].includes(existingFine.status)) {
      existingFine.status = "cancelled";
      await existingFine.save();
    }
  }

  if (previousStatus !== "rejected" && nextStatus === "rejected" && previousStatus !== "accepted") {
    trustDelta -= 1;
  }

  user.trustScore = Math.max(0, user.trustScore + trustDelta);
  user.rewardPoints = Math.max(0, user.rewardPoints + rewardDelta);

  const acceptedCount = await Report.countDocuments({ userId: user._id, status: "accepted" });
  if (acceptedCount >= 1) {
    await addBadgeIfMissing(user, "First Report", "Awarded for your first accepted report");
  }
  if (acceptedCount >= 5) {
    await addBadgeIfMissing(user, "Trusted Reporter", "Awarded for 5 accepted reports");
  }

  await user.save();
  return user;
};

export const getAllReports = async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 20, maxLimit: 100 });
    const { status, fromDate, toDate } = req.query;

    const query = {};

    if (status) {
      query.status = status;
    }

    if (fromDate || toDate) {
      query.createdAt = {};
      if (fromDate) {
        query.createdAt.$gte = new Date(fromDate);
      }
      if (toDate) {
        query.createdAt.$lte = new Date(toDate);
      }
    }

    const [reports, totalReports] = await Promise.all([
      Report.find(query)
        .populate("userId", "name email trustScore")
        .populate("reviewedBy", "name role")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Report.countDocuments(query)
    ]);

    const reportIds = reports.map((report) => report._id);
    const fines = reportIds.length
      ? await Fine.find({ reportId: { $in: reportIds } })
          .select("_id reportId status collectionMode liablePartyType")
          .lean()
      : [];
    const fineByReportId = new Map(fines.map((fine) => [String(fine.reportId), fine]));
    const reportsWithFine = reports.map((report) => {
      const reportObject = report.toObject();
      return {
        ...reportObject,
        fine: fineByReportId.get(String(report._id)) || null
      };
    });

    return res.status(200).json({
      page,
      limit,
      totalReports,
      totalPages: Math.max(1, Math.ceil(totalReports / limit)),
      reports: reportsWithFine
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const getPriorityReports = async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 20, maxLimit: 100 });
    const status = req.query.status;

    const matchStage = {};
    if (status) {
      matchStage.status = status;
    }

    const reports = await Report.aggregate([
      { $match: matchStage },
      {
        $lookup: {
          from: "users",
          localField: "userId",
          foreignField: "_id",
          as: "user"
        }
      },
      { $unwind: "$user" },
      { $sort: { "user.trustScore": -1, createdAt: -1 } },
      { $skip: skip },
      { $limit: limit },
      {
        $project: {
          description: 1,
          status: 1,
          violationType: 1,
          aiConfidenceScore: 1,
          createdAt: 1,
          location: 1,
          mediaURL: 1,
          userId: "$user._id",
          reporterName: "$user.name",
          reporterTrustScore: "$user.trustScore"
        }
      }
    ]);

    return res.status(200).json({ page, limit, reports });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const getReportById = async (req, res) => {
  try {
    const report = await Report.findById(req.params.reportId)
      .populate("userId", "name email trustScore")
      .populate("reviewedBy", "name role");

    if (!report) {
      return res.status(404).json({ message: "Report not found" });
    }

    return res.status(200).json(report);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const getReportHistory = async (req, res) => {
  try {
    const report = await Report.findById(req.params.reportId)
      .select("status authorityComment reviewedBy reviewedAt createdAt updatedAt")
      .populate("reviewedBy", "name role");

    if (!report) {
      return res.status(404).json({ message: "Report not found" });
    }

    return res.status(200).json(report);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const updateReportStatus = async (req, res) => {
  try {
    const status = String(req.body.status || "");
    const comment = String(req.body.comment || "").trim();
    const liableUserId = req.body.liableUserId || null;
    const offenderReference = req.body.offenderReference && typeof req.body.offenderReference === "object"
      ? {
          identifierType: String(req.body.offenderReference.identifierType || ""),
          identifierHash: String(req.body.offenderReference.identifierHash || ""),
          identifierMasked: String(req.body.offenderReference.identifierMasked || "")
        }
      : {};
    const requestedCollectionMode = String(req.body.collectionMode || "").trim();

    if (!["accepted", "rejected", "more_info"].includes(status)) {
      return res.status(400).json({ message: "Invalid status" });
    }

    if (liableUserId && !mongoose.isValidObjectId(liableUserId)) {
      return res.status(400).json({ message: "liableUserId must be a valid user id" });
    }

    const report = await Report.findById(req.params.reportId);
    if (!report) {
      return res.status(404).json({ message: "Report not found" });
    }

    const previousStatus = report.status;

    if (status === "accepted" && liableUserId) {
      const liableUser = await User.findById(liableUserId).select("_id");
      if (!liableUser) {
        return res.status(400).json({ message: "liableUserId user not found" });
      }
    }

    report.status = status;
    report.authorityComment = comment;
    report.reviewedBy = req.user._id;
    report.reviewedAt = new Date();

    await report.save();

    const user = await applyDecisionEffects(report, previousStatus, status, {
      liableUserId,
      offenderReference,
      collectionMode: ["online", "manual"].includes(requestedCollectionMode)
        ? requestedCollectionMode
        : undefined
    });

    await logCaseEvent({
      caseId: report._id,
      eventType: "REPORT_STATUS_UPDATED",
      message: `Report decision updated to ${status}`,
      actorId: req.user._id,
      payload: {
        previousStatus,
        nextStatus: status,
        comment,
        liableUserId: liableUserId || null,
        offenderReference
      }
    });

    return res.status(200).json({
      message: "Report status updated",
      report,
      user: user
        ? {
            id: user._id,
            trustScore: user.trustScore,
            rewardPoints: user.rewardPoints,
            badges: user.badges
          }
        : null
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const getUserTrustScore = async (req, res) => {
  try {
    const user = await User.findById(req.params.userId).select("name email trustScore rewardPoints badges");

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    return res.status(200).json(user);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const getHeatmapData = async (req, res) => {
  try {
    const reports = await Report.find({ status: "accepted" })
      .select("location violationType createdAt")
      .lean();

    return res.status(200).json(reports);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};
