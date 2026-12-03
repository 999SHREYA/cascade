process.env.NODE_ENV = "test";
// Prefer an explicit test URL; never silently reuse the local `public` app schema.
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://cascade:cascade@localhost:5433/cascade?schema=cascade_e2e";
process.env.REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6379/1";
process.env.JWT_ACCESS_SECRET =
  process.env.JWT_ACCESS_SECRET ?? "test-access-secret-change-me-32charsxx";
process.env.JWT_REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET ?? "test-refresh-secret-change-me-32charsx";
process.env.JWT_ACCESS_TTL = process.env.JWT_ACCESS_TTL ?? "15m";
process.env.JWT_REFRESH_TTL = process.env.JWT_REFRESH_TTL ?? "7d";
process.env.WEB_ORIGIN = process.env.WEB_ORIGIN ?? "http://localhost:3000";
