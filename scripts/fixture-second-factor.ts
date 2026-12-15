/**
 * The gate's second factor, and nothing else.
 *
 * A secret everyone can read is not a second factor: whoever holds it can mint a valid code. This one exists so the
 * gate can sign its seeded people in without a phone, and it is written only by the seed, which refuses to run
 * against a production database. Nothing under `src/` imports this file - if something there ever needs it, the
 * thing being built is wrong, not the import.
 */
export const FIXTURE_TOTP_SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

/** The seeded people who count as enrolled, so a spec can meet the verify step without enrolling first. */
export const FIXTURE_TOTP_EMAILS = ['owner@sample.invalid', 'admin-verifying@sample.invalid'] as const;

/** Ten backup codes the gate knows by heart. Fixed, because a spec that cannot read them cannot test the way back. */
export const FIXTURE_BACKUP_CODES = Array.from(
  { length: 10 },
  (_, index) => `FIXTURE${String(index).padStart(3, '0')}`,
);
