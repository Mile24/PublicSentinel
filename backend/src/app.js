import path from "path";
import { fileURLToPath } from "url";
import cors from "cors";
import express from "express";

import aiRoutes from "./routes/aiRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import authorityRoutes from "./routes/authorityRoutes.js";
import caseRoutes from "./routes/caseRoutes.js";
import chatbotRoutes from "./routes/chatbotRoutes.js";
import departmentRoutes from "./routes/departmentRoutes.js";
import finesRoutes from "./routes/finesRoutes.js";
import reportRoutes from "./routes/reportRoutes.js";
import rewardRoutes from "./routes/rewardRoutes.js";
import taskRoutes from "./routes/taskRoutes.js";
import trustRoutes from "./routes/trustRoutes.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

app.use(cors());
app.use(express.json({ limit: "5mb" }));
app.use(express.urlencoded({ extended: true }));

app.use("/uploads", express.static(path.resolve(__dirname, "../uploads")));

app.get("/", (req, res) => {
  res.status(200).json({ service: "PublicSentinel API", status: "ok" });
});

app.use("/api/auth", authRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/authority", authorityRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/cases", caseRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/departments", departmentRoutes);
app.use("/api/rewards", rewardRoutes);
app.use("/api/fines", finesRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/trust", trustRoutes);
app.use("/api/chat", chatbotRoutes);

app.use((req, res) => {
  res.status(404).json({ message: "Route not found" });
});

app.use((error, req, res, next) => {
  const statusCode = res.statusCode >= 400 ? res.statusCode : 500;
  res.status(statusCode).json({ message: error.message || "Unexpected server error" });
});

export default app;
