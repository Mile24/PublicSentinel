import CaseTask from "../models/CaseTask.js";
import Report from "../models/Report.js";
import User from "../models/User.js";
import { TASK_SPECIALIZATION_MAP } from "../constants/workflow.js";
import {
  computeDueAt,
  pickTaskAssignee,
  resolveDepartmentForTask
} from "./assignmentService.js";
import { logCaseEvent } from "./eventService.js";

const ensureManualAssignee = async ({ assigneeId, departmentId, taskType }) => {
  const specializationCandidates = TASK_SPECIALIZATION_MAP[taskType] || [taskType];
  const user = await User.findOne({
    _id: assigneeId,
    role: "authority",
    isActive: true,
    "authorityProfile.departmentId": departmentId,
    "authorityProfile.isAssignable": true,
    "authorityProfile.specializations": { $in: specializationCandidates }
  }).select("_id");

  return user ? user._id : null;
};

export const createCaseTask = async ({
  caseId,
  taskType,
  priority = "medium",
  departmentId = null,
  requestedBy = null,
  fineId = null,
  externalRef = "",
  metadata = {},
  manualAssigneeId = null
}) => {
  const report = await Report.findById(caseId).select("violationType").lean();
  if (!report) {
    throw new Error("Case report not found");
  }

  const resolver = await resolveDepartmentForTask({
    taskType,
    violationType: report.violationType,
    fallbackDepartmentId: departmentId || requestedBy?.authorityProfile?.departmentId || null
  });

  if (!resolver.departmentId) {
    throw new Error("No department available for this task");
  }

  let assigneeId = null;
  let assignmentSource = "unassigned";

  if (manualAssigneeId) {
    assigneeId = await ensureManualAssignee({
      assigneeId: manualAssigneeId,
      departmentId: resolver.departmentId,
      taskType
    });
    if (!assigneeId) {
      throw new Error("Manual assignee is not eligible for this task");
    }
    assignmentSource = "manual";
  } else {
    assigneeId = await pickTaskAssignee({
      taskType,
      departmentId: resolver.departmentId
    });
    assignmentSource = assigneeId ? "auto" : "unassigned";
  }

  const dueAt = await computeDueAt(resolver.departmentId);

  const task = await CaseTask.create({
    caseId,
    fineId,
    taskType,
    priority,
    assignedTo: assigneeId,
    assignedDepartmentId: resolver.departmentId,
    dueAt,
    externalRef,
    createdBy: requestedBy?._id || null,
    metadata,
    checkpoints: [
      {
        title: "Task created",
        status: "created",
        note: assignmentSource === "auto" ? "Auto-assigned by routing rule." : "Created manually.",
        updatedBy: requestedBy?._id || null
      }
    ]
  });

  await logCaseEvent({
    caseId,
    taskId: task._id,
    fineId,
    eventType: "TASK_CREATED",
    message: `Task ${taskType} created`,
    actorId: requestedBy?._id || null,
    payload: {
      assignmentSource,
      ruleId: resolver.ruleId || null,
      assignedTo: assigneeId || null,
      assignedDepartmentId: resolver.departmentId
    }
  });

  return { task, assignmentSource, ruleId: resolver.ruleId || null };
};
