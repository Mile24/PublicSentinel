export const TASK_TYPES = ["investigation", "manual_collection", "field_verification"];

export const TASK_STATUSES = ["open", "in_progress", "waiting_external", "completed", "cancelled"];

export const ACTIVE_TASK_STATUSES = ["open", "in_progress", "waiting_external"];

export const TASK_PRIORITIES = ["low", "medium", "high", "critical"];

export const TASK_SPECIALIZATION_MAP = {
  investigation: ["investigation", "field_verification"],
  manual_collection: ["manual_collection"],
  field_verification: ["field_verification", "investigation"]
};
