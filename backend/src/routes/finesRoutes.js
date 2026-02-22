import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import roleMiddleware from "../middleware/roleMiddleware.js";
import {
  getMyFines,
  payFine,
  startManualCollection,
  validateManualPaymentProof
} from "../controllers/finesController.js";

const router = express.Router();

router.get("/my-fines", authMiddleware, getMyFines);
router.post("/:fineId/pay", authMiddleware, payFine);
router.post("/:fineId/manual-collect", authMiddleware, roleMiddleware("admin", "authority"), startManualCollection);
router.post(
  "/:fineId/validate-payment-proof",
  authMiddleware,
  roleMiddleware("admin", "authority"),
  validateManualPaymentProof
);

export default router;
