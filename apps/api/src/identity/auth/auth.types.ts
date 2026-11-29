import type { OrgRole } from "@cascade/shared";

export type RequestUser = {
  userId: string;
  email: string;
  name: string;
};

export type AccessTokenPayload = {
  sub: string;
  email: string;
  name: string;
};

export type OrgMembershipContext = {
  organizationId: string;
  role: OrgRole;
  membershipId: string;
};

export const REFRESH_COOKIE = "cascade_refresh";
