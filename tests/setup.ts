/** Vitest does not read .env.local the way Next does. Load it before any module
 *  that reads the environment. */
import '../scripts/load-env.ts';
