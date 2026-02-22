import mongoose from "mongoose";

const authorityProfileSchema = new mongoose.Schema(
  {
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Department", default: null },
    specializations: {
      type: [String],
      enum: ["investigation", "manual_collection", "field_verification"],
      default: []
    },
    capacityLimit: { type: Number, default: 10, min: 1 },
    isAssignable: { type: Boolean, default: true }
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true },
    role: { type: String, enum: ["citizen", "authority", "admin"], default: "citizen" },
    trustScore: { type: Number, default: 0, min: 0, index: true },
    badges: { type: [String], default: [] },
    rewardPoints: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true, index: true },
    authorityProfile: { type: authorityProfileSchema, default: undefined },
    lastLoginAt: { type: Date, default: null }
  },
  { timestamps: true }
);

userSchema.index({ "authorityProfile.departmentId": 1 });

export default mongoose.model("User", userSchema);
