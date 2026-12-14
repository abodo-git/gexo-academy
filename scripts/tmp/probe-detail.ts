import '../load-env.ts';
import { getEditableLesson } from '../../src/modules/content/editor.ts';
const actor = { id: 'x', email: 'owner@sample.invalid', roles: ['owner' as const] };
const d = await getEditableLesson(actor, 'zz-publish-fixture'); console.log('detail:', JSON.stringify({ ...d, source: d?.source ? d.source.slice(0, 20) : null }));
process.exit(0);
