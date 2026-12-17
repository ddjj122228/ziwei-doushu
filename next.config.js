/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['lunar-javascript'],
  allowedDevOrigins: ['192.168.1.13', 'localhost', '127.0.0.1'],
  typescript: { ignoreBuildErrors: true },
};

module.exports = nextConfig;
