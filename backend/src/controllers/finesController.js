import Fine from "../models/Fine.js";
import CaseTask from "../models/CaseTask.js";
import { logCaseEvent } from "../services/eventService.js";
import { createCaseTask } from "../services/taskService.js";

const buildTransactionRef = (fineId) => {
  const stamp = Date.now().toString(36).toUpperCase();
  return `STUB-${String(fineId).slice(-6).toUpperCase()}-${stamp}`;
};

export const getMyFines = async (req, res) => {
  try {
    const fines = await Fine.find({ liableUserId: req.user._id })
      .populate("reportId", "violationType location createdAt")
      .populate("collectionTaskId", "taskType status dueAt assignedTo assignedDepartmentId")
      .sort({ createdAt: -1 });

    return res.status(200).json({ fines });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const payFine = async (req, res) => {
  try {
    const fine = await Fine.findOne({ _id: req.params.fineId, liableUserId: req.user._id });

    if (!fine) {
      return res.status(404).json({ message: "Fine not found" });
    }

    if (fine.status === "paid") {
      return res.status(400).json({ message: "Fine already paid", fine });
    }

    if (fine.collectionMode === "manual") {
      return res.status(400).json({
        message: "This fine requires manual collection validation by authority"
      });
    }

    if (!["pending", "overdue"].includes(fine.status)) {
      return res.status(400).json({ message: "Only pending or overdue fines can be paid online" });
    }

    fine.status = "paid";
    fine.paidAt = new Date();
    fine.paymentGateway = "stub-gateway";
    fine.transactionRef = buildTransactionRef(fine._id);

    await fine.save();

    await logCaseEvent({
      caseId: fine.reportId,
      fineId: fine._id,
      eventType: "FINE_PAID_ONLINE",
      message: "Fine paid online by liable user",
      actorId: req.user._id,
      payload: {
        transactionRef: fine.transactionRef
      }
    });

    return res.status(200).json({ message: "Fine paid successfully", fine });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const startManualCollection = async (req, res) => {
  try {
    const fine = await Fine.findById(req.params.fineId);
    if (!fine) {
      return res.status(404).json({ message: "Fine not found" });
    }

    if (["paid", "waived", "cancelled"].includes(fine.status)) {
      return res.status(400).json({ message: "Manual collection cannot start for closed fines" });
    }

    if (fine.collectionTaskId) {
      const existingTask = await CaseTask.findById(fine.collectionTaskId)
        .populate("assignedTo", "name email")
        .populate("assignedDepartmentId", "name code");
      return res.status(200).json({
        message: "Manual collection task already exists",
        fine,
        task: existingTask
      });
    }

    const result = await createCaseTask({
      caseId: fine.reportId,
      fineId: fine._id,
      taskType: "manual_collection",
      priority: String(req.body.priority || "high"),
      departmentId: req.body.departmentId || null,
      externalRef: String(req.body.externalRef || ""),
      metadata: {
        reason: String(req.body.reason || "Manual collection initiated by authority")
      },
      manualAssigneeId: req.body.manualAssigneeId || null,
      requestedBy: req.user
    });

    fine.collectionMode = "manual";
    fine.collectionTaskId = result.task._id;
    fine.status = fine.status === "draft" ? "pending" : fine.status;
    fine.dueDate = fine.dueDate || new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
    await fine.save();

    await logCaseEvent({
      caseId: fine.reportId,
      taskId: result.task._id,
      fineId: fine._id,
      eventType: "FINE_MANUAL_COLLECTION_STARTED",
      message: "Manual collection workflow started",
      actorId: req.user._id,
      payload: {
        assignmentSource: result.assignmentSource,
        departmentId: result.task.assignedDepartmentId
      }
    });

    const task = await CaseTask.findById(result.task._id)
      .populate("assignedTo", "name email")
      .populate("assignedDepartmentId", "name code");

    return res.status(200).json({
      message: "Manual collection task started",
      fine,
      task
    });
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
};

export const validateManualPaymentProof = async (req, res) => {
  try {
    const fine = await Fine.findById(req.params.fineId);
    if (!fine) {
      return res.status(404).json({ message: "Fine not found" });
    }

    if (fine.collectionMode !== "manual") {
      return res.status(400).json({ message: "Fine is not in manual collection mode" });
    }

    const url = String(req.body.url || "").trim();
    const label = String(req.body.label || "Collection Receipt").trim();
    const note = String(req.body.note || "").trim();
    if (!url) {
      return res.status(400).json({ message: "Proof url is required" });
    }

    fine.paymentEvidence.push({
      url,
      label,
      note,
      uploadedBy: req.user._id
    });

    const markPaid = req.body.markPaid !== false;
    if (markPaid) {
      fine.status = "paid";
      fine.paidAt = new Date();
      fine.paymentGateway = "manual-collection";
      fine.transactionRef = String(req.body.transactionRef || buildTransactionRef(fine._id)).trim();
    }

    await fine.save();

    if (markPaid && fine.collectionTaskId) {
      const task = await CaseTask.findById(fine.collectionTaskId);
      if (task && task.status !== "completed") {
        task.status = "completed";
        task.closureNote = String(req.body.closureNote || "Manual collection validated and closed");
        task.checkpoints.push({
          title: "Collection validated",
          status: "completed",
          note: task.closureNote,
          updatedBy: req.user._id
        });
        await task.save();
      }
    }

    await logCaseEvent({
      caseId: fine.reportId,
      taskId: fine.collectionTaskId || null,
      fineId: fine._id,
      eventType: markPaid ? "FINE_MANUAL_COLLECTION_VALIDATED" : "FINE_MANUAL_PROOF_ATTACHED",
      message: markPaid
        ? "Manual collection validated and fine marked paid"
        : "Manual collection proof attached",
      actorId: req.user._id,
      payload: {
        url,
        label,
        markPaid
      }
    });

    return res.status(200).json({
      message: markPaid ? "Payment proof validated and fine closed" : "Payment proof attached",
      fine
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};
