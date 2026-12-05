'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  CalendarDays,
  Sparkles,
  Users,
  CalendarClock,
  Briefcase,
  Store,
  BarChart3,
  ShieldCheck,
  FileSpreadsheet,
  History,
  Settings,
  UserCog,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  Sun,
  Moon,
  Monitor,
  LogOut,
  ChevronRight,
  Building2,
  CreditCard,
  ArrowLeftRight,
  Layers,
  Scale,
  Bot,
  CalendarCheck,
  Shield,
} from 'lucide-react';
import { MogescaLogo } from '@/components/ui/MogescaLogo';
import { useTheme, ThemeMode } from './ThemeProvider';
import { EmployeeAvatar } from '@/components/ui/EmployeeAvatar';
import { ROLE_LEVEL, UserRole } from '@/lib/acl';

interface NavGroup {
  group: string;
  items: {
    href: string;
    label: string;
    minRole: UserRole;
    icon: React.ReactNode;
  }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    group: 'VISÃO GERAL',
    items: [
      {
        href: '/dashboard',
        label: 'Dashboard',
        minRole: 'OPERADORA',
        icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
      },
      {
        href: '/minha-escala',
        label: 'Minha Escala',
        minRole: 'OPERADORA',
        icon: <CalendarCheck className="w-4 h-4 shrink-0" />,
      },
      {
        href: '/unidades',
        label: 'Unidades',
        minRole: 'GERENTE',
        icon: <Building2 className="w-4 h-4 shrink-0" />,
      },
    ],
  },
  {
    group: 'PLANEJAMENTO',
    items: [
      {
        href: '/escalas',
        label: 'Escalas',
        minRole: 'SUPERVISORA',
        icon: <CalendarDays className="w-4 h-4 shrink-0" />,
      },
      {
        href: '/escalas/gerar',
        label: 'Gerar escala',
        minRole: 'SUPERVISORA',
        icon: <Sparkles className="w-4 h-4 shrink-0" />,
      },
      {
        href: '/trocas',
        label: 'Trocas de turno',
        minRole: 'OPERADORA',
        icon: <ArrowLeftRight className="w-4 h-4 shrink-0" />,
      },
      {
        href: '/cenarios',
        label: 'Cenários',
        minRole: 'SUPERVISORA',
        icon: <Layers className="w-4 h-4 shrink-0" />,
      },
    ],
  },
  {
    group: 'EQUIPE',
    items: [
      {
        href: '/colaboradores',
        label: 'Colaboradores',
        minRole: 'SUPERVISORA',
        icon: <Users className="w-4 h-4 shrink-0" />,
      },
      {
        href: '/disponibilidade',
        label: 'Disponibilidade',
        minRole: 'SUPERVISORA',
        icon: <CalendarClock className="w-4 h-4 shrink-0" />,
      },
      {
        href: '/jornadas',
        label: 'Jornadas',
        minRole: 'GERENTE',
        icon: <Briefcase className="w-4 h-4 shrink-0" />,
      },
    ],
  },
  {
    group: 'OPERAÇÃO',
    items: [
      {
        href: '/funcionamento',
        label: 'Funcionamento',
        minRole: 'GERENTE',
        icon: <Store className="w-4 h-4 shrink-0" />,
      },
      {
        href: '/cobertura',
        label: 'Cobertura',
        minRole: 'GERENTE',
        icon: <BarChart3 className="w-4 h-4 shrink-0" />,
      },
    ],
  },
  {
    group: 'INTELIGÊNCIA',
    items: [
      {
        href: '/regras',
        label: 'Regras de escala',
        minRole: 'GERENTE',
        icon: <ShieldCheck className="w-4 h-4 shrink-0" />,
      },
      {
        href: '/equilibrio',
        label: 'Equilíbrio & Trocas',
        minRole: 'SUPERVISORA',
        icon: <Scale className="w-4 h-4 shrink-0" />,
      },
      {
        href: '/assistente',
        label: 'Assistente IA',
        minRole: 'SUPERVISORA',
        icon: <Bot className="w-4 h-4 shrink-0" />,
      },
    ],
  },
  {
    group: 'GESTÃO',
    items: [
      {
        href: '/relatorios',
        label: 'Relatórios',
        minRole: 'OPERADORA',
        icon: <FileSpreadsheet className="w-4 h-4 shrink-0" />,
      },
      {
        href: '/historico',
        label: 'Histórico e versões',
        minRole: 'OPERADORA',
        icon: <History className="w-4 h-4 shrink-0" />,
      },
    ],
  },
  {
    group: 'SISTEMA',
    items: [
      {
        href: '/configuracoes',
        label: 'Configurações',
        minRole: 'GERENTE',
        icon: <Settings className="w-4 h-4 shrink-0" />,
      },
      {
        href: '/assinatura',
        label: 'Assinatura',
        minRole: 'GERENTE',
        icon: <CreditCard className="w-4 h-4 shrink-0" />,
      },
      {
        href: '/usuarios',
        label: 'Usuarios',
        minRole: 'ADMIN',
        icon: <UserCog className="w-4 h-4 shrink-0" />,
      },
      {
        href: '/backoffice',
        label: 'Backoffice SaaS',
        minRole: 'ADMIN',
        icon: <Shield className="w-4 h-4 shrink-0" />,
      },
    ],
  },
];

