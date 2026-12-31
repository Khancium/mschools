import type { AccountStatus, Role } from "@mschools/constants";

export const roleLabel: Record<Role, string> = {
  USER: "User",
  TUTOR: "Tutor",
  ADMIN: "Admin",
  SUPER_ADMIN: "Superadmin",
};

export const statusLabel: Record<AccountStatus, string> = {
  ACTIVE: "Active",
  SUSPENDED: "Suspended",
  DEACTIVATED: "Deleted",
};
