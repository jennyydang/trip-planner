// Runs before every build. If the Vercel ↔ Supabase integration has added a
// database connection string, make sure the shared-trips table and functions
// exist (supabase/schema.sql is safe to run repeatedly). Without one, or if it
// fails, the build carries on: the app then keeps trips on each device.
import { readFile } from 'node:fs/promises';

const url = process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL || process.env.DATABASE_URL;
if (!url) {
  console.log('[setup-db] No database connected; shared trips stay off.');
  process.exit(0);
}

try {
  const { default: pg } = await import('pg');
  const sql = await readFile(new URL('../supabase/schema.sql', import.meta.url), 'utf8');
  const client = new pg.Client({
    connectionString: url.replace(/[?&]sslmode=[^&]*/g, ''),
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 15000,
  });
  await client.connect();
  await client.query(sql);
  await client.end();
  console.log('[setup-db] Shared trips database is ready.');
} catch (e) {
  console.warn(`[setup-db] Could not set up the database (${e.message}). Building anyway.`);
}
