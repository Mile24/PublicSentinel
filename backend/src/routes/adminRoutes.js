import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import roleMiddleware from "../middleware/roleMiddleware.js";
import {
  createAuthority,
  getAllAccounts,
  getAuthorities,
  getRoutingRules,
  updateAuthority,
  upsertRoutingRule
} from "../controllers/adminController.js";
import {
  createDepartment,
  getDepartments,
  updateDepartment
} from "../controllers/departmentController.js";

const router = express.Router();

router.use(authMiddleware, roleMiddleware("admin"));

router.get("/accounts", getAllAccounts);
router.get("/authorities", getAuthorities);
router.post("/authorities", createAuthority);
router.patch("/authorities/:id", updateAuthority);

router.get("/routing-rules", getRoutingRules);
router.post("/routing-rules", upsertRoutingRule);

router.get("/departments", getDepartments);
router.post("/departments", createDepartment);
router.patch("/departments/:id", updateDepartment);

export default router;
