import { NextResponse } from 'next/server';
import { recentLines } from '@/lib/log';

/** Development and test only: the last structured lines this process wrote.
 *
 *  A log line asserted by reading the server's stdout is not a test; this is how the suite asks the server what it
 *  said. It answers 404 in production, where the lines go to the host's sink instead. */
export async function GET(): Promise<NextResponse> {
  const enabled = process.env.DEV_OUTBOX === '1' || process.env.NODE_ENV !== 'production';
  if (!enabled) return NextResponse.json({ error: 'not found' }, { status: 404 });
  const lines = recentLines();
  return NextResponse.json({ count: lines.length, lines: lines.slice(-50) });
}
