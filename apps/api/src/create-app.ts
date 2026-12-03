import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AppModule } from "./app.module";

export async function createApp() {
  const cookieParser = require("cookie-parser") as () => import("express").RequestHandler;
  const app = await NestFactory.create(AppModule, {
    logger: process.env.NODE_ENV === "test" ? false : ["error", "warn", "log"],
  });

  const origin = process.env.WEB_ORIGIN ?? "http://localhost:3000";
  app.enableCors({ origin, credentials: true });
  app.use(cookieParser());
  app.setGlobalPrefix("v1");

  const swagger = new DocumentBuilder()
    .setTitle("Cascade API")
    .setDescription(
      "Multi-tenant engineering delivery & mentorship API. Bearer access tokens; refresh cookie `cascade_refresh`.",
    )
    .setVersion("0.1.0")
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, swagger);
  SwaggerModule.setup("docs", app, document, { useGlobalPrefix: true });

  return app;
}
