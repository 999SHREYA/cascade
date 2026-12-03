const { Client } = require("pg");

async function main() {
  const databaseUrl =
    process.env.TEST_DATABASE_URL ??
    process.env.DATABASE_URL ??
    "postgresql://cascade:cascade@localhost:5433/cascade?schema=cascade_e2e";

  const url = new URL(databaseUrl);
  const schema = url.searchParams.get("schema") || "public";
  const safeSchema = schema.replace(/"/g, "");

  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  await client.query(`CREATE SCHEMA IF NOT EXISTS "${safeSchema}"`);
  await client.end();
  console.log(`schema ready: ${safeSchema}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
