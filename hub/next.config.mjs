const authBackend = process.env.PPIT_AUTH_BACKEND_ORIGIN || 'http://127.0.0.1:3002';

const config = {
  async rewrites() {
    return [
      { source: '/assets/:path*', destination: `${authBackend}/assets/:path*` },
      { source: '/fonts/:path*', destination: `${authBackend}/fonts/:path*` },
      { source: '/api/public/brand', destination: `${authBackend}/api/public/brand` },
    ];
  },
};

export default config;
