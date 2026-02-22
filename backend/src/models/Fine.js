import mongoose from "mongoose";

const paymentEvidenceSchema = new mongoose.Schema(
  {
    label: { type: String, default: "Receipt" },
    url: { type: String, default: "" },
    note: { type: String, default: "" },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    uploadedAt: { type: Date, default: Date.now }
  },
  { _id: false }
);

const offenderReferenceSchema = new mongoose.Schema(
  {
    identifierType: { type: String, default: "" },
    identifierHash: { type: String, default: "" },
    identifierMasked: { type: String, default: "" }
  },
  { _id: false }
);

const fineSchema = new mongoose.Schema(
  {
    reportId: { type: mongoose.Schema.Types.ObjectId, ref: "Report", required: true, unique: true, index: true },
    liablePartyType: {
      type: String,
      enum: ["platform_user", "external_offender"],
      default: "external_offender",
      index: true
    },
    liableUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    offenderReference: { type: offenderReferenceSchema, default: () => ({}) },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: "USD" },
    status: {
      type: String,
      enum: ["draft", "pending", "paid", "waived", "cancelled", "overdue"],
      default: "draft",
      index: true
    },
    dueDate: { type: Date, default: null },
    collectionMode: { type: String, enum: ["online", "manual"], default: "online", index: true },
    collectionTaskId: { type: mongoose.Schema.Types.ObjectId, ref: "CaseTask", default: null },
    paymentEvidence: { type: [paymentEvidenceSchema], default: [] },
    paidAt: { type: Date, default: null },
    paymentGateway: { type: String, default: null },
    transactionRef: { type: String, default: null }
  },
  { timestamps: true }
);

fineSchema.index({ liableUserId: 1, status: 1 });
fineSchema.index({ collectionTaskId: 1 });

export default mongoose.model("Fine", fineSchema);