const PAGE_TITLES: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/minha-escala': 'Minha Escala',
  '/unidades': 'Unidades e lojas',
  '/escalas': 'Escalas',
  '/escalas/gerar': 'Gerar escala',
  '/trocas': 'Trocas de turno e folga',
  '/cenarios': 'Simulador de cenários',
  '/equilibrio': 'Equilíbrio e substituições',
  '/assistente': 'Assistente de planejamento',
  '/colaboradores': 'Colaboradores',
  '/disponibilidade': 'Disponibilidade',
  '/jornadas': 'Jornadas e regimes',
  '/funcionamento': 'Funcionamento da unidade',
  '/cobertura': 'Cobertura operacional',
  '/regras': 'Regras de escala',
  '/relatorios': 'Relatórios',
  '/historico': 'Histórico e versões',
  '/configuracoes': 'Configurações',
  '/assinatura': 'Assinatura e Planos',
  '/backoffice': 'Backoffice SaaS',
  '/usuarios': 'Usuarios e perfis',
};

const PUBLIC_LAYOUT_PATHS = ['/', '/login', '/cadastro', '/recuperar-senha'];

function canAccess(userRole: string | undefined, minRole: UserRole) {
  if (!userRole) return false;
  return (ROLE_LEVEL[userRole as UserRole] || 0) >= ROLE_LEVEL[minRole];
}

