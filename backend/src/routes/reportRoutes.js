import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import upload from "../middleware/uploadMiddleware.js";
import { createReport, getMyReports } from "../controllers/reportController.js";

const router = express.Router();

router.post("/", authMiddleware, upload.array("media", 6), createReport);
router.get("/my-reports", authMiddleware, getMyReports);

export default router;
