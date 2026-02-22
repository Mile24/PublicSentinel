import CaseEvent from "../models/CaseEvent.js";

export const logCaseEvent = async ({
  caseId,
  taskId = null,
  fineId = null,
  eventType,
  message = "",
  actorId = null,
  payload = {}
}) => {
  if (!caseId || !eventType) {
    return null;
  }

  return CaseEvent.create({
    caseId,
    taskId,
    fineId,
    eventType,
    message,
    actorId,
    payload
  });
};
