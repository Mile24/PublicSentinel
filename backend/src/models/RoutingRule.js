import mongoose from "mongoose";
import { TASK_TYPES } from "../constants/workflow.js";

const routingRuleSchema = new mongoose.Schema(
  {
    name: { type: String, default: "" },
    taskType: { type: String, enum: TASK_TYPES, required: true, index: true },
    violationType: { type: String, default: "*", index: true },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Department", required: true, index: true },
    priority: { type: Number, default: 100, min: 0, index: true },
    active: { type: Boolean, default: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }
  },
  { timestamps: true }
);

routingRuleSchema.index({ taskType: 1, violationType: 1, priority: 1, active: 1 });

export default mongoose.model("RoutingRule", routingRuleSchema);
