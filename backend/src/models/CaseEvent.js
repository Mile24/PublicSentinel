import mongoose from "mongoose";

const caseEventSchema = new mongoose.Schema(
  {
    caseId: { type: mongoose.Schema.Types.ObjectId, ref: "Report", required: true, index: true },
    taskId: { type: mongoose.Schema.Types.ObjectId, ref: "CaseTask", default: null, index: true },
    fineId: { type: mongoose.Schema.Types.ObjectId, ref: "Fine", default: null, index: true },
    eventType: { type: String, required: true, index: true },
    message: { type: String, default: "" },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    payload: { type: mongoose.Schema.Types.Mixed, default: {} }
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

caseEventSchema.index({ caseId: 1, createdAt: -1 });

export default mongoose.model("CaseEvent", caseEventSchema);
