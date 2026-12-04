import Link from 'next/link';
import {
  Sparkles,
  Building2,
  ShieldCheck,
  BarChart3,
  FileSpreadsheet,
  CheckCircle2,
  ArrowRight,
  Layers,
  Store,
  Stethoscope,
  ShoppingBag,
  UtensilsCrossed,
} from 'lucide-react';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { MOGESCA_PLANS, formatBRL } from '@/lib/plans';
import { MogescaLogo } from '@/components/ui/MogescaLogo';

export const dynamic = 'force-dynamic';

const FEATURES = [
  {
    icon: <Sparkles className="w-5 h-5" />,
    title: 'Geração inteligente em segundos',
    desc: 'Monte escalas semanais automaticamente respeitando disponibilidade, folgas, turnos de abertura/fechamento e habilidades.',
  },
  {
    icon: <Building2 className="w-5 h-5" />,
    title: 'Gestão multi-unidade centralizada',
    desc: 'Ideal para grupos com 2, 12 ou 50+ lojas espalhadas por várias cidades. Padronize regras sem perder a flexibilidade local.',
  },
  {
    icon: <ShieldCheck className="w-5 h-5" />,
    title: 'Bloqueio automático de conflitos',
    desc: 'O sistema impede a publicação quando há violação de descanso mínimo, excesso de horas ou falta de funções obrigatórias.',
  },
  {
    icon: <BarChart3 className="w-5 h-5" />,
    title: 'Cobertura por faixa horária',
    desc: 'Visualize déficits e excessos de equipe em janelas de 30 ou 60 minutos antes que o problema aconteça na operação.',
  },
  {
    icon: <FileSpreadsheet className="w-5 h-5" />,
    title: 'Exportação executiva CSV, Excel e PDF',
    desc: 'Compartilhe escalas prontas com a equipe e gere relatórios consolidados de horas, folgas e cobertura em um clique.',
  },
  {
    icon: <Layers className="w-5 h-5" />,
    title: 'Versionamento e trilha de auditoria',
    desc: 'Compare versões lado a lado, saiba quem alterou cada turno e mantenha backups automáticos com verificação de integridade.',
  },
];

const PLANS = Object.values(MOGESCA_PLANS).map((p) => ({
  name: p.name,
  subtitle: p.subtitle,
  price: p.monthlyPriceCents > 0 ? formatBRL(p.monthlyPriceCents) : 'Sob consulta',
  period: p.monthlyPriceCents > 0 ? '/mês' : '',
  yearlyHint:
    p.monthlyPriceCents > 0
      ? `ou ${formatBRL(p.yearlyMonthlyEquivalentCents)}/mês no anual`
      : 'Condições personalizadas',
  desc: p.tagline,
  highlight: Boolean(p.popular),
  items: p.features,
  cta:
    p.code === 'PRO'
      ? 'Testar Pro 14 dias grátis'
      : p.code === 'ENTERPRISE'
      ? 'Falar com especialista'
      : 'Começar agora',
}));

