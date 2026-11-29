export const ORG_ROLES = [
  "ORG_ADMIN",
  "TECH_LEAD",
  "DEVELOPER",
  "MENTOR",
  "VIEWER",
] as const;

export type OrgRole = (typeof ORG_ROLES)[number];

/** Role rank for authorization checks (higher = more power). */
export const ORG_ROLE_RANK: Record<OrgRole, number> = {
  VIEWER: 1,
  DEVELOPER: 2,
  MENTOR: 3,
  TECH_LEAD: 4,
  ORG_ADMIN: 5,
};

export function hasMinRole(actual: OrgRole, required: OrgRole): boolean {
  return ORG_ROLE_RANK[actual] >= ORG_ROLE_RANK[required];
}
