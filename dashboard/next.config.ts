import type { NextConfig } from "next";

// Cambiar a false cuando se reabra la captación comercial pública
const PUBLIC_MAINTENANCE_MODE = true;

const nextConfig: NextConfig = {
  productionBrowserSourceMaps: false,
  typescript: {
    ignoreBuildErrors: true,
  },
  async rewrites() {
    if (!PUBLIC_MAINTENANCE_MODE) return [];
    return {
      beforeFiles: [
        { source: "/comunas", destination: "/" },
        { source: "/comunas/:path*", destination: "/" },
        { source: "/servicios", destination: "/" },
        { source: "/servicios/:path*", destination: "/" },
        { source: "/blog", destination: "/" },
        { source: "/blog/:path*", destination: "/" },
        { source: "/cotizar", destination: "/" },
        { source: "/cotizar/:path*", destination: "/" },
        { source: "/contacto", destination: "/" },
        { source: "/contacto/:path*", destination: "/" },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
};

export default nextConfig;
