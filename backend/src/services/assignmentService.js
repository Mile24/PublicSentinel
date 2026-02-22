import CaseTask from "../models/CaseTask.js";
import Department from "../models/Department.js";
import RoutingRule from "../models/RoutingRule.js";
import User from "../models/User.js";
import { ACTIVE_TASK_STATUSES, TASK_SPECIALIZATION_MAP } from "../constants/workflow.js";

const sortRules = (rules, violationType) => {
  return [...rules].sort((a, b) => {
    const aExact = a.violationType === violationType ? 0 : 1;
    const bExact = b.violationType === violationType ? 0 : 1;
    if (aExact !== bExact) {
      return aExact - bExact;
    }
    if (a.priority !== b.priority) {
      return a.priority - b.priority;
    }
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  });
};

export const resolveDepartmentForTask = async ({
  taskType,
  violationType = "*",
  fallbackDepartmentId = null
}) => {
  const rules = await RoutingRule.find({
    taskType,
    active: true,
    violationType: { $in: [violationType, "*"] }
  }).lean();

  if (rules.length > 0) {
    const [winner] = sortRules(rules, violationType);
    return {
      departmentId: winner.departmentId,
      ruleId: winner._id
    };
  }

  if (fallbackDepartmentId) {
    return {
      departmentId: fallbackDepartmentId,
      ruleId: null
    };
  }

  return {
    departmentId: null,
    ruleId: null
  };
};

export const pickTaskAssignee = async ({ taskType, departmentId }) => {
  if (!departmentId) {
    return null;
  }

  const specializationCandidates = TASK_SPECIALIZATION_MAP[taskType] || [];

  const authorities = await User.find({
    role: "authority",
    isActive: true,
    "authorityProfile.departmentId": departmentId,
    "authorityProfile.isAssignable": true,
    "authorityProfile.specializations": { $in: specializationCandidates }
  })
    .select("_id authorityProfile createdAt")
    .lean();

  if (authorities.length === 0) {
    return null;
  }

  const authorityIds = authorities.map((entry) => entry._id);
  const openTaskCounts = await CaseTask.aggregate([
    {
      $match: {
        assignedTo: { $in: authorityIds },
        status: { $in: ACTIVE_TASK_STATUSES }
      }
    },
    { $group: { _id: "$assignedTo", count: { $sum: 1 } } }
  ]);

  const countByAuthority = new Map(openTaskCounts.map((row) => [String(row._id), row.count]));

  const candidates = authorities
    .map((authority) => {
      const openCount = countByAuthority.get(String(authority._id)) || 0;
      const capacityLimit = authority.authorityProfile?.capacityLimit || 10;
      return {
        authorityId: authority._id,
        openCount,
        capacityLimit,
        createdAt: authority.createdAt
      };
    })
    .filter((entry) => entry.openCount < entry.capacityLimit);

  if (candidates.length === 0) {
    return null;
  }

  candidates.sort((a, b) => {
    if (a.openCount !== b.openCount) {
      return a.openCount - b.openCount;
    }
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  });

  return candidates[0].authorityId;
};

export const computeDueAt = async (departmentId, now = new Date()) => {
  if (!departmentId) {
    return new Date(now.getTime() + 48 * 60 * 60 * 1000);
  }

  const department = await Department.findById(departmentId).select("slaHours").lean();
  const slaHours = department?.slaHours || 48;
  return new Date(now.getTime() + slaHours * 60 * 60 * 1000);
};
