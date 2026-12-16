import { eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { session, user } from '@/db/schema';
import { db } from '@/lib/db';

/**
 * Development and test only: an expired session row, and whether a given one still exists.
 *
 * The retention rule for `session.ip_address` is that the address lives exactly as long as its session row, and the
 * purge of expired rows is what enforces it. Proving that needs a row that is *known* to be expired and a reading
 * after a sign-in that says whether it is still there - and a browser test cannot reach the database: the gate's
 * Postgres serves one client at a time, so a spec that opened its own connection would contend with the app it is
 * testing. This is the same seam as `/api/dev/outbox`: an endpoint that exists so a test can ask the server a
 * question, and answers 404 in production.
 */
const enabled = (): boolean => process.env.DEV_OUTBOX === '1' || process.env.NODE_ENV !== 'production';

export async function GET(request: Request): Promise<NextResponse> {
  if (!enabled()) return NextResponse.json({ error: 'not found' }, { status: 404 });
  const id = new URL(request.url).searchParams.get('id') ?? '';
  if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });
  const rows = await db.select({ id: session.id }).from(session).where(eq(session.id, id)).limit(1);
  return NextResponse.json({ id, exists: rows.length > 0 });
}

/** Write one session row that expired a day ago, under an id the caller chooses. */
export async function POST(request: Request): Promise<NextResponse> {
  if (!enabled()) return NextResponse.json({ error: 'not found' }, { status: 404 });
  const body = (await request.json().catch(() => ({}))) as { id?: string };
  const id = body.id ?? '';
  if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });
  const owner = await db.select({ id: user.id }).from(user).limit(1);
  if (!owner[0]) return NextResponse.json({ error: 'no user to attach a session to' }, { status: 409 });
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
  await db
    .insert(session)
    .values({
      id,
      token: `${id}-token`,
      expiresAt: dayAgo,
      createdAt: dayAgo,
      updatedAt: dayAgo,
      userId: owner[0].id,
    })
    .onConflictDoNothing();
  return NextResponse.json({ id, created: true });
}
