import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import roleMiddleware from "../middleware/roleMiddleware.js";
import { addTaskProof, reassignTask, updateTaskStatus } from "../controllers/taskController.js";

const router = express.Router();

router.use(authMiddleware, roleMiddleware("admin", "authority"));

router.patch("/:taskId/status", updateTaskStatus);
router.patch("/:taskId/reassign", reassignTask);
router.post("/:taskId/proof", addTaskProof);

export default router;
