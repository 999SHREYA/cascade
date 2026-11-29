import "reflect-metadata";
import { createApp } from "./create-app";

async function bootstrap() {
  const app = await createApp();
  const port = Number(process.env.API_PORT ?? 3001);
  await app.listen(port);
  // eslint-disable-next-line no-console
  console.log(`Cascade API listening on http://localhost:${port}/v1`);
  // eslint-disable-next-line no-console
  console.log(`OpenAPI docs: http://localhost:${port}/v1/docs`);
}

bootstrap();
