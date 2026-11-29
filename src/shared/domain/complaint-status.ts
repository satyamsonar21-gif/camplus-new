/**
 * Campus Plus — Canonical Complaint Lifecycle States
 * Grounded in PRD Section 9 & TRD Section 5.1 (9 canonical states).
 * Pure TypeScript only — exact transitions are DB-policy governed (OD-PRD-03)
 * except Closed immutability (BR-018, BR-019) which is an unbreakable invariant.
 */

export const COMPLAINT_STATUSES = [
  "Submitted",
  "Under review",
  "Assigned",
  "In progress",
  "Awaiting information",
  "Forwarded",
  "Escalated",
  "Resolved",
  "Closed",
] as const;

export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];

export function isTerminalComplaintStatus(status: ComplaintStatus): boolean {
  return status === "Closed";
}
