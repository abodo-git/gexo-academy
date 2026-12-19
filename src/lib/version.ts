/**
 * The version this build carries, read from `package.json` rather than typed anywhere twice.
 *
 * A release needs a number a person can read off the site and match to a commit. `package.json` is the one place the
 * number is written; this module is the only reader, so the footer, the release notes and the tag cannot drift apart.
 */
import pkg from '../../package.json';

export const APP_VERSION: string = pkg.version;
