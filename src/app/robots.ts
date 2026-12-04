import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://mogesca.fly.dev';
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/login', '/cadastro', '/recuperar-senha'],
        disallow: ['/dashboard', '/escalas', '/funcionarias', '/configuracoes', '/usuarios', '/api/'],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
