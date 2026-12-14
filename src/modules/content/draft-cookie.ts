/** The one name the editor uses for the text a refused save hands back. It lives outside
 *  the server action because a `'use server'` module may only export async functions. */
export const DRAFT_COOKIE = 'editor-draft';
