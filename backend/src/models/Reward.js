import mongoose from "mongoose";

const rewardSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    reportId: { type: mongoose.Schema.Types.ObjectId, ref: "Report", default: null },
    type: { type: String, enum: ["points", "badge"], required: true },
    value: { type: mongoose.Schema.Types.Mixed, required: true },
    description: { type: String, default: "" }
  },
  { timestamps: true }
);

export default mongoose.model("Reward", rewardSchema);
