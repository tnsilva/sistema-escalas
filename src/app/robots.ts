import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://mogesca.fly.dev';
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/login', '/cadastro'],
        disallow: [
          '/dashboard',
          '/escalas',
          '/funcionarias',
          '/configuracoes',
          '/usuarios',
          '/unidades',
          '/trocas',
          '/relatorios',
          '/minha-escala',
          '/assinatura',
          '/backoffice',
          '/confirmar-email',
          '/recuperar-senha',
          '/api/',
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
