import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import roleMiddleware from "../middleware/roleMiddleware.js";
import { createTaskForCase, getTasksForCase } from "../controllers/taskController.js";

const router = express.Router();

router.use(authMiddleware, roleMiddleware("admin", "authority"));

router.post("/:caseId/tasks", createTaskForCase);
router.get("/:caseId/tasks", getTasksForCase);

export default router;
