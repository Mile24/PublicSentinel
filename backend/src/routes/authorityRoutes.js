import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import roleMiddleware from "../middleware/roleMiddleware.js";
import {
  getAllReports,
  getHeatmapData,
  getPriorityReports,
  getReportById,
  getReportHistory,
  getUserTrustScore,
  updateReportStatus
} from "../controllers/authorityController.js";
import { getDepartmentTasks, getMyTasks } from "../controllers/taskController.js";

const router = express.Router();

router.use(authMiddleware, roleMiddleware("admin", "authority"));

router.get("/reports/priority", getPriorityReports);
router.get("/analytics/heatmap", getHeatmapData);
router.get("/tasks/my", getMyTasks);
router.get("/tasks/department/:departmentId", getDepartmentTasks);
router.get("/reports", getAllReports);
router.get("/reports/:reportId/history", getReportHistory);
router.get("/reports/:reportId", getReportById);
router.put("/reports/:reportId/status", updateReportStatus);
router.get("/users/:userId/trust-score", getUserTrustScore);

export default router;
