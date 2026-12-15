import { getActor } from '@/lib/session';
import { buildExport, exportFileName } from '@/modules/users/export';

/** My data, as a file. A session is the whole permission: the file is built from the person's own rows. */
export async function GET(): Promise<Response> {
  const actor = await getActor();
  if (!actor) return new Response('sign in first', { status: 401 });

  const takenAt = new Date();
  const file = await buildExport(actor, takenAt);
  if (!file) return new Response('nothing to export', { status: 403 });

  return new Response(JSON.stringify(file, null, 2), {
    status: 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': `attachment; filename="${exportFileName(takenAt)}"`,
      'cache-control': 'no-store',
    },
  });
}
