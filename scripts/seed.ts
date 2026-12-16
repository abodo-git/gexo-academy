/**
 * Seed. Two clearly marked sample accounts so a developer can see a learner and
 * an owner without inventing a real person. Idempotent. It refuses to run
 * against production unless ALLOW_SEED=1.
 */
import './load-env.ts';
import { eq } from 'drizzle-orm';
import { coupons, prices, products, profiles, twoFactor, user, userRoles } from '../src/db/schema.ts';
import { db } from '../src/lib/db.ts';
import { hashCodes } from '../src/modules/auth/prove.ts';
import { FIXTURE_BACKUP_CODES, FIXTURE_TOTP_EMAILS, FIXTURE_TOTP_SECRET } from './fixture-second-factor.ts';

const SAMPLE = [
  { id: 'sample-learner', name: 'Sample Learner', email: 'learner@sample.invalid', role: 'learner' as const },
  { id: 'sample-owner', name: 'Sample Owner', email: 'owner@sample.invalid', role: 'owner' as const },
  // An editor is not a reviewer: the editor writes and reads drafts, and cannot accept a
  // proof or publish. The file-access test needs a person with exactly that shape.
  { id: 'sample-editor', name: 'Sample Editor', email: 'editor@sample.invalid', role: 'editor' as const },
  // A second editor, so two specs that each walk a whole loop do not fight over one
  // person's progress and proofs when both viewports run in the same gate.
  {
    id: 'sample-editor-two',
    name: 'Sample Editor Two',
    email: 'editor2@sample.invalid',
    role: 'editor' as const,
  },
  {
    id: 'sample-editor-three',
    name: 'Sample Editor Three',
    email: 'editor3@sample.invalid',
    role: 'editor' as const,
  },
  // An admin who has NOT enrolled a second factor. The owner above counts as enrolled so the gate can publish;
  // this one exists so the held state is testable - a required role that has not enrolled keeps no privileged role
  // until it does, and a suite that only ever saw enrolled privileged accounts would hide that.
  {
    id: 'sample-admin-unenrolled',
    name: 'Sample Admin Unenrolled',
    email: 'admin-unenrolled@sample.invalid',
    role: 'admin' as const,
  },
  // An admin who counts as ENROLLED, with a secret the gate knows: the verify step at sign-in needs a person who
  // has to give a code, and a suite that never meets that screen would not know it was broken. The secret comes
  // from scripts/fixture-second-factor.ts and exists only in a database this seed built.
  {
    id: 'sample-admin-verifying',
    name: 'Sample Admin Verifying',
    email: 'admin-verifying@sample.invalid',
    role: 'admin' as const,
  },
  // A learner of its own for the rate-limit spec: that spec spends a person's whole Q&A window on purpose, and a
  // shared learner would take the next spec's question with it - which is exactly what happened the first time.
  {
    id: 'sample-learner-limits',
    name: 'Sample Learner Limits',
    email: 'learner-limits@sample.invalid',
    role: 'learner' as const,
  },
  // A third admin, for the enrolment spec: that spec ends with the account enrolled, so it must not share a person
  // with the spec that proves the held state - spec files run in alphabetical order, and the enrolled one would
  // silently disarm the other.
  {
    id: 'sample-admin-enrolling',
    name: 'Sample Admin Enrolling',
    email: 'admin-enrolling@sample.invalid',
    role: 'admin' as const,
  },
];

async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_SEED !== '1') {
    throw new Error('refusing to seed production without ALLOW_SEED=1');
  }

  const now = new Date();

  for (const person of SAMPLE) {
    const existing = await db.select({ id: user.id }).from(user).where(eq(user.id, person.id)).limit(1);
    if (existing.length === 0) {
      await db.insert(user).values({
        id: person.id,
        name: person.name,
        email: person.email,
        emailVerified: true,
        // The gate's owner and admin count as enrolled: a required role that has not enrolled keeps no privileged
        // role (see src/modules/auth/second-factor.ts), and a gate whose owner cannot publish tests nothing.
        twoFactorEnabled:
          person.role === 'owner' || (FIXTURE_TOTP_EMAILS as readonly string[]).includes(person.email),
        createdAt: now,
        updatedAt: now,
      });
    }
    await db
      .insert(profiles)
      .values({ userId: person.id, displayName: person.name, locale: 'ar', timezone: 'Africa/Cairo' })
      .onConflictDoNothing();
    await db
      .insert(userRoles)
      .values({ userId: person.id, role: person.role, grantedBy: null })
      .onConflictDoNothing();
  }

  // The enrolled fixtures: one secret, hashed backup codes, and `verified`, so the verify step is what stands
  // between them and the product - which is the point of them.
  for (const email of FIXTURE_TOTP_EMAILS) {
    const rows = await db.select({ id: user.id }).from(user).where(eq(user.email, email)).limit(1);
    const person = rows[0];
    if (!person) continue;
    await db
      .insert(twoFactor)
      .values({
        id: `fixture-${person.id}`,
        userId: person.id,
        secret: FIXTURE_TOTP_SECRET,
        backupCodes: JSON.stringify(hashCodes(FIXTURE_BACKUP_CODES)),
        backupCodesRemaining: FIXTURE_BACKUP_CODES.length,
        verified: true,
      })
      .onConflictDoNothing();
  }

  const people = await db.select({ id: user.id, email: user.email }).from(user);
  console.log(
    `seed ok: ${people.length} users: ${people.map((row: { email: string }) => row.email).join(', ')}`,
  );

  // One product with two prices and one coupon, so the pricing page has something to read and the
  // subscription page later reads rows instead of hard-coded text (ref 08).
  const [plan] = await db
    .insert(products)
    .values({
      slug: 'full-access',
      title: 'الأكاديمية كاملة',
      kind: 'subscription',
      grants: { tracks: ['*'] },
    })
    .onConflictDoNothing()
    .returning({ id: products.id });
  const planRow =
    plan ??
    (await db.select({ id: products.id }).from(products).where(eq(products.slug, 'full-access')).limit(1))[0];
  if (planRow) {
    await db
      .insert(prices)
      .values([
        { productId: planRow.id, currency: 'EGP', amountMinor: 19900, interval: 'month' },
        { productId: planRow.id, currency: 'EGP', amountMinor: 199000, interval: 'year' },
      ])
      .onConflictDoNothing();
  }
  await db
    .insert(coupons)
    .values({ code: 'LAUNCH', percentOff: 20, maxRedemptions: 100 })
    .onConflictDoNothing();
  console.log('seed: one product, two prices, one coupon');
  process.exit(0);
}

await main();
