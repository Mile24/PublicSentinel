import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import roleMiddleware from "../middleware/roleMiddleware.js";
import { checkDuplicate, classifyReport, getProviders, processReport } from "../controllers/aiController.js";

const router = express.Router();

router.use(authMiddleware);

router.get("/providers", getProviders);
router.post("/classify-report", classifyReport);
router.post("/check-duplicate", checkDuplicate);
router.post("/process-report", roleMiddleware("admin", "authority"), processReport);

export default router;