export default async function HomePage() {
  const isDev = process.env.NODE_ENV !== 'production';
  const [user, stores, employeesCount, schedulesCount, openViolationsCount] = await Promise.all([
    getCurrentUser().catch(() => null),
    prisma.store.findMany({
      where: { active: true },
      orderBy: { createdAt: 'asc' },
      take: 3,
      include: { _count: { select: { employees: true } } },
    }).catch(() => []),
    prisma.employee.count({ where: { active: true } }).catch(() => 0),
    prisma.schedule.count().catch(() => 0),
    prisma.scheduleViolation.count({ where: { resolved: false } }).catch(() => 0),
  ]);

  const previewUnits = isDev && stores.length === 0
    ? [
        { id: 'dev-1', name: 'Unidade Campinas Centro (Dev)', staffCount: 8 },
        { id: 'dev-2', name: 'Unidade Indaiatuba (Dev)', staffCount: 6 },
        { id: 'dev-3', name: 'Unidade Valinhos (Dev)', staffCount: 5 },
      ]
    : stores.map((s) => ({
        id: s.id,
        name: s.name,
        staffCount: s._count.employees,
      }));

  const displayStoresCount = isDev && stores.length === 0 ? 12 : stores.length;
  const displayEmployeesCount = isDev && employeesCount === 0 ? 48 : employeesCount;
  const displayViolationsCount = isDev && schedulesCount === 0 ? 0 : openViolationsCount;

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Public Navbar */}
      <header className="sticky top-0 z-40 border-b border-border bg-surface/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center">
            <MogescaLogo size="md" />
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-text-secondary">
            <a href="#recursos" className="hover:text-foreground transition-colors">
              Recursos
            </a>
            <a href="#segmentos" className="hover:text-foreground transition-colors">
              Segmentos
            </a>
            <a href="#planos" className="hover:text-foreground transition-colors">
              Planos
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            {user ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-primary hover:bg-primary-hover text-primary-foreground text-sm font-semibold shadow-soft transition-all"
              >
                <span>Ir para o Painel</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="inline-flex items-center h-9 px-3.5 rounded-lg border border-border bg-surface hover:bg-surface-secondary text-sm font-medium text-foreground transition-colors"
                >
                  Entrar
                </Link>
                <Link
                  href="/cadastro"
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-primary hover:bg-primary-hover text-primary-foreground text-sm font-semibold shadow-soft transition-all active:scale-[0.98]"
                >
                  <span>Testar grátis</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden pt-16 pb-20 sm:pt-24 sm:pb-28">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary-light text-primary text-xs font-semibold border border-primary/20">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Mogesca • Motor Gerador de Escalas Multi-Unidade</span>
              </div>

              <h1 className="font-display text-4xl sm:text-5xl font-extrabold text-foreground tracking-tight leading-[1.1]">
                Escalas inteligentes para equipes que{' '}
                <span className="text-primary">não podem parar</span>.
              </h1>

              <p className="text-base sm:text-lg text-text-secondary leading-relaxed max-w-xl">
                Substitua planilhas manuais por um motor de planejamento que respeita
                regras trabalhistas, cobertura por horário e disponibilidade da equipe —
                de 1 loja a redes com dezenas de unidades.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/cadastro"
                  className="inline-flex items-center gap-2 h-12 px-6 rounded-xl bg-primary hover:bg-primary-hover text-primary-foreground text-sm font-semibold shadow-[0_4px_14px_rgba(79,70,229,0.32)] transition-all active:scale-[0.98]"
                >
                  <span>Começar gratuitamente</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 h-12 px-6 rounded-xl border border-border bg-surface hover:bg-surface-secondary text-sm font-semibold text-foreground shadow-soft transition-colors"
                >
                  <span>Acessar minha conta</span>
                </Link>
              </div>

              <div className="grid grid-cols-3 gap-4 pt-4 border-t border-border max-w-lg tabular-nums">
                <div>
                  <p className="text-xl font-bold text-foreground">-85%</p>
                  <p className="text-xs text-text-secondary">Tempo montando escalas</p>
                </div>
                <div>
                  <p className="text-xl font-bold text-foreground">100%</p>
                  <p className="text-xs text-text-secondary">Validação de regras</p>
                </div>
                <div>
                  <p className="text-xl font-bold text-foreground">Multi-loja</p>
                  <p className="text-xs text-text-secondary">Controle centralizado</p>
                </div>
              </div>
            </div>

            {/* Product Preview Card */}
            <div className="lg:col-span-6">
              <div className="bg-surface border border-border rounded-2xl shadow-popover p-5 sm:p-6 space-y-5">
                <div className="flex items-center justify-between gap-3 pb-4 border-b border-border">
                  <div>
                    <p className="text-xs font-semibold text-primary uppercase tracking-wider">
                      {isDev ? 'Prévia do Painel • Dados de Desenvolvimento' : 'Operação em Produção • Dados Reais'}
                    </p>
                    <h2 className="text-base font-bold text-foreground mt-0.5">
                      Cobertura &amp; Conformidade em Tempo Real
                    </h2>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-success-bg text-success">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {displayViolationsCount === 0 ? 'Em conformidade' : `${displayViolationsCount} alerta(s)`}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3 tabular-nums">
                  <div className="p-3 rounded-xl bg-surface-secondary border border-border">
                    <p className="text-[11px] text-text-muted">Unidades ativas</p>
                    <p className="text-xl font-bold text-foreground mt-1">{displayStoresCount}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-surface-secondary border border-border">
                    <p className="text-[11px] text-text-muted">Colaboradores</p>
                    <p className="text-xl font-bold text-success mt-1">{displayEmployeesCount}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-surface-secondary border border-border">
                    <p className="text-[11px] text-text-muted">Conflitos ativos</p>
                    <p className="text-xl font-bold text-foreground mt-1">{displayViolationsCount}</p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {previewUnits.length === 0 ? (
                    <div className="p-4 rounded-xl border border-dashed border-border text-center text-xs text-text-secondary">
                      Nenhuma unidade cadastrada ainda. Crie sua conta para adicionar sua primeira loja.
                    </div>
                  ) : (
                    previewUnits.map((u) => (
                      <div
                        key={u.id}
                        className="flex items-center justify-between p-3 rounded-xl border border-border bg-background/60 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-2 h-2 rounded-full bg-success shrink-0" />
                          <span className="font-semibold text-foreground truncate">{u.name}</span>
                        </div>
                        <div className="flex items-center gap-3 tabular-nums text-text-secondary shrink-0">
                          <span className="px-2 py-0.5 rounded-md bg-primary-light text-primary font-semibold">
                            {u.staffCount} equipe
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Segments */}
      <section id="segmentos" className="py-16 border-y border-border bg-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <p className="text-xs font-semibold text-primary uppercase tracking-wider">
              Feito para qualquer operação presencial
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-foreground">
              Adaptável ao seu segmento, regime e cidade
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                icon: <ShoppingBag className="w-5 h-5" />,
                title: 'Redes de Lojas e Varejo',
                desc: 'Controle abertura, fechamento, operadores de caixa e picos de fim de semana.',
              },
              {
                icon: <UtensilsCrossed className="w-5 h-5" />,
                title: 'Alimentação e Franquias',
                desc: 'Ajuste cobertura por sazonalidade, feriados e eventos locais.',
              },
              {
                icon: <Stethoscope className="w-5 h-5" />,
                title: 'Clínicas e Farmácias',
                desc: 'Garanta habilidades obrigatórias em cada turno sem estourar carga horária.',
              },
              {
                icon: <Store className="w-5 h-5" />,
                title: 'Serviços e Operações',
                desc: 'Regimes flexíveis (5x2, 6x1 ou customizados) com registro de auditoria.',
              },
            ].map((seg) => (
              <div
                key={seg.title}
                className="p-5 rounded-2xl border border-border bg-background/50 space-y-2.5"
              >
                <span className="w-10 h-10 rounded-xl bg-primary-light text-primary flex items-center justify-center">
                  {seg.icon}
                </span>
                <h3 className="text-sm font-bold text-foreground">{seg.title}</h3>
                <p className="text-xs text-text-secondary leading-relaxed">{seg.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="recursos" className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <p className="text-xs font-semibold text-primary uppercase tracking-wider">
              Recursos completos
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-foreground">
              Tudo o que supervisoras e gerentes precisam no dia a dia
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map((f) => (
              <div
                key={f.title}
                className="p-6 rounded-2xl border border-border bg-surface shadow-card space-y-3"
              >
                <span className="w-10 h-10 rounded-xl bg-primary-light text-primary flex items-center justify-center">
                  {f.icon}
                </span>
                <h3 className="text-base font-bold text-foreground">{f.title}</h3>
                <p className="text-sm text-text-secondary leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="planos" className="py-20 border-t border-border bg-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <p className="text-xs font-semibold text-primary uppercase tracking-wider">
              Planos Mogesca • 14 dias grátis no Pro (sem cartão)
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-foreground">
              Escolha o plano que acompanha o tamanho da sua operação
            </h2>
            <p className="text-sm text-text-secondary">
              Comece gratuitamente. Gere sua primeira escala inteligente e descubra o que pode melhorar na sua operação.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
            {PLANS.map((plan) => (
              <div
                key={plan.name}
                className={`p-6 rounded-2xl border flex flex-col justify-between space-y-6 ${
                  plan.highlight
                    ? 'border-primary bg-background shadow-popover ring-1 ring-primary/20'
                    : 'border-border bg-background/50 shadow-card'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-foreground">{plan.name}</h3>
                      <p className="text-[11px] text-text-muted">{plan.subtitle}</p>
                    </div>
                    {plan.highlight && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-primary text-primary-foreground shrink-0">
                        Recomendado
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="flex items-baseline gap-1">
                      <span className="text-2xl font-extrabold text-foreground tabular-nums">
                        {plan.price}
                      </span>
                      {plan.period && (
                        <span className="text-xs text-text-secondary">{plan.period}</span>
                      )}
                    </div>
                    <p className="text-[11px] text-success mt-0.5 tabular-nums">{plan.yearlyHint}</p>
                  </div>
                  <p className="text-xs text-text-secondary leading-relaxed">{plan.desc}</p>
                  <ul className="space-y-2 pt-1">
                    {plan.items.map((item) => (
                      <li key={item} className="flex items-start gap-2 text-xs text-foreground">
                        <CheckCircle2 className="w-3.5 h-3.5 text-success shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href="/cadastro"
                  className={`inline-flex items-center justify-center h-10 px-4 rounded-xl text-xs font-semibold transition-all ${
                    plan.highlight
                      ? 'bg-primary hover:bg-primary-hover text-primary-foreground shadow-soft'
                      : 'border border-border bg-surface hover:bg-surface-secondary text-foreground'
                  }`}
                >
                  {plan.cta}
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border py-10 bg-background">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-text-muted">
          <MogescaLogo size="sm" subtitle="MOtor Gerador de ESCAlas Multi-Unidade" />
          <div className="flex items-center gap-4">
            <Link href="/login" className="hover:text-foreground">
              Entrar
            </Link>
            <Link href="/cadastro" className="hover:text-foreground">
              Criar conta
            </Link>
            <Link href="/recuperar-senha" className="hover:text-foreground">
              Recuperar senha
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
