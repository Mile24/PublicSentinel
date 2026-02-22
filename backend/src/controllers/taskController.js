import mongoose from "mongoose";
import CaseTask from "../models/CaseTask.js";
import User from "../models/User.js";
import { TASK_SPECIALIZATION_MAP, TASK_STATUSES, TASK_TYPES } from "../constants/workflow.js";
import { logCaseEvent } from "../services/eventService.js";
import { createCaseTask } from "../services/taskService.js";

const hasDepartmentScope = (user, departmentId) => {
  if (!user) {
    return false;
  }
  if (user.role === "admin") {
    return true;
  }
  const userDepartment = user.authorityProfile?.departmentId
    ? String(user.authorityProfile.departmentId)
    : null;
  return user.role === "authority" && userDepartment === String(departmentId);
};

const canOperateTask = (user, task) => {
  if (!user || !task) {
    return false;
  }
  if (user.role === "admin") {
    return true;
  }
  if (String(task.assignedTo || "") === String(user._id)) {
    return true;
  }
  return hasDepartmentScope(user, task.assignedDepartmentId);
};

export const createTaskForCase = async (req, res) => {
  try {
    const taskType = String(req.body.taskType || "").trim();
    const priority = String(req.body.priority || "medium").trim();

    if (!TASK_TYPES.includes(taskType)) {
      return res.status(400).json({ message: "Invalid taskType" });
    }

    const result = await createCaseTask({
      caseId: req.params.caseId,
      taskType,
      priority: ["low", "medium", "high", "critical"].includes(priority) ? priority : "medium",
      departmentId: req.body.departmentId || null,
      requestedBy: req.user,
      externalRef: String(req.body.externalRef || ""),
      metadata: req.body.metadata && typeof req.body.metadata === "object" ? req.body.metadata : {},
      fineId: req.body.fineId || null,
      manualAssigneeId: req.body.manualAssigneeId || null
    });

    const task = await CaseTask.findById(result.task._id)
      .populate("assignedTo", "name email authorityProfile")
      .populate("assignedDepartmentId", "name code slaHours");

    return res.status(201).json({
      message: "Task created",
      assignmentSource: result.assignmentSource,
      task
    });
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
};

export const getTasksForCase = async (req, res) => {
  try {
    const tasks = await CaseTask.find({ caseId: req.params.caseId })
      .populate("assignedTo", "name email authorityProfile")
      .populate("assignedDepartmentId", "name code slaHours")
      .sort({ createdAt: -1 });

    return res.status(200).json({ tasks });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const updateTaskStatus = async (req, res) => {
  try {
    const status = String(req.body.status || "").trim();
    const closureNote = String(req.body.closureNote || "").trim();
    const checkpointNote = String(req.body.checkpointNote || "").trim();

    if (!TASK_STATUSES.includes(status)) {
      return res.status(400).json({ message: "Invalid task status" });
    }

    const task = await CaseTask.findById(req.params.taskId);
    if (!task) {
      return res.status(404).json({ message: "Task not found" });
    }

    if (!canOperateTask(req.user, task)) {
      return res.status(403).json({ message: "Access denied for this task" });
    }

    const previousStatus = task.status;
    task.status = status;
    if (closureNote) {
      task.closureNote = closureNote;
    }

    task.checkpoints.push({
      title: `Status changed to ${status}`,
      status,
      note: checkpointNote || `Transitioned from ${previousStatus} to ${status}`,
      updatedBy: req.user._id
    });

    await task.save();

    await logCaseEvent({
      caseId: task.caseId,
      taskId: task._id,
      fineId: task.fineId || null,
      eventType: "TASK_STATUS_UPDATED",
      message: `Task status moved to ${status}`,
      actorId: req.user._id,
      payload: {
        previousStatus,
        nextStatus: status,
        closureNote: task.closureNote
      }
    });

    const hydrated = await CaseTask.findById(task._id)
      .populate("assignedTo", "name email authorityProfile")
      .populate("assignedDepartmentId", "name code slaHours");

    return res.status(200).json({ message: "Task status updated", task: hydrated });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const reassignTask = async (req, res) => {
  try {
    const assignedTo = String(req.body.assignedTo || "").trim();
    if (!mongoose.isValidObjectId(assignedTo)) {
      return res.status(400).json({ message: "Valid assignedTo user id is required" });
    }

    const task = await CaseTask.findById(req.params.taskId);
    if (!task) {
      return res.status(404).json({ message: "Task not found" });
    }

    if (!hasDepartmentScope(req.user, task.assignedDepartmentId)) {
      return res.status(403).json({ message: "Access denied for reassignment" });
    }

    const nextAssignee = await User.findOne({
      _id: assignedTo,
      role: "authority",
      isActive: true,
      "authorityProfile.departmentId": task.assignedDepartmentId,
      "authorityProfile.isAssignable": true,
      "authorityProfile.specializations": {
        $in: TASK_SPECIALIZATION_MAP[task.taskType] || [task.taskType]
      }
    }).select("_id");

    if (!nextAssignee) {
      return res.status(400).json({ message: "Assignee is not eligible for this department" });
    }

    const previousAssignee = task.assignedTo;
    task.assignedTo = nextAssignee._id;
    task.checkpoints.push({
      title: "Task reassigned",
      status: "reassigned",
      note: String(req.body.note || "Manual override reassignment"),
      updatedBy: req.user._id
    });
    await task.save();

    await logCaseEvent({
      caseId: task.caseId,
      taskId: task._id,
      fineId: task.fineId || null,
      eventType: "TASK_REASSIGNED",
      message: "Task reassigned manually",
      actorId: req.user._id,
      payload: {
        previousAssignee: previousAssignee || null,
        nextAssignee: nextAssignee._id
      }
    });

    const hydrated = await CaseTask.findById(task._id)
      .populate("assignedTo", "name email authorityProfile")
      .populate("assignedDepartmentId", "name code slaHours");

    return res.status(200).json({ message: "Task reassigned", task: hydrated });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const addTaskProof = async (req, res) => {
  try {
    const task = await CaseTask.findById(req.params.taskId);
    if (!task) {
      return res.status(404).json({ message: "Task not found" });
    }

    if (!canOperateTask(req.user, task)) {
      return res.status(403).json({ message: "Access denied for this task" });
    }

    const url = String(req.body.url || "").trim();
    const label = String(req.body.label || "Proof").trim();
    const note = String(req.body.note || "").trim();
    if (!url) {
      return res.status(400).json({ message: "Proof url is required" });
    }

    task.proofAttachments.push({
      url,
      label,
      note,
      uploadedBy: req.user._id
    });

    task.checkpoints.push({
      title: "Proof uploaded",
      status: "proof_uploaded",
      note: `${label} proof attached`,
      updatedBy: req.user._id
    });

    await task.save();

    await logCaseEvent({
      caseId: task.caseId,
      taskId: task._id,
      fineId: task.fineId || null,
      eventType: "TASK_PROOF_ADDED",
      message: "Task proof uploaded",
      actorId: req.user._id,
      payload: { label, url }
    });

    const hydrated = await CaseTask.findById(task._id)
      .populate("assignedTo", "name email authorityProfile")
      .populate("assignedDepartmentId", "name code slaHours");

    return res.status(200).json({ message: "Proof added", task: hydrated });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const getMyTasks = async (req, res) => {
  try {
    const query = { assignedTo: req.user._id };
    if (req.query.taskType) {
      query.taskType = String(req.query.taskType);
    }
    if (req.query.status) {
      query.status = String(req.query.status);
    }

    const tasks = await CaseTask.find(query)
      .populate("caseId", "description status violationType location")
      .populate("assignedDepartmentId", "name code")
      .sort({ createdAt: -1 });

    return res.status(200).json({ tasks });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const getDepartmentTasks = async (req, res) => {
  try {
    const departmentId = req.params.departmentId;
    if (!hasDepartmentScope(req.user, departmentId)) {
      return res.status(403).json({ message: "Access denied for this department queue" });
    }

    const query = { assignedDepartmentId: departmentId };
    if (req.query.taskType) {
      query.taskType = String(req.query.taskType);
    }
    if (req.query.status) {
      query.status = String(req.query.status);
    }

    const tasks = await CaseTask.find(query)
      .populate("assignedTo", "name email authorityProfile")
      .populate("caseId", "description status violationType location")
      .populate("assignedDepartmentId", "name code")
      .sort({ createdAt: -1 });

    return res.status(200).json({ tasks });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};
