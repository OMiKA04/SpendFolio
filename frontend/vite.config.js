import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  let apiOrigin = '';

  if (mode === 'mobile') {
    const value = env.SPENDFOLIO_MOBILE_API_ORIGIN;
    const url = URL.canParse(value) ? new URL(value) : null;
    if (!url || url.protocol !== 'https:' || url.username || url.password ||
        url.pathname !== '/' || url.search || url.hash) {
      throw new Error('Set SPENDFOLIO_MOBILE_API_ORIGIN to an HTTPS origin, without a path or credentials.');
    }
    apiOrigin = url.origin;
  }

  return {
    build: mode === 'mobile' ? { target: ['safari15', 'chrome96'] } : undefined,
    define: { __SPENDFOLIO_MOBILE_API_ORIGIN__: JSON.stringify(apiOrigin) },
    server: {
      proxy: {
        '/api': env.SPENDFOLIO_API_TARGET || env.RUPEEFLOW_API_TARGET || 'http://localhost:8080',
      },
    },
  };
});
