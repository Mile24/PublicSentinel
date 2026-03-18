import mongoose from "mongoose";

const reportSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    mediaURL: { type: String, required: true },
    mediaURLs: { type: [String], default: [] },
    description: { type: String, required: true, trim: true },
    location: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true }
    },
    violationType: {
      type: String,
      enum: [
        "helmet_violation",
        "seatbelt_violation",
        "mobile_usage",
        "signal_violation",
        "parking_violation",
        "speeding",
        "wrong_side",
        "littering",
        "noise_pollution",
        "public_smoking",
        "other"
      ],
      default: "other"
    },
    status: {
      type: String,
      enum: ["pending", "accepted", "rejected", "more_info"],
      default: "pending",
      index: true
    },
    aiConfidenceScore: { type: Number, default: 0 },
    aiSummary: { type: String, default: "" },
    aiProvider: { type: String, default: "stub" },
    aiProcessedAt: { type: Date },
    duplicateOf: { type: mongoose.Schema.Types.ObjectId, ref: "Report", default: null },
    authorityComment: { type: String, default: "" },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    reviewedAt: { type: Date, default: null }
  },
  { timestamps: true }
);

reportSchema.index({ createdAt: -1 });
reportSchema.index({ "location.lat": 1, "location.lng": 1 });

export default mongoose.model("Report", reportSchema);
