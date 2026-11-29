import { SetMetadata } from "@nestjs/common";
import type { OrgRole } from "@cascade/shared";

export const ROLES_KEY = "roles";
/** Minimum org role required (rank-based). */
export const MinRole = (role: OrgRole) => SetMetadata(ROLES_KEY, role);
