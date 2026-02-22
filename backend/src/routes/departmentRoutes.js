import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import { getDepartments } from "../controllers/departmentController.js";

const router = express.Router();

router.get("/", authMiddleware, getDepartments);

export default router;
