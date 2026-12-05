import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { logoutAction } from '@/app/actions';
import { ThemeProvider, ThemeMode } from '@/components/layout/ThemeProvider';
import { AppShell } from '@/components/layout/AppShell';
import { ToastProvider } from '@/components/feedback/ToastProvider';
import { GoogleAnalytics } from '@/components/analytics/GoogleAnalytics';
import { PwaRegistrar } from '@/components/pwa/PwaRegistrar';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-jakarta',
  weight: ['500', '600', '700', '800'],
  display: 'swap',
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://mogesca.fly.dev';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'Mogesca — Motor Gerador de Escalas Multi-Unidade',
    template: '%s | Mogesca',
  },
  description:
    'Mogesca (Motor Gerador de Escalas): crie, valide e publique escalas de trabalho multi-unidade em minutos. Conformidade trabalhista automática, cobertura por faixa horária e controle para redes de lojas, varejo e serviços.',
  keywords: [
    'Mogesca',
    'motor gerador de escalas',
    'gerador de escalas de trabalho',
    'gestão de escalas',
    'escala 5x2 e 6x1',
    'controle de cobertura operacional',
    'software para redes de lojas',
    'escala de colaboradores',
    'compliance trabalhista',
  ],
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    locale: 'pt_BR',
    url: SITE_URL,
    siteName: 'Mogesca',
    title: 'Mogesca — Motor Gerador de Escalas Multi-Unidade',
    description:
      'Reduza erros, garanta cobertura por horário e gerencie 1 ou 50+ unidades em uma única plataforma SaaS.',
    images: [
      {
        url: '/images/hero-ops.jpg',
        width: 1200,
        height: 630,
        alt: 'Mogesca — Motor Gerador de Escalas Multi-Unidade',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Mogesca — Motor Gerador de Escalas',
    description:
      'Planejamento automático de escalas, validação de regras e gestão multi-unidade.',
    images: ['/images/hero-ops.jpg'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1,
    },
  },
  verification: {
    google: 'CTnd8SSjSMPTvYlx-TgRQhtNLu8LQd-yEt_cNE0gXlY',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Mogesca',
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#4F46E5' },
    { media: '(prefers-color-scheme: dark)', color: '#0B0F19' },
  ],
};

const THEME_INIT_SCRIPT = `
(function() {
  try {
    var saved = localStorage.getItem('escala-theme');
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    var isDark = saved === 'dark' || (saved !== 'light' && prefersDark);
    if (isDark) document.documentElement.classList.add('dark');
  } catch (e) {}
})();
`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const activeStoreId = cookies().get('mogesca_store')?.value || 'default-store';

  const [settings, store, stores, user] = await Promise.all([
    prisma.storeSetting.findUnique({ where: { storeId: activeStoreId } }).catch(() => null),
    prisma.store.findUnique({ where: { id: activeStoreId } }).catch(() => null),
    prisma.store.findMany({ where: { active: true }, orderBy: { createdAt: 'asc' } }).catch(() => []),
    getCurrentUser().catch(() => null),
  ]);

  const activeStore = store || stores[0] || null;

  const dbTheme = (settings?.theme === 'dark' || settings?.theme === 'light'
    ? settings.theme
    : 'system') as ThemeMode;

  return (
    <html lang="pt-BR" className={`${inter.variable} ${jakarta.variable}`} suppressHydrationWarning>
      <head>
        <GoogleAnalytics />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="font-sans min-h-screen bg-background text-foreground overflow-x-hidden">
        <PwaRegistrar />
        <ThemeProvider defaultTheme={dbTheme}>
          <ToastProvider>
            <AppShell
              user={
                user
                  ? {
                      id: user.id,
                      name: user.name,
                      email: user.email,
                      role: user.role,
                    }
                  : null
              }
              storeName={activeStore?.name || 'Unidade Matriz'}
              storesCount={stores.length}
              logoutAction={logoutAction}
            >
              {children}
            </AppShell>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
