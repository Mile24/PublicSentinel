import dotenv from "dotenv";
import path from "path";
import bcrypt from "bcryptjs";
import { fileURLToPath } from "url";
import mongoose from "mongoose";
import Department from "../models/Department.js";
import User from "../models/User.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const createUser = async (name, email, role, rawPassword, authorityProfile = undefined) => {
  const password = await bcrypt.hash(rawPassword, 10);
  await User.updateOne(
    { email },
    { name, email, password, role, isActive: true, authorityProfile },
    { upsert: true }
  );
};

const run = async () => {
  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is not configured");
  }

  await mongoose.connect(process.env.MONGO_URI);

  const trafficDepartment = await Department.findOneAndUpdate(
    { code: "TRAFFIC" },
    { name: "Traffic Enforcement", code: "TRAFFIC", slaHours: 48, active: true },
    { upsert: true, new: true }
  );

  await createUser("PublicSentinel Admin", "admin@publicsentinel.local", "admin", process.env.SEED_ADMIN_PASSWORD || "Admin@123");
  await createUser(
    "PublicSentinel Authority",
    "authority@publicsentinel.local",
    "authority",
    process.env.SEED_AUTHORITY_PASSWORD || "Authority@123",
    {
      departmentId: trafficDepartment._id,
      specializations: ["investigation", "manual_collection"],
      capacityLimit: 10,
      isAssignable: true
    }
  );
  await createUser("PublicSentinel Citizen", "citizen@publicsentinel.local", "citizen", process.env.SEED_CITIZEN_PASSWORD || "Citizen@123");

  console.log("Fixed users created");
  process.exit(0);
};

run().catch((error) => {
  console.error("Seed failed", error.message);
  process.exit(1);
});
