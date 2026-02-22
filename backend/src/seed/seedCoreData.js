import dotenv from "dotenv";
import path from "path";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { fileURLToPath } from "url";
import Department from "../models/Department.js";
import User from "../models/User.js";
import Report from "../models/Report.js";
import Reward from "../models/Reward.js";
import Fine from "../models/Fine.js";
import RoutingRule from "../models/RoutingRule.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const usersToSeed = [
  {
    name: "PublicSentinel Admin",
    email: "admin@publicsentinel.local",
    role: "admin",
    password: process.env.SEED_ADMIN_PASSWORD || "Admin@123",
    trustScore: 0,
    rewardPoints: 0,
    badges: []
  },
  {
    name: "City Authority",
    email: "authority@publicsentinel.local",
    role: "authority",
    password: process.env.SEED_AUTHORITY_PASSWORD || "Authority@123",
    trustScore: 0,
    rewardPoints: 0,
    badges: []
  },
  {
    name: "Trusted Citizen",
    email: "citizen@publicsentinel.local",
    role: "citizen",
    password: process.env.SEED_CITIZEN_PASSWORD || "Citizen@123",
    trustScore: 3,
    rewardPoints: 150,
    badges: ["First Report"]
  }
];

const upsertUser = async (userDef) => {
  const hashed = await bcrypt.hash(userDef.password, 10);
  await User.updateOne(
    { email: userDef.email },
    {
      name: userDef.name,
      email: userDef.email,
      role: userDef.role,
      password: hashed,
      trustScore: userDef.trustScore,
      rewardPoints: userDef.rewardPoints,
      badges: userDef.badges,
      isActive: true,
      authorityProfile: userDef.authorityProfile || undefined
    },
    { upsert: true }
  );

  return User.findOne({ email: userDef.email });
};

const seedCoreData = async () => {
  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is not configured");
  }

  await mongoose.connect(process.env.MONGO_URI);

  const trafficDepartment = await Department.findOneAndUpdate(
    { code: "TRAFFIC" },
    { name: "Traffic Enforcement", code: "TRAFFIC", slaHours: 48, active: true },
    { upsert: true, new: true }
  );

  await RoutingRule.updateOne(
    { taskType: "investigation", violationType: "*" },
    {
      name: "Default investigation routing",
      taskType: "investigation",
      violationType: "*",
      departmentId: trafficDepartment._id,
      priority: 10,
      active: true
    },
    { upsert: true }
  );

  await RoutingRule.updateOne(
    { taskType: "manual_collection", violationType: "*" },
    {
      name: "Default manual collection routing",
      taskType: "manual_collection",
      violationType: "*",
      departmentId: trafficDepartment._id,
      priority: 10,
      active: true
    },
    { upsert: true }
  );

  const seededUsers = [];
  for (const userDef of usersToSeed) {
    if (userDef.role === "authority") {
      userDef.authorityProfile = {
        departmentId: trafficDepartment._id,
        specializations: ["investigation", "manual_collection"],
        capacityLimit: 10,
        isAssignable: true
      };
    }
    const user = await upsertUser(userDef);
    seededUsers.push(user);
  }

  const citizen = seededUsers.find((entry) => entry.role === "citizen");
  const authority = seededUsers.find((entry) => entry.role === "authority");

  const offenderPassword = await bcrypt.hash("Offender@123", 10);
  await User.updateOne(
    { email: "offender@publicsentinel.local" },
    {
      name: "Known Offender",
      email: "offender@publicsentinel.local",
      role: "citizen",
      password: offenderPassword,
      trustScore: 0,
      rewardPoints: 0,
      badges: [],
      isActive: true
    },
    { upsert: true }
  );
  const offender = await User.findOne({ email: "offender@publicsentinel.local" });

  const report = await Report.findOneAndUpdate(
    { description: "Seeded sample violation" },
    {
      userId: citizen._id,
      mediaURL: "/uploads/seed-placeholder.jpg",
      description: "Seeded sample violation",
      location: { lat: 40.7128, lng: -74.006 },
      violationType: "signal_violation",
      status: "accepted",
      aiConfidenceScore: 0.93,
      aiSummary: "Seeded AI summary",
      aiProvider: "stub",
      aiProcessedAt: new Date(),
      reviewedBy: authority._id,
      reviewedAt: new Date(),
      authorityComment: "Seeded accepted report"
    },
    { upsert: true, new: true }
  );

  await Reward.updateOne(
    { userId: citizen._id, reportId: report._id, type: "points" },
    {
      userId: citizen._id,
      reportId: report._id,
      type: "points",
      value: 50,
      description: "Seeded reward for accepted report"
    },
    { upsert: true }
  );

  await Fine.updateOne(
    { reportId: report._id },
    {
      liablePartyType: "platform_user",
      liableUserId: offender._id,
      reportId: report._id,
      amount: 120,
      status: "pending",
      dueDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      currency: "USD",
      collectionMode: "online"
    },
    { upsert: true }
  );

  console.log("Core seed data ready");
  process.exit(0);
};

seedCoreData().catch((error) => {
  console.error("Core seed failed", error.message);
  process.exit(1);
});
