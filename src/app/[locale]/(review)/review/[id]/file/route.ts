import { getActor } from '@/lib/session';
import { readProofFile } from '@/modules/lessons/proofs';

/** The stored bytes, for a reviewer or for the learner who sent them. Anyone else gets
 *  the same 404 as a proof that does not exist, so an id guesses nothing. */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const actor = await getActor();
  const file = await readProofFile(actor, id);
  if (!file) return new Response('not found', { status: 404 });

  const name = file.name.split('/').pop() ?? 'proof';
  return new Response(file.bytes as unknown as BodyInit, {
    headers: {
      'content-type': file.mime,
      'content-disposition': `inline; filename="${name.replace(/"/g, '')}"`,
      'cache-control': 'private, no-store',
    },
  });
}
