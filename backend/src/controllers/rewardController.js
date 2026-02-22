import Reward from "../models/Reward.js";
import User from "../models/User.js";
import Report from "../models/Report.js";

export const getMyRewards = async (req, res) => {
  try {
    const rewards = await Reward.find({ userId: req.user._id }).sort({ createdAt: -1 });
    return res.status(200).json(rewards);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const getLeaderboard = async (req, res) => {
  try {
    const users = await User.find({ role: "citizen" })
      .select("name rewardPoints trustScore badges")
      .sort({ rewardPoints: -1, trustScore: -1 })
      .limit(20)
      .lean();

    const userIds = users.map((user) => user._id);

    const acceptedCounts = await Report.aggregate([
      { $match: { userId: { $in: userIds }, status: "accepted" } },
      { $group: { _id: "$userId", count: { $sum: 1 } } }
    ]);

    const acceptedByUser = new Map(acceptedCounts.map((row) => [String(row._id), row.count]));

    const leaderboard = users.map((user, index) => ({
      userId: user._id,
      userName: user.name,
      points: user.rewardPoints,
      trustScore: user.trustScore,
      badges: user.badges.length,
      confirmedReports: acceptedByUser.get(String(user._id)) || 0,
      rank: index + 1
    }));

    return res.status(200).json({ leaderboard });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};
