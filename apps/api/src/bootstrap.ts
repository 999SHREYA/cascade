import { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AppModule } from "./app.module";

export function setupSwagger(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle("Cascade API")
    .setDescription(
      "Multi-tenant engineering delivery and mentorship platform. Access tokens go in Authorization: Bearer; refresh tokens are httpOnly cookies.",
    )
    .setVersion("0.1.0")
    .addBearerAuth()
    .addCookieAuth("cascade_refresh")
    .addTag("health")
    .addTag("auth")
    .addTag("orgs")
    .addTag("work")
    .addTag("mentorship")
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup("v1/docs", app, document, {
    swaggerOptions: { persistAuthorization: true },
  });
}

export async function createCascadeApp(options?: { logger?: boolean }) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const cookieParser = require("cookie-parser") as () => import("express").RequestHandler;
  const app = await NestFactory.create(AppModule, {
    logger: options?.logger === false ? false : ["error", "warn", "log"],
  });
  const origin = process.env.WEB_ORIGIN ?? "http://localhost:3000";
  app.enableCors({ origin, credentials: true });
  app.use(cookieParser());
  app.setGlobalPrefix("v1");
  setupSwagger(app);
  return app;
}
