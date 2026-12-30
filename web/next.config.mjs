/** @type {import('next').NextConfig} */
const isDev = process.env.NODE_ENV === 'development'
const nextConfig = {
  ...(!isDev ? { output: 'export' } : {}),
  trailingSlash: true,
  images: {
    unoptimized: true,
  },
  ...(isDev
    ? {
        async rewrites() {
          return [
            {
              source: '/api/relay/:path*',
              destination: `http://127.0.0.1:${process.env.CITADEL_RELAY_PORT ?? '8788'}/api/relay/:path*`,
            },
          ]
        },
      }
    : {}),
}

export default nextConfig
