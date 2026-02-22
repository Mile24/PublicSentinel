import mongoose from "mongoose";
import { TASK_PRIORITIES, TASK_STATUSES, TASK_TYPES } from "../constants/workflow.js";

const checkpointSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    status: { type: String, default: "logged" },
    note: { type: String, default: "" },
    at: { type: Date, default: Date.now },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }
  },
  { _id: false }
);

const proofAttachmentSchema = new mongoose.Schema(
  {
    label: { type: String, default: "Proof" },
    url: { type: String, default: "" },
    note: { type: String, default: "" },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    uploadedAt: { type: Date, default: Date.now }
  },
  { _id: false }
);

const caseTaskSchema = new mongoose.Schema(
  {
    caseId: { type: mongoose.Schema.Types.ObjectId, ref: "Report", required: true, index: true },
    fineId: { type: mongoose.Schema.Types.ObjectId, ref: "Fine", default: null, index: true },
    taskType: { type: String, enum: TASK_TYPES, required: true, index: true },
    status: { type: String, enum: TASK_STATUSES, default: "open", index: true },
    priority: { type: String, enum: TASK_PRIORITIES, default: "medium", index: true },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    assignedDepartmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Department", required: true, index: true },
    dueAt: { type: Date, default: null },
    externalRef: { type: String, default: "" },
    closureNote: { type: String, default: "" },
    checkpoints: { type: [checkpointSchema], default: [] },
    proofAttachments: { type: [proofAttachmentSchema], default: [] },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} }
  },
  { timestamps: true }
);

caseTaskSchema.index({ caseId: 1, taskType: 1, status: 1 });
caseTaskSchema.index({ assignedDepartmentId: 1, taskType: 1, status: 1 });

export default mongoose.model("CaseTask", caseTaskSchema);
