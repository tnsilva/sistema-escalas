import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, isAuthorizedRole } from '@/lib/auth';
import { logoutAction } from '@/app/actions';
import { NAV_ITEMS } from '@/lib/acl';

export const metadata: Metadata = {
  title: 'Sistema Inteligente de Escalas - Sorveteria',
  description: 'Gestao operacional e geracao automatica de escalas',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [settings, user] = await Promise.all([
    prisma.storeSetting.findUnique({ where: { storeId: 'default-store' } }),
    getCurrentUser(),
  ]);
  const isDark = settings?.theme === 'dark';

  return (
    <html lang="pt-BR">
      <body
        className={`${
          isDark ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900'
        } min-h-screen flex flex-col`}
      >
        <header className="bg-indigo-700 text-white shadow-md print:hidden">
          <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-4">
            <Link href="/" className="font-bold text-lg tracking-tight">
              EscalaFacil Sorveteria
            </Link>
            <nav className="flex flex-wrap gap-2 text-sm font-medium">
              {NAV_ITEMS.filter((item) => user && isAuthorizedRole(user.role, item.minRole)).map(
                (item) => (
                  <Link key={item.href} href={item.href} className="px-3 py-1.5 rounded hover:bg-indigo-600">
                    {item.label}
                  </Link>
                )
              )}
            </nav>
            <div className="flex items-center gap-2 text-xs">
              {user ? (
                <>
                  <span className="bg-indigo-600/70 px-2 py-1 rounded">
                    {user.name} • {user.role}
                  </span>
                  <form action={logoutAction}>
                    <button className="bg-white/15 hover:bg-white/25 px-2 py-1 rounded" type="submit">
                      Sair
                    </button>
                  </form>
                </>
              ) : (
                <Link href="/login" className="bg-white/15 hover:bg-white/25 px-2 py-1 rounded">
                  Entrar
                </Link>
              )}
            </div>
          </div>
        </header>
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6">{children}</main>
      </body>
    </html>
  );
}
