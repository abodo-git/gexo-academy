import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const config: NextConfig = {
  /**
   * The headers every response carries. A policy a page cannot see is not a policy, so these are set here rather
   * than left to the host: `nosniff` so a stored file cannot be read as something it is not, a referrer that stops
   * leaking a lesson's url to whoever it links to, permissions the product never uses, and a frame rule that keeps
   * the site out of someone else's frame.
   *
   * The content policy is not here on purpose: a script policy that means anything needs a nonce per request, and a
   * nonce needs middleware. That is the next step, and a policy shipped without it would be `unsafe-inline` in a
   * comment - worse than none, because it reads like protection.
   */
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        ],
      },
    ];
  },

  async redirects() {
    return [
      // Arabic is the original, so the bare domain opens the Arabic tree.
      { source: '/', destination: '/ar', permanent: false },
    ];
  },
};

export default withNextIntl(config);
