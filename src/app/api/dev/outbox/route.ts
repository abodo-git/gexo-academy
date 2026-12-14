import { NextResponse } from 'next/server';
import { readOutbox } from '@/lib/outbox';

/** Development only: the last magic links, so sign-in can be tested without a
 *  mail provider. It answers 404 in production, where it does not exist. */
export async function GET(): Promise<NextResponse> {
  const enabled = process.env.DEV_OUTBOX === '1' || process.env.NODE_ENV !== 'production';
  if (!enabled) {
    return NextResponse.json({ error: 'not found' }, { status: 404 });
  }
  const messages = await readOutbox();
  return NextResponse.json({ count: messages.length, messages: messages.slice(-10) });
}
