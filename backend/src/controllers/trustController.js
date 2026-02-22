import Report from "../models/Report.js";
import User from "../models/User.js";
import aiService from "../services/aiService.js";

export const updateTrustScore = async (req, res) => {
  try {
    const reportId = String(req.body.reportId || "").trim();
    const decision = String(req.body.decision || "").trim();

    if (!reportId || !decision) {
      return res.status(400).json({ message: "reportId and decision are required" });
    }

    const report = await Report.findById(reportId);
    if (!report) {
      return res.status(404).json({ message: "Report not found" });
    }

    const user = await User.findById(report.userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const delta = await aiService.scoreTrustImpact(report, decision);
    user.trustScore = Math.max(0, user.trustScore + delta);
    await user.save();

    return res.status(200).json({
      message: "Trust score updated",
      trustScore: user.trustScore,
      delta
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};
