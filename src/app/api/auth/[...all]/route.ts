import { toNextJsHandler } from 'better-auth/next-js';
import { auth } from '@/lib/auth';

/** Every auth route the library owns: magic link send, verify, session, sign out. */
export const { GET, POST } = toNextJsHandler(auth);
