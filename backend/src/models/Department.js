import mongoose from "mongoose";

const departmentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, trim: true, uppercase: true, unique: true },
    slaHours: { type: Number, default: 72, min: 1 },
    active: { type: Boolean, default: true, index: true },
    routingRules: {
      type: [String],
      default: []
    }
  },
  { timestamps: true }
);

export default mongoose.model("Department", departmentSchema);
