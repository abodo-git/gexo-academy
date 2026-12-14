import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const config: NextConfig = {
  async redirects() {
    return [
      // Arabic is the original, so the bare domain opens the Arabic tree.
      { source: '/', destination: '/ar', permanent: false },
    ];
  },
};

export default withNextIntl(config);
