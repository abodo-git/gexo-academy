'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { buildLesson } from '@/content/lmd/lesson';
import { lintLesson } from '@/content/lmd/lint';
import { can } from '@/lib/policy';
import { getActor } from '@/lib/session';
import { DRAFT_COOKIE } from '@/modules/content/draft-cookie';
import { getRevision, recordRevision } from '@/modules/content/revisions';
import { importLesson } from '@/modules/lessons/import';

export async function saveLessonAction(formData: FormData): Promise<void> {
  const slug = String(formData.get('slug') ?? '');
  const locale = String(formData.get('locale') ?? 'ar') === 'en' ? 'en' : 'ar';
  const source = String(formData.get('source') ?? '');
  const changeNote = String(formData.get('changeNote') ?? '').slice(0, 200);
  const back = '/' + locale + '/editor/' + slug;

  const actor = await getActor();
  if (!actor) redirect('/' + locale + '/login');
  // The page hides the form from a learner; the action refuses them anyway.
  if (!can(actor, 'lesson:create')) redirect(back + '?refused=not-allowed');

  const issues = lintLesson(source);
  const errors = issues.filter((issue) => issue.severity === 'error');
  const built = errors.length === 0 ? buildLesson(source) : null;
  const blocking = built ? built.issues.filter((issue) => issue.severity === 'error') : [];

  if (errors.length > 0 || !built?.frontmatter || !built.lesson || blocking.length > 0) {
    const shown = [...errors, ...blocking].slice(0, 5).map((issue) => ({
      line: issue.line,
      code: issue.code,
      message: issue.message,
    }));
    const jar = await cookies();
    jar.set(DRAFT_COOKIE, JSON.stringify({ source, issues: shown }), {
      maxAge: 60,
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
    });
    redirect(back + '?refused=lint');
  }

  // The redirect is outside the try on purpose: `redirect()` works by throwing, so a
  // redirect inside the block was caught by the failure handler and reported to the person
  // as "the text has errors" with the error code NEXT_REDIRECT in the list.
  let wrote = false;
  try {
    const outcome = await importLesson(built.frontmatter, built.lesson, {
      ...(changeNote ? { changeNote } : {}),
      source,
      createdBy: actor.email,
    });
    wrote = outcome.wrote;
    // Only a save that wrote something is a revision: a save that changed nothing would fill
    // the ten slots with copies of the same text.
    if (wrote) await recordRevision(outcome.lessonId, source, actor.email);
    revalidatePath('/' + locale + '/editor');
    revalidatePath('/' + locale + '/lessons');
    revalidatePath('/' + locale + '/lessons/' + slug);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const jar = await cookies();
    jar.set(DRAFT_COOKIE, JSON.stringify({ source, issues: [{ line: 0, code: 'refused', message }] }), {
      maxAge: 60,
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
    });
    redirect(back + '?refused=refused');
  }

  redirect(back + (wrote ? '?saved=1' : '?saved=same'));
}

/**
 * Put an earlier save's text back in the editor, and nothing else.
 *
 * It does not restore, publish or overwrite anything: the text goes into the same one-minute
 * cookie a refused save uses, the editor shows it, and the writer presses save if they mean it.
 * A button that silently rewrote the draft would be a change nobody asked for, and the person
 * who pressed it would have no way to see what it did.
 */
export async function restoreRevisionAction(formData: FormData): Promise<void> {
  const slug = String(formData.get('slug') ?? '');
  const lessonId = String(formData.get('lessonId') ?? '');
  const revisionId = String(formData.get('revisionId') ?? '');
  const locale = String(formData.get('locale') ?? 'ar') === 'en' ? 'en' : 'ar';
  const back = '/' + locale + '/editor/' + slug;

  const actor = await getActor();
  if (!actor) redirect('/' + locale + '/login');
  if (!can(actor, 'lesson:create')) redirect(back + '?refused=not-allowed');

  const revision = await getRevision(actor, lessonId, revisionId);
  if (!revision) redirect(back + '?refused=missing-revision');

  const jar = await cookies();
  jar.set(DRAFT_COOKIE, JSON.stringify({ source: revision.source, issues: [] }), {
    maxAge: 60,
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
  });
  redirect(back + '?restored=1');
}
