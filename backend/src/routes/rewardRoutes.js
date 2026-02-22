import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import { getLeaderboard, getMyRewards } from "../controllers/rewardController.js";

const router = express.Router();

router.get("/my-rewards", authMiddleware, getMyRewards);
router.get("/leaderboard", authMiddleware, getLeaderboard);

export default router;
