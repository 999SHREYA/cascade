import { createParamDecorator, ExecutionContext } from "@nestjs/common";

/** Reads `:orgId` from route params. */
export const OrgId = createParamDecorator((_data: unknown, ctx: ExecutionContext): string => {
  const request = ctx.switchToHttp().getRequest<{ params: { orgId: string } }>();
  return request.params.orgId;
});
