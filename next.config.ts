import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 다른 사이트가 이 앱을 iframe으로 띄우지 못하게 한다(클릭재킹 막기). frame-ancestors가 새 방식, X-Frame-Options는 옛 브라우저용
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
        ],
      },
    ];
  },
};

export default nextConfig;
