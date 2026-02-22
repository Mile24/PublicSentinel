import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import roleMiddleware from "../middleware/roleMiddleware.js";
import { updateTrustScore } from "../controllers/trustController.js";

const router = express.Router();

router.post("/update", authMiddleware, roleMiddleware("admin", "authority"), updateTrustScore);

export default router;
