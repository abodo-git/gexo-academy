/**
 * The development outbox. In development and test the magic link is written
 * here instead of being emailed, so sign-in works end to end with no provider.
 * Production sends through the provider chosen with the user in phase 5.
 */
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const OUTBOX_DIR = path.join(process.cwd(), '.dev');
export const OUTBOX_FILE = path.join(OUTBOX_DIR, 'outbox.jsonl');

export interface OutboxMessage {
  readonly to: string;
  readonly subject: string;
  readonly body: string;
  readonly sentAt: string;
}

export async function writeOutbox(message: Omit<OutboxMessage, 'sentAt'>): Promise<void> {
  await mkdir(OUTBOX_DIR, { recursive: true });
  const line = `${JSON.stringify({ ...message, sentAt: new Date().toISOString() })}\n`;
  await appendFile(OUTBOX_FILE, line, 'utf8');
}

export async function readOutbox(): Promise<OutboxMessage[]> {
  try {
    const raw = await readFile(OUTBOX_FILE, 'utf8');
    return raw
      .split('\n')
      .filter((line) => line.trim().length > 0)
      .map((line) => JSON.parse(line) as OutboxMessage);
  } catch {
    return [];
  }
}

export async function clearOutbox(): Promise<void> {
  await mkdir(OUTBOX_DIR, { recursive: true });
  await writeFile(OUTBOX_FILE, '', 'utf8');
}
