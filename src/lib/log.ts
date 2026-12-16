/**
 * One JSON line per event, and one place an alert leaves by.
 *
 * A log line a person can read in a terminal and a machine can read without a parser: the fields are fixed and named
 * the same way everywhere, so "how long did the checkout take" is a query rather than a grep of prose. The last lines
 * are kept in a ring buffer in the process - not as a logging system, but so a test can ask what the server said
 * without reading its stdout, which is the only way to assert a log line from inside the suite.
 *
 * The alert seam is here for the same reason: the destination is the host's decision and is not made yet, so
 * `alert()` formats the line and calls `deliver`, which does nothing until `ALERT_WEBHOOK_URL` exists. A seam that
 * silently drops is honest; a seam that pretends to deliver is not.
 */
export type Level = 'debug' | 'info' | 'warn' | 'error';

export interface LogFields {
  readonly event: string;
  readonly [key: string]: unknown;
}

export interface LogLine extends LogFields {
  readonly ts: string;
  readonly level: Level;
}

const RING_SIZE = 200;
const ring: LogLine[] = [];

/** The lines this process has written, oldest first. For a test, and for the dev endpoint. */
export function recentLines(): readonly LogLine[] {
  return [...ring];
}

/** Forget the ring. A test that asserts on what a request produced starts from an empty one. */
export function clearLines(): void {
  ring.length = 0;
}

function write(level: Level, fields: LogFields): LogLine {
  const line: LogLine = { ts: new Date().toISOString(), level, ...fields };
  ring.push(line);
  if (ring.length > RING_SIZE) ring.shift();
  const text = JSON.stringify(line);
  if (level === 'error') console.error(text);
  else if (level === 'warn') console.warn(text);
  else console.log(text);
  return line;
}

export const log = {
  debug: (fields: LogFields) => write('debug', fields),
  info: (fields: LogFields) => write('info', fields),
  warn: (fields: LogFields) => write('warn', fields),
  error: (fields: LogFields) => write('error', fields),
};

/** Where an alert goes when the host decides. Unset means the alert is logged and not sent. */
export function alertDestination(): string | undefined {
  return process.env.ALERT_WEBHOOK_URL;
}

/** One alert, in the same shape as a log line plus the rule that fired. Delivery is best-effort and never throws into
 *  the request that raised it: an alert that breaks a page is a worse bug than the one it was reporting. */
export async function alert(fields: LogFields & { readonly rule: string }): Promise<void> {
  const line = log.warn({ ...fields, alert: true });
  const destination = alertDestination();
  if (!destination) return;
  try {
    await fetch(destination, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(line),
    });
  } catch (error) {
    log.error({ event: 'alert.delivery-failed', rule: fields.rule, reason: String(error) });
  }
}
