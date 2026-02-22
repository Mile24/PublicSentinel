import bcrypt from "bcryptjs";
import CaseTask from "../models/CaseTask.js";
import Department from "../models/Department.js";
import RoutingRule from "../models/RoutingRule.js";
import User from "../models/User.js";

const sanitizeAuthority = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  isActive: user.isActive,
  authorityProfile: user.authorityProfile || null
});

const validateSpecializations = (value) => {
  const allowed = ["investigation", "manual_collection", "field_verification"];
  const list = Array.isArray(value) ? value : [];
  return list.filter((item) => allowed.includes(item));
};

const ensureDepartmentExists = async (departmentId) => {
  if (!departmentId) {
    return null;
  }
  const department = await Department.findById(departmentId).select("_id");
  if (!department) {
    throw new Error("Department not found");
  }
  return department._id;
};

export const createAuthority = async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const specializations = validateSpecializations(req.body.specializations);
    const capacityLimit = Number.parseInt(String(req.body.capacityLimit || "10"), 10);
    const isAssignable = req.body.isAssignable !== false;
    const departmentId = req.body.departmentId || null;

    if (!name || !email || !password) {
      return res.status(400).json({ message: "name, email, and password are required" });
    }

    if (password.length < 8) {
      return res.status(400).json({ message: "Password must be at least 8 characters" });
    }

    const existing = await User.findOne({ email }).select("_id");
    if (existing) {
      return res.status(409).json({ message: "User already exists" });
    }

    const resolvedDepartmentId = await ensureDepartmentExists(departmentId);
    const hashed = await bcrypt.hash(password, 10);

    const authority = await User.create({
      name,
      email,
      password: hashed,
      role: "authority",
      isActive: true,
      authorityProfile: {
        departmentId: resolvedDepartmentId,
        specializations,
        capacityLimit: Number.isFinite(capacityLimit) && capacityLimit > 0 ? capacityLimit : 10,
        isAssignable
      }
    });

    return res.status(201).json({
      message: "Authority account created",
      authority: sanitizeAuthority(authority)
    });
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
};

export const updateAuthority = async (req, res) => {
  try {
    const authority = await User.findOne({ _id: req.params.id, role: "authority" });
    if (!authority) {
      return res.status(404).json({ message: "Authority not found" });
    }

    if (req.body.name !== undefined) {
      authority.name = String(req.body.name || "").trim() || authority.name;
    }

    if (req.body.email !== undefined) {
      authority.email = String(req.body.email || "").trim().toLowerCase() || authority.email;
    }

    if (req.body.password) {
      const newPassword = String(req.body.password);
      if (newPassword.length < 8) {
        return res.status(400).json({ message: "Password must be at least 8 characters" });
      }
      authority.password = await bcrypt.hash(newPassword, 10);
    }

    if (req.body.isActive !== undefined) {
      authority.isActive = Boolean(req.body.isActive);
    }

    const authorityProfile = authority.authorityProfile || {};
    if (req.body.departmentId !== undefined) {
      authorityProfile.departmentId = await ensureDepartmentExists(req.body.departmentId || null);
    }
    if (req.body.specializations !== undefined) {
      authorityProfile.specializations = validateSpecializations(req.body.specializations);
    }
    if (req.body.capacityLimit !== undefined) {
      const capacityLimit = Number.parseInt(String(req.body.capacityLimit), 10);
      authorityProfile.capacityLimit = Number.isFinite(capacityLimit) && capacityLimit > 0 ? capacityLimit : 10;
    }
    if (req.body.isAssignable !== undefined) {
      authorityProfile.isAssignable = Boolean(req.body.isAssignable);
    }

    authority.authorityProfile = authorityProfile;
    await authority.save();

    return res.status(200).json({
      message: "Authority updated",
      authority: sanitizeAuthority(authority)
    });
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
};

export const getAuthorities = async (req, res) => {
  try {
    const authorities = await User.find({ role: "authority" })
      .select("name email role isActive authorityProfile createdAt")
      .populate("authorityProfile.departmentId", "name code slaHours")
      .sort({ createdAt: -1 });

    const authorityIds = authorities.map((entry) => entry._id);
    const taskPerformance = await CaseTask.aggregate([
      { $match: { assignedTo: { $in: authorityIds } } },
      {
        $group: {
          _id: "$assignedTo",
          totalTasks: { $sum: 1 },
          openTasks: {
            $sum: {
              $cond: [{ $in: ["$status", ["open", "in_progress", "waiting_external"]] }, 1, 0]
            }
          },
          completedTasks: {
            $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] }
          }
        }
      }
    ]);

    const performanceMap = new Map(
      taskPerformance.map((row) => [String(row._id), row])
    );

    const data = authorities.map((authority) => {
      const perf = performanceMap.get(String(authority._id)) || {
        totalTasks: 0,
        openTasks: 0,
        completedTasks: 0
      };
      return {
        ...sanitizeAuthority(authority),
        performance: {
          totalTasks: perf.totalTasks,
          openTasks: perf.openTasks,
          completedTasks: perf.completedTasks
        }
      };
    });

    return res.status(200).json({ authorities: data });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const upsertRoutingRule = async (req, res) => {
  try {
    const taskType = String(req.body.taskType || "");
    const violationType = String(req.body.violationType || "*").trim() || "*";
    const departmentId = req.body.departmentId;
    const priority = Number.parseInt(String(req.body.priority || "100"), 10);
    const active = req.body.active !== false;
    const name = String(req.body.name || "").trim();

    if (!["investigation", "manual_collection", "field_verification"].includes(taskType)) {
      return res.status(400).json({ message: "Invalid taskType" });
    }

    await ensureDepartmentExists(departmentId);

    const payload = {
      taskType,
      violationType,
      departmentId,
      priority: Number.isFinite(priority) && priority >= 0 ? priority : 100,
      active,
      name,
      createdBy: req.user._id
    };

    let rule = null;
    if (req.body.id) {
      rule = await RoutingRule.findByIdAndUpdate(req.body.id, payload, { new: true });
    } else {
      rule = await RoutingRule.create(payload);
    }

    if (!rule) {
      return res.status(404).json({ message: "Routing rule not found" });
    }

    return res.status(200).json({ message: "Routing rule saved", rule });
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
};

export const getRoutingRules = async (req, res) => {
  try {
    const rules = await RoutingRule.find({})
      .populate("departmentId", "name code slaHours")
      .populate("createdBy", "name email")
      .sort({ taskType: 1, priority: 1, createdAt: -1 });

    return res.status(200).json({ rules });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const getAllAccounts = async (req, res) => {
  try {
    const users = await User.find({})
      .select("name email role isActive trustScore rewardPoints authorityProfile createdAt")
      .populate("authorityProfile.departmentId", "name code")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      users: users.map((user) => ({
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        authorityProfile: user.authorityProfile || null,
        trustScore: user.trustScore || 0,
        rewardPoints: user.rewardPoints || 0,
        badges: user.badges || []
      }))
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};
