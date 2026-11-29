import type { CampusRole, ComplaintStatus } from "@/shared/domain";

export interface ComplaintTaxonomyView {
  readonly departments: readonly {
    readonly id: string;
    readonly code: string;
    readonly name: string;
  }[];
  readonly categories: readonly {
    readonly id: string;
    readonly code: string;
    readonly name: string;
    readonly defaultDepartmentId: string | null;
    readonly isSensitiveDefault: boolean;
  }[];
  readonly priorities: readonly {
    readonly priorityCode: string;
    readonly displayLabel: string;
    readonly studentSelectable: boolean;
    readonly isDefault: boolean;
  }[];
}

export interface AllowedTransitionView {
  readonly fromStatus: ComplaintStatus;
  readonly toStatus: ComplaintStatus;
  readonly allowedRole: CampusRole;
  readonly requiresReason: boolean;
  readonly requiresAssignee: boolean;
  readonly requiresTargetDepartment: boolean;
  readonly requiresResolutionSummary: boolean;
  readonly disputeWindowHours: number | null;
  readonly isActive: boolean;
}

export interface AssignableHandlerView {
  readonly userId: string;
  readonly fullName: string;
  readonly role: CampusRole;
  readonly departmentId: string | null;
}
