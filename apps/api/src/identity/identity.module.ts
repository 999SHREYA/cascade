import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { AuthController } from "./auth/auth.controller";
import { AuthService } from "./auth/auth.service";
import { JwtStrategy } from "./auth/jwt.strategy";
import { OrgsController } from "./orgs/orgs.controller";
import { OrgsService } from "./orgs/orgs.service";
import { OrgRolesGuard } from "../common/guards/org-roles.guard";

@Module({
  imports: [PassportModule.register({ defaultStrategy: "jwt" }), JwtModule.register({})],
  controllers: [AuthController, OrgsController],
  providers: [AuthService, OrgsService, JwtStrategy, OrgRolesGuard],
  exports: [AuthService, OrgsService],
})
export class IdentityModule {}
