export type UserRole = "citizen" | "authority" | "admin";

export type ReportStatus = "pending" | "accepted" | "rejected" | "more_info";

export type AuthoritySpecialization = "investigation" | "manual_collection" | "field_verification";

export interface AuthorityProfile {
  departmentId: string | Department | null;
  specializations: AuthoritySpecialization[];
  capacityLimit: number;
  isAssignable: boolean;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isActive?: boolean;
  authorityProfile?: AuthorityProfile | null;
  trustScore: number;
  rewardPoints: number;
  badges: string[];
}

export interface Report {
  _id: string;
  userId: string | { _id: string; name?: string; email?: string; trustScore?: number };
  mediaURL: string;
  mediaURLs?: string[];
  description: string;
  location: { lat: number; lng: number };
  violationType: string;
  status: ReportStatus;
  aiConfidenceScore: number;
  aiSummary?: string;
  authorityComment?: string;
  fine?: {
    _id: string;
    status: "draft" | "pending" | "paid" | "waived" | "cancelled" | "overdue";
    collectionMode?: "online" | "manual";
    liablePartyType?: "platform_user" | "external_offender";
  } | null;
  reviewedBy?: string | { _id: string; name?: string } | null;
  reviewedAt?: string | null;
  createdAt: string;
}

export interface Reward {
  _id: string;
  type: "points" | "badge";
  value: number | string;
  description: string;
  createdAt: string;
}

export interface Fine {
  _id: string;
  liablePartyType?: "platform_user" | "external_offender";
  liableUserId?: string | null;
  amount: number;
  currency: string;
  status: "draft" | "pending" | "paid" | "waived" | "cancelled" | "overdue";
  collectionMode?: "online" | "manual";
  dueDate?: string | null;
  paidAt?: string | null;
  transactionRef?: string | null;
  paymentEvidence?: Array<{
    label: string;
    url: string;
    note?: string;
    uploadedAt?: string;
  }>;
  collectionTaskId?: string | CaseTask | null;
  reportId?: { violationType?: string; location?: { lat: number; lng: number }; createdAt?: string };
}

export interface LeaderboardEntry {
  userId: string;
  userName: string;
  points: number;
  trustScore: number;
  badges: number;
  confirmedReports: number;
  rank: number;
}

export interface Department {
  _id: string;
  name: string;
  code: string;
  slaHours: number;
  active: boolean;
  routingRules?: string[];
}

export interface RoutingRule {
  _id: string;
  name: string;
  taskType: "investigation" | "manual_collection" | "field_verification";
  violationType: string;
  priority: number;
  active: boolean;
  departmentId: string | Department;
}

export type CaseTaskStatus = "open" | "in_progress" | "waiting_external" | "completed" | "cancelled";
export type CaseTaskType = "investigation" | "manual_collection" | "field_verification";

export interface CaseTask {
  _id: string;
  caseId: string | Report;
  fineId?: string | null;
  taskType: CaseTaskType;
  status: CaseTaskStatus;
  priority: "low" | "medium" | "high" | "critical";
  assignedTo?: string | User | null;
  assignedDepartmentId: string | Department;
  dueAt?: string | null;
  externalRef?: string;
  closureNote?: string;
  checkpoints: Array<{
    title: string;
    status: string;
    note?: string;
    at?: string;
  }>;
  proofAttachments: Array<{
    label: string;
    url: string;
    note?: string;
    uploadedAt?: string;
  }>;
  createdAt: string;
}

export const statusLabel = (status: ReportStatus): string => {
  if (status === "accepted") return "Approved";
  if (status === "rejected") return "Rejected";
  if (status === "more_info") return "In Review";
  return "Pending";
};

export const taskStatusLabel = (status: CaseTaskStatus): string => {
  if (status === "in_progress") return "In Progress";
  if (status === "waiting_external") return "Waiting External";
  if (status === "completed") return "Completed";
  if (status === "cancelled") return "Cancelled";
  return "Open";
};

export const trustTier = (score: number): string => {
  if (score >= 8) return "Excellent";
  if (score >= 4) return "Good";
  if (score >= 1) return "Building";
  return "New";
};
