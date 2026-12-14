import { PGlite } from '@electric-sql/pglite';

async function main(): Promise<void> {
  const db = await PGlite.create('.dev/pgdata-e2e');
  const rows = await db.query(
    `select u.email, p.status, p.feedback, p.missing_criteria from proofs p join "user" u on u.id = p.user_id`,
  );
  console.log(JSON.stringify(rows.rows, null, 1));
  await db.close();
}
await main();
