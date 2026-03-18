import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import { citizenChat, authorityChat } from "../controllers/chatbotController.js";

const router = express.Router();

router.use(authMiddleware);

// Citizen legal assistant chatbot
router.post("/citizen", citizenChat);

// Authority ops assistant chatbot
router.post("/authority", authorityChat);

export default router;
