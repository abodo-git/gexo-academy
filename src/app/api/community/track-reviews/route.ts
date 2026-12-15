/**
 * Review a track: the stars and the words, as a plain form post.
 *
 * Nothing here decides who may review beyond "signed in": the catalogue is public, so anyone with an account
 * who has read the path can say what they thought of it. The stars follow the lesson rule and stay hidden
 * under the minimum; the words do not, because one review is the only review there may ever be.
 */
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { getActor } from '@/lib/session';
import { writeReview } from '@/modules/community/track-reviews';

const Input = z.object({
  slug: z.string().min(1).max(120),
  stars: z.coerce.number().int(),
  body: z.string().max(2_000),
  locale: z.enum(['ar', 'en']).default('ar'),
});

export async function POST(request: Request): Promise<Response> {
  const form = await request.formData();
  const parsed = Input.safeParse({
    slug: form.get('slug'),
    stars: form.get('stars'),
    body: form.get('body') ?? '',
    locale: form.get('locale') ?? 'ar',
  });
  if (!parsed.success) return new Response('bad request', { status: 400 });

  const actor = await getActor();
  const locale = parsed.data.locale;
  if (!actor) redirect(`/${locale}/login`);

  const result = await writeReview(actor, parsed.data.slug, {
    stars: parsed.data.stars,
    body: parsed.data.body,
  });
  redirect(
    `/${locale}/lessons?${result.ok ? 'reviewed=1' : `refused=${result.reason}`}#track-${parsed.data.slug}`,
  );
}