export function AppShell({
  user,
  storeName,
  storesCount = 1,
  logoutAction,
  children,
}: {
  user: { id: string; name: string; email: string; role: string } | null;
  storeName: string;
  storesCount?: number;
  logoutAction: () => Promise<void>;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { theme, setTheme } = useTheme();

  if (PUBLIC_LAYOUT_PATHS.includes(pathname) || !user) {
    return <div className="min-h-screen bg-background">{children}</div>;
  }

  const currentTitle =
    Object.entries(PAGE_TITLES).find(([path]) =>
      pathname === path || (path !== '/escalas' && pathname.startsWith(path))
    )?.[1] || 'Mogesca';

  const cycleTheme = () => {
    const order: ThemeMode[] = ['light', 'dark', 'system'];
    const next = order[(order.indexOf(theme) + 1) % order.length];
    setTheme(next);
  };

  const renderNav = (isMobile = false) => (
    <div className="flex flex-col h-full">
      <div className="h-16 px-4 flex items-center justify-between border-b border-border shrink-0">
        <Link
          href="/dashboard"
          onClick={() => isMobile && setMobileOpen(false)}
          className="flex items-center min-w-0"
        >
          <MogescaLogo
            size="sm"
            subtitle={storeName}
            collapsed={collapsed && !isMobile}
          />
        </Link>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Fechar menu"
            className="p-1.5 rounded-lg text-text-secondary hover:bg-surface-secondary"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
            title={collapsed ? 'Expandir menu' : 'Recolher menu'}
            className="p-1.5 rounded-lg text-text-secondary hover:text-foreground hover:bg-surface-secondary transition-colors"
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        )}
      </div>

      <nav aria-label="Menu principal" className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((item) =>
            canAccess(user.role, item.minRole)
          );
          if (visibleItems.length === 0) return null;

          return (
            <div key={group.group} className="space-y-1">
              {(!collapsed || isMobile) && (
                <p className="px-2.5 text-[10px] font-semibold tracking-wider text-text-muted uppercase mb-1.5">
                  {group.group}
                </p>
              )}
              {visibleItems.map((item) => {
                const isActive =
                  item.href === '/escalas'
                    ? pathname === '/escalas'
                    : pathname === item.href || pathname.startsWith(`${item.href}/`);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => isMobile && setMobileOpen(false)}
                    title={collapsed && !isMobile ? item.label : undefined}
                    className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                      isActive
                        ? 'bg-primary-light text-primary font-semibold'
                        : 'text-text-secondary hover:text-foreground hover:bg-surface-secondary'
                    } ${collapsed && !isMobile ? 'justify-center' : ''}`}
                  >
                    {item.icon}
                    {(!collapsed || isMobile) && (
                      <span className="truncate">{item.label}</span>
                    )}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>

      <div className="p-3 border-t border-border shrink-0">
        <div
          className={`flex items-center gap-2.5 p-2 rounded-lg bg-surface-secondary/70 ${
            collapsed && !isMobile ? 'justify-center' : ''
          }`}
        >
          <EmployeeAvatar name={user.name} size="sm" />
          {(!collapsed || isMobile) && (
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-foreground truncate">{user.name}</p>
              <p className="text-[11px] text-text-muted truncate">{user.role}</p>
            </div>
          )}
          {(!collapsed || isMobile) && (
            <form action={logoutAction}>
              <button
                type="submit"
                title="Sair do sistema"
                aria-label="Sair"
                className="p-1.5 rounded-md text-text-secondary hover:text-danger hover:bg-danger-bg transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-3 focus:py-2 focus:rounded-lg focus:bg-primary focus:text-primary-foreground focus:text-xs focus:font-semibold"
      >
        Ir para o conteúdo principal
      </a>
      <aside
        className={`hidden lg:flex flex-col border-r border-border bg-surface shrink-0 sticky top-0 h-screen transition-all duration-200 print:hidden ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        {renderNav(false)}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex print:hidden">
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-surface border-r border-border h-full">
            {renderNav(true)}
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-surface/90 backdrop-blur border-b border-border px-4 lg:px-6 flex items-center justify-between gap-4 sticky top-0 z-30 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Abrir menu"
              className="lg:hidden p-2 rounded-lg text-text-secondary hover:text-foreground hover:bg-surface-secondary"
            >
              <Menu className="w-5 h-5" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-text-secondary min-w-0">
              <Link href="/dashboard" className="hover:text-foreground hidden sm:inline">
                Início
              </Link>
              <ChevronRight className="w-3.5 h-3.5 text-text-muted hidden sm:inline shrink-0" />
              <span className="font-semibold text-foreground truncate">{currentTitle}</span>
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/unidades"
              className="hidden md:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-border bg-surface hover:bg-surface-secondary text-xs font-medium text-text-secondary hover:text-foreground transition-colors"
            >
              <Building2 className="w-3.5 h-3.5 text-primary" />
              <span className="truncate max-w-[140px]">{storeName}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary-light text-primary font-semibold tabular-nums">
                {storesCount}
              </span>
            </Link>

            <button
              type="button"
              onClick={cycleTheme}
              title={`Tema: ${theme === 'light' ? 'Claro' : theme === 'dark' ? 'Escuro' : 'Sistema'}`}
              aria-label="Alternar tema"
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-border bg-surface hover:bg-surface-secondary text-xs font-medium text-text-secondary hover:text-foreground transition-colors"
            >
              {theme === 'light' && <Sun className="w-3.5 h-3.5" />}
              {theme === 'dark' && <Moon className="w-3.5 h-3.5" />}
              {theme === 'system' && <Monitor className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">
                {theme === 'light' ? 'Claro' : theme === 'dark' ? 'Escuro' : 'Sistema'}
              </span>
            </button>

            <form action={logoutAction} className="lg:hidden">
              <button
                type="submit"
                aria-label="Sair"
                className="h-8 px-2.5 rounded-lg border border-border bg-surface hover:bg-danger-bg text-xs font-medium text-text-secondary hover:text-danger transition-colors flex items-center gap-1"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sair</span>
              </button>
            </form>
          </div>
        </header>

        <main id="main-content" className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 pb-24 lg:py-6 lg:pb-8">
          {children}
        </main>

        {/* Mobile / PWA Bottom Navigation */}
        <nav
          aria-label="Navegação rápida mobile"
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-surface/95 backdrop-blur border-t border-border px-2 py-1.5 flex items-center justify-around print:hidden"
        >
          <Link
            href="/dashboard"
            className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg text-[10px] font-medium ${
              pathname === '/dashboard' ? 'text-primary' : 'text-text-secondary'
            }`}
          >
            <LayoutDashboard className="w-4 h-4" />
            <span>Início</span>
          </Link>
          <Link
            href="/minha-escala"
            className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg text-[10px] font-medium ${
              pathname === '/minha-escala' ? 'text-primary' : 'text-text-secondary'
            }`}
          >
            <CalendarCheck className="w-4 h-4" />
            <span>Minha Escala</span>
          </Link>
          {canAccess(user.role, 'SUPERVISORA') && (
            <Link
              href="/escalas"
              className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg text-[10px] font-medium ${
                pathname.startsWith('/escalas') ? 'text-primary' : 'text-text-secondary'
              }`}
            >
              <CalendarDays className="w-4 h-4" />
              <span>Escalas</span>
            </Link>
          )}
          <Link
            href="/trocas"
            className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg text-[10px] font-medium ${
              pathname === '/trocas' ? 'text-primary' : 'text-text-secondary'
            }`}
          >
            <ArrowLeftRight className="w-4 h-4" />
            <span>Trocas</span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg text-[10px] font-medium text-text-secondary"
          >
            <Menu className="w-4 h-4" />
            <span>Menu</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
