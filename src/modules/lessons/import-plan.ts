/**
 * What an import would change, decided without a database.
 *
 * The two promises this file exists to keep:
 * - importing the same file twice changes nothing the second time;
 * - a step that survives keeps its id, because progress, proofs and "the step
 *   where people stop" all point at a step id.
 *
 * It is pure so the promises can be tested without a server, and so the writer can
 * stay a thin sequence of statements.
 */
import type { Lesson } from '@/content/lesson/schema';
import { assignStepIds } from './steps';

export interface ExistingVersion {
  readonly version: number;
  readonly content: Lesson;
  /** True for the version learners read (`lessons.current_version_id`). */
  readonly current: boolean;
}

export interface ExistingLesson {
  readonly versions: readonly ExistingVersion[];
}

export interface StepChange {
  readonly id: string;
  readonly title: string;
  /** `kept` when the step existed in the previous version and kept its id. */
  readonly state: 'kept' | 'new';
}

export interface ImportPlan {
  /** The lesson with step ids assigned, ready to store. */
  readonly content: Lesson;
  readonly version: number;
  /** False when the newest version is a draft with exactly this content. */
  readonly writeVersion: boolean;
  readonly isNewLesson: boolean;
  readonly steps: readonly StepChange[];
  /** Steps the previous version had and this one does not. */
  readonly removed: readonly { id: string; title: string }[];
}

/** Key order must not decide whether two lessons are the same lesson. */
function stable(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : 1));
    return '{' + entries.map(([key, item]) => JSON.stringify(key) + ':' + stable(item)).join(',') + '}';
  }
  return JSON.stringify(value) ?? 'null';
}

export function planImport(incoming: Lesson, existing: ExistingLesson | null): ImportPlan {
  const versions = [...(existing?.versions ?? [])].sort((a, b) => b.version - a.version);
  const latest = versions[0];

  const previousSteps = (latest?.content.do.steps ?? []).map((step) => ({
    ...(step.id ? { id: step.id } : {}),
    title: step.title,
  }));
  const assigned = assignStepIds(
    incoming.do.steps.map((step) => step),
    previousSteps,
  );

  const steps = incoming.do.steps.map((step, index) => {
    const match = assigned[index];
    const id = match?.id ?? '';
    const kept = id !== '' && previousSteps.some((previous) => previous.id === id);
    return { id, title: match?.title ?? step.title, state: (kept ? 'kept' : 'new') as 'kept' | 'new' };
  });

  const content: Lesson = {
    ...incoming,
    do: {
      steps: incoming.do.steps.map((step, index) => {
        const assignedStep = assigned[index];
        return {
          ...(assignedStep?.id ? { id: assignedStep.id } : {}),
          title: assignedStep?.title ?? step.title,
          blocks: step.blocks,
          ...(step.hint ? { hint: step.hint } : {}),
        };
      }),
    },
  };

  const keptIds = new Set(steps.filter((step) => step.state === 'kept').map((step) => step.id));
  const removed = previousSteps
    .filter((previous) => previous.id !== undefined && !keptIds.has(previous.id))
    .map((previous) => ({ id: previous.id as string, title: previous.title }));

  if (!latest) {
    return { content, version: 1, writeVersion: true, isNewLesson: true, steps, removed };
  }

  // A published version is never rewritten: the next import becomes the next draft.
  if (latest.current) {
    return { content, version: latest.version + 1, writeVersion: true, isNewLesson: false, steps, removed };
  }

  const unchanged = stable(content) === stable(latest.content);
  return {
    content,
    version: latest.version,
    writeVersion: !unchanged,
    isNewLesson: false,
    steps,
    removed,
  };
}
