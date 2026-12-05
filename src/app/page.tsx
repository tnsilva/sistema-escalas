import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowRight,
  Building2,
  CalendarCheck2,
  Check,
  CheckCircle2,
  Clock,
  Coffee,
  FileSpreadsheet,
  Scale,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Stethoscope,
  Store,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { getCurrentUser } from '@/lib/auth';
import { MOGESCA_PLANS, formatBRL } from '@/lib/plans';
import { MogescaLogo } from '@/components/ui/MogescaLogo';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Mogesca — Gerador Automático de Escalas 5×2 e 6×1 Multi-Unidade',
  description:
    'Crie, valide e publique escalas de trabalho 5×2 e 6×1 em minutos. Controle intervalos, abertura, fechamento, cobertura por faixa horária e conformidade trabalhista.',
  alternates: {
    canonical: '/',
  },
};

const FEATURES = [
  {
    icon: <CalendarCheck2 className="w-5 h-5" />,
    title: 'Escalas 5×2 e 6×1 em minutos',
    desc: 'Monte semanas, quinzenas ou o mês inteiro considerando abertura, fechamento, carga horária e folgas consecutivas ou alternadas.',
  },
  {
    icon: <Coffee className="w-5 h-5" />,
    title: 'Intervalos diferentes por pessoa',
    desc: 'O sistema escalona almoços e pausas automaticamente entre colegas do mesmo turno para o balcão nunca ficar descoberto.',
  },
  {
    icon: <ShieldCheck className="w-5 h-5" />,
    title: 'Trava contra erros trabalhistas',
    desc: 'Validador independente barra publicações com menos de 11h entre turnos, falta de caixa no fechamento ou dois domingos seguidos.',
  },
  {
    icon: <Building2 className="w-5 h-5" />,
    title: 'Empresa, lojas e equipe organizados',
    desc: 'Cadastre sua empresa e gerencie uma ou várias filiais no mesmo painel, mantendo cada unidade com suas próprias regras e horários.',
  },
  {
    icon: <Smartphone className="w-5 h-5" />,
    title: 'Portal do colaborador no celular',
    desc: 'Cada pessoa consulta seus turnos, horários de intervalo e folgas pelo celular (PWA) e solicita trocas com aprovação da gerência.',
  },
  {
    icon: <FileSpreadsheet className="w-5 h-5" />,
    title: 'Impressão, PDF, Excel e histórico',
    desc: 'Exporte a escala pronta para imprimir ou enviar no grupo, compare versões lado a lado e mantenha auditoria de alterações.',
  },
];

const COMPARISON_ROWS = [
  {
    topic: 'Tempo para fechar a escala mensal',
    spreadsheet: '3 a 5 horas conferindo célula por célula',
    mogesca: 'Menos de 5 minutos com geração e revisão',
  },
  {
    topic: 'Intervalos de almoço no mesmo turno',
    spreadsheet: 'Fácil esquecer e deixar 2 pessoas saindo juntas',
    mogesca: 'Escalonado automaticamente por colaborador',
  },
  {
    topic: 'Horário diferente Seg–Sex vs. Fim de semana',
    spreadsheet: 'Digitação manual sujeita a erro de horário',
    mogesca: 'Carregado automático por dia da semana e turno',
  },
  {
    topic: 'Descanso de 11h e regra de domingos',
    spreadsheet: 'Só descobre o erro depois que já virou hora extra',
    mogesca: 'Bloqueio preventivo antes de publicar',
  },
  {
    topic: 'Alterações de última hora e trocas',
    spreadsheet: 'Foto riscada no papel ou arquivo "final_v7.xlsx"',
    mogesca: 'Edição com revalidação instantânea e histórico',
  },
];

const FAQS = [
  {
    q: 'Funciona para quem usa escala 5×2 com folgas não consecutivas?',
    a: 'Sim. Você pode escolher se a semana 5×2 exige duas folgas seguidas ou se permite folgas alternadas — por exemplo, folga no domingo + 1 dia na semana, e na outra semana 2 folgas distribuídas entre segunda e sábado.',
  },
  {
    q: 'Consigo configurar horários diferentes para segunda a sexta e fins de semana?',
    a: 'Sim. Em Funcionamento e Turnos você define horários específicos para dias úteis (ex: 10:00 às 19:24) e sábados, domingos e feriados (ex: 09:00 às 18:24). Ao gerar ou trocar um turno na grade, o horário e o intervalo já vêm preenchidos.',
  },
  {
    q: 'E se eu precisar fazer ajustes manuais depois de gerar a escala?',
    a: 'Toda escala pode ser ajustada manualmente direto na grade. A cada alteração, o validador recalcula cobertura, horas e descansos na hora e registra o histórico de versões.',
  },
  {
    q: 'O Mogesca já está pronto para a transição da EC 141/2026 (44h → 42h → 40h)?',
    a: 'Sim. Em Regras você encontra modelos prontos para a CLT atual (44h), transição de dezembro de 2026 (42h), padrão de 40h, acordos coletivos e regras da Portaria MTE — tudo personalizável para a sua loja.',
  },
  {
    q: 'Preciso cadastrar cartão de crédito para testar?',
    a: 'Não. Ao criar sua conta, você ganha 14 dias de teste gratuito no plano Mogesca Pro sem precisar informar cartão.',
  },
];

const PLANS = Object.values(MOGESCA_PLANS).map((p) => ({
  code: p.code,
  name: p.name,
  subtitle: p.subtitle,
  price: p.monthlyPriceCents > 0 ? formatBRL(p.monthlyPriceCents) : 'Sob consulta',
  period: p.monthlyPriceCents > 0 ? '/mês' : '',
  yearlyHint:
    p.monthlyPriceCents > 0
      ? `ou ${formatBRL(p.yearlyMonthlyEquivalentCents)}/mês no plano anual`
      : 'Condições personalizadas para redes',
  desc: p.tagline,
  highlight: Boolean(p.popular),
  items: p.features,
  cta:
    p.code === 'PRO'
      ? 'Testar Pro 14 dias grátis'
      : p.code === 'ENTERPRISE'
      ? 'Falar com comercial'
      : 'Começar agora',
}));

export default async function HomePage() {
  const user = await getCurrentUser().catch(() => null);

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://mogesca.fly.dev';
  const structuredData = [
    {
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: 'Mogesca',
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Web',
      url: siteUrl,
      image: `${siteUrl}/images/hero-ops.jpg`,
      description:
        'Motor gerador de escalas de trabalho multi-unidade para varejo, sorveterias, restaurantes, clínicas e serviços com validação automática de regras 5×2 e 6×1.',
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'BRL',
        description: 'Teste grátis de 14 dias sem cartão de crédito',
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: FAQS.map((faq) => ({
        '@type': 'Question',
        name: faq.q,
        acceptedAnswer: {
          '@type': 'Answer',
          text: faq.a,
        },
      })),
    },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-hidden">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      {/* Navbar */}
      <header className="sticky top-0 z-40 border-b border-border/80 bg-surface/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4">
          <Link href="/" className="inline-flex items-center shrink-0">
            <MogescaLogo size="md" />
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-text-secondary">
            <a href="#preview-produto" className="hover:text-foreground transition-colors">
              Na prática
            </a>
            <a href="#recursos" className="hover:text-foreground transition-colors">
              Recursos
            </a>
            <a href="#legislacao" className="hover:text-foreground transition-colors">
              Regras 5×2
            </a>
            <a href="#planos" className="hover:text-foreground transition-colors">
              Planos
            </a>
            <a href="#duvidas" className="hover:text-foreground transition-colors">
              Dúvidas
            </a>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {user ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 h-8 sm:h-9 px-3 sm:px-4 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary-hover transition-colors shadow-soft whitespace-nowrap"
              >
                <span>Acessar painel</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="inline-flex items-center h-8 sm:h-9 px-2.5 sm:px-3.5 rounded-lg border border-border bg-surface text-xs font-semibold text-foreground hover:bg-surface-secondary transition-colors whitespace-nowrap"
                >
                  Entrar
                </Link>
                <Link
                  href="/cadastro"
                  className="inline-flex items-center gap-1.5 h-8 sm:h-9 px-3 sm:px-4 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary-hover transition-colors shadow-soft whitespace-nowrap"
                >
                  <span>Testar grátis</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-border bg-hero-mesh">
        <div className="absolute inset-0 bg-grid-subtle pointer-events-none" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 pt-12 pb-16 sm:pt-16 sm:pb-24 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-6 space-y-6 animate-fade-up">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-surface border border-border text-xs font-medium text-text-secondary shadow-soft">
              <span className="w-2 h-2 rounded-full bg-success" />
              <span>Feito para lojas e operações que não podem parar</span>
            </div>

            <h1 className="font-display text-[28px] sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-foreground leading-[1.08]">
              Chega de perder horas fechando escala na planilha.
            </h1>

            <p className="text-base sm:text-lg text-text-secondary leading-relaxed max-w-xl">
              O <strong>Mogesca</strong> organiza turnos de abertura e fechamento, distribui
              intervalos diferentes para cada colaborador e confere as regras trabalhistas antes de
              você publicar — para uma loja ou para toda a rede.
            </p>

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-1">
              <Link
                href={user ? '/dashboard' : '/cadastro'}
                className="inline-flex items-center justify-center gap-2 h-12 px-6 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary-hover transition-all shadow-md hover:shadow-lg active:scale-[0.98] w-full sm:w-auto"
              >
                <span>{user ? 'Abrir meu painel' : 'Começar teste grátis de 14 dias'}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <a
                href="#preview-produto"
                className="inline-flex items-center justify-center gap-2 h-12 px-5 rounded-xl border border-border bg-surface text-sm font-semibold text-foreground hover:bg-surface-secondary transition-colors w-full sm:w-auto"
              >
                <span>Ver como funciona</span>
              </a>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-text-muted pt-1">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-success" />
                Sem cartão para testar
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-success" />
                Pronto para 5×2, 6×1 e EC 141/2026
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-success" />
                Acesso pelo celular (PWA)
              </span>
            </div>
          </div>

          {/* Hero Visual Composition */}
          <div className="lg:col-span-6 relative animate-fade-up-delay-1 space-y-3">
            <div className="rounded-2xl overflow-hidden border border-border shadow-card bg-surface">
              <Image
                src="/images/hero-ops.jpg"
                alt="Gerente conferindo escala semanal da equipe no balcão da loja"
                width={960}
                height={640}
                priority
                className="w-full h-[260px] sm:h-[320px] object-cover"
              />
            </div>

            {/* Solid, high-contrast static schedule preview */}
            <div className="p-4 rounded-2xl bg-surface border border-border shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-border">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-success" />
                  <span className="text-xs font-semibold text-foreground">
                    Exemplo de Escala • Unidade Modelo
                  </span>
                </div>
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-md bg-success-bg text-success">
                  0 conflitos • Pronta para publicar
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs tabular-nums">
                <div className="p-2.5 rounded-xl bg-surface-secondary border border-border flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-foreground">Camila R. • Abertura</p>
                    <p className="text-[11px] text-text-secondary">10:00–19:24 • Int. 13:00–14:00</p>
                  </div>
                  <Clock className="w-4 h-4 text-warning shrink-0" />
                </div>
                <div className="p-2.5 rounded-xl bg-surface-secondary border border-border flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-foreground">Lucas M. • Fechamento</p>
                    <p className="text-[11px] text-text-secondary">12:36–22:00 • Int. 17:00–18:00</p>
                  </div>
                  <Clock className="w-4 h-4 text-primary shrink-0" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Real-World Operation & Custom Illustration */}
      <section id="preview-produto" className="max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-5">
            <div className="rounded-2xl overflow-hidden border border-border shadow-card bg-surface">
              <Image
                src="/images/retail-counter.jpg"
                alt="Equipe atendendo clientes no balcão durante horário de pico"
                width={960}
                height={640}
                className="w-full h-[260px] sm:h-[320px] object-cover"
              />
            </div>

            {/* Custom SVG Operational Timeline Illustration */}
            <div className="rounded-2xl border border-border bg-surface p-5 shadow-soft space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-foreground">
                  Cobertura contínua sem buracos no intervalo
                </span>
                <span className="text-text-muted tabular-nums">09:00 – 22:00</span>
              </div>
              <svg
                viewBox="0 0 520 112"
                className="w-full h-auto"
                role="img"
                aria-label="Linha do tempo de turnos e intervalos escalonados"
              >
                <rect x="0" y="6" width="520" height="26" rx="6" fill="#F1F5F9" />
                <rect x="10" y="10" width="270" height="18" rx="4" fill="#4F46E5" opacity="0.88" />
                <rect x="115" y="10" width="44" height="18" rx="3" fill="#F59E0B" />
                <text x="16" y="23" fill="#FFFFFF" fontSize="10" fontWeight="600">
                  Manhã 1 (10:00–19:24)
                </text>
                <text x="121" y="22" fill="#FFFFFF" fontSize="9" fontWeight="700">
                  13h
                </text>

                <rect x="0" y="42" width="520" height="26" rx="6" fill="#F1F5F9" />
                <rect x="10" y="46" width="270" height="18" rx="4" fill="#6366F1" opacity="0.82" />
                <rect x="165" y="46" width="44" height="18" rx="3" fill="#F59E0B" />
                <text x="16" y="59" fill="#FFFFFF" fontSize="10" fontWeight="600">
                  Manhã 2 (10:00–19:24)
                </text>
                <text x="171" y="58" fill="#FFFFFF" fontSize="9" fontWeight="700">
                  14h
                </text>

                <rect x="0" y="78" width="520" height="26" rx="6" fill="#F1F5F9" />
                <rect x="145" y="82" width="365" height="18" rx="4" fill="#0F172A" opacity="0.85" />
                <rect x="330" y="82" width="48" height="18" rx="3" fill="#10B981" />
                <text x="152" y="95" fill="#FFFFFF" fontSize="10" fontWeight="600">
                  Tarde / Fechamento (12:36–22:00)
                </text>
                <text x="339" y="94" fill="#FFFFFF" fontSize="9" fontWeight="700">
                  17h
                </text>
              </svg>
              <p className="text-[11px] text-text-secondary">
                Quando um colaborador sai para o intervalo, o sistema já escalona os horários para
                garantir gente no balcão e no caixa.
              </p>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-6">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                Pensado para a rotina real da loja
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-foreground mt-1">
                Cada regra da sua operação em um único lugar
              </h2>
              <p className="text-sm text-text-secondary mt-2 leading-relaxed">
                Em vez de regras engessadas, você configura exatamente como a sua loja trabalha:
                horários de dia útil e fim de semana, quem abre, quem fecha, quem opera caixa e como
                as folgas giram nos domingos.
              </p>
            </div>

            <div className="space-y-3">
              {[
                {
                  title: 'Semana que folga no domingo + 1 dia útil',
                  desc: 'Na semana em que o colaborador descansa no domingo, recebe mais 1 folga na semana. Na semana em que trabalha no domingo, recebe 2 folgas entre segunda e sábado.',
                },
                {
                  title: 'Revezamento dominical personalizável',
                  desc: 'Ative o "domingo sim, domingo não" para colaboradoras (CLT Art. 386 / ACT) ou ajuste conforme o acordo coletivo da sua categoria.',
                },
                {
                  title: 'Desconto real de intervalo na duração e cobertura',
                  desc: 'Turnos como 10:00 às 19:24 com 1h de almoço são contabilizados corretamente como 8h24 líquidas, sem falsos alertas.',
                },
                {
                  title: 'Cadastro guiado e edição simples',
                  desc: 'Formulários organizados em modais claros, orientações passo a passo em cada tela e avisos objetivos quando algo precisa de ajuste.',
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="p-4 rounded-xl border border-border bg-surface hover:border-primary/40 hover:shadow-soft transition-all"
                >
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-success shrink-0 mt-0.5" />
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">{item.title}</h3>
                      <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                        {item.desc}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section id="recursos" className="bg-surface border-y border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
          <div className="max-w-2xl mb-12">
            <span className="text-xs font-semibold uppercase tracking-wider text-primary">
              Funcionalidades integradas
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-foreground mt-1">
              Tudo conectado: equipe, horários, regras e escala
            </h2>
            <p className="text-sm text-text-secondary mt-2">
              Cadastrou uma ausência, mudou um horário de turno ou ajustou o mínimo de fechamento?
              Tudo reflete automaticamente na próxima escala.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map((f) => (
              <div
                key={f.title}
                className="group p-6 rounded-2xl border border-border bg-background hover:bg-surface hover:border-primary/40 hover:-translate-y-0.5 transition-all duration-200 shadow-soft"
              >
                <div className="w-10 h-10 rounded-xl bg-primary-light text-primary flex items-center justify-center mb-4 group-hover:scale-105 transition-transform">
                  {f.icon}
                </div>
                <h3 className="text-base font-semibold text-foreground mb-1.5">{f.title}</h3>
                <p className="text-sm text-text-secondary leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Comparison Table: Planilha vs Mogesca */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
        <div className="max-w-2xl mb-10">
          <span className="text-xs font-semibold uppercase tracking-wider text-primary">
            Por que sair da planilha
          </span>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-foreground mt-1">
            Planilha manual vs. Mogesca
          </h2>
        </div>

        <div className="sm:hidden space-y-3">
          {COMPARISON_ROWS.map((row) => (
            <div
              key={row.topic}
              className="rounded-2xl border border-border bg-surface p-4 shadow-soft space-y-2.5"
            >
              <div className="text-sm font-bold text-foreground">{row.topic}</div>
              <div className="flex items-start gap-2 text-xs text-text-secondary">
                <X className="w-4 h-4 text-danger shrink-0 mt-0.5" />
                <span>
                  <strong className="text-text-secondary">Planilha:</strong> {row.spreadsheet}
                </span>
              </div>
              <div className="flex items-start gap-2 text-xs text-foreground font-medium">
                <Check className="w-4 h-4 text-success shrink-0 mt-0.5" />
                <span>
                  <strong className="text-primary">Mogesca:</strong> {row.mogesca}
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="hidden sm:block overflow-x-auto rounded-2xl border border-border bg-surface shadow-soft">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-secondary text-xs uppercase text-text-secondary border-b border-border">
              <tr>
                <th className="px-5 py-3.5 font-semibold">Desafio do dia a dia</th>
                <th className="px-5 py-3.5 font-semibold">Planilha / Papel</th>
                <th className="px-5 py-3.5 font-semibold text-primary">Com o Mogesca</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {COMPARISON_ROWS.map((row) => (
                <tr key={row.topic} className="hover:bg-surface-secondary/40 transition-colors">
                  <td className="px-5 py-4 font-semibold text-foreground">{row.topic}</td>
                  <td className="px-5 py-4 text-text-secondary">
                    <span className="inline-flex items-center gap-1.5">
                      <X className="w-4 h-4 text-danger shrink-0" />
                      <span>{row.spreadsheet}</span>
                    </span>
                  </td>
                  <td className="px-5 py-4 text-foreground font-medium">
                    <span className="inline-flex items-center gap-1.5">
                      <Check className="w-4 h-4 text-success shrink-0" />
                      <span>{row.mogesca}</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Legislation & EC 141/2026 Section */}
      <section id="legislacao" className="bg-secondary text-secondary-foreground">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-20 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-xs font-medium">
              <Scale className="w-3.5 h-3.5 text-emerald-400" />
              <span>Atualizado com a CLT, EC 141/2026 e Portaria MTE</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Pronto para a transição da jornada 5×2 (44h → 42h → 40h)
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
              Aplique modelos legais com 1 clique ou personalize cada limite conforme a convenção
              coletiva da sua categoria: descanso interjornada de 11h, DSR de 24h ou 48h, intervalo
              intrajornada (60, 30 ou 15 min) e regras específicas de teleatendimento ou ciclos
              especiais.
            </p>
          </div>
          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-3">
            {[
              { phase: 'Vigente', label: 'CLT 5×2 ou 6×1 • 44h/sem', sub: 'Compensação diária e DSR 24h' },
              { phase: '16/12/2026', label: 'EC 141/2026 • 42h/sem', sub: 'Transição gradual com 2 folgas' },
              { phase: 'Dez/2027', label: 'EC 141/2026 • 40h/sem', sub: 'Padrão 8h/dia e DSR de 48h' },
            ].map((step) => (
              <div
                key={step.phase}
                className="p-3.5 rounded-xl bg-white/8 border border-white/15 flex items-center justify-between gap-3"
              >
                <div>
                  <p className="text-xs font-bold text-white">{step.label}</p>
                  <p className="text-[11px] text-slate-300">{step.sub}</p>
                </div>
                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-md bg-emerald-500/20 text-emerald-300 shrink-0">
                  {step.phase}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Segments */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-foreground">
            Feito para quem trabalha com atendimento ao público
          </h2>
          <p className="text-sm text-text-secondary mt-2">
            Adapte turnos, funções e regras de cobertura para o perfil da sua operação.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { icon: <Store className="w-5 h-5" />, title: 'Sorveterias e Cafeterias', desc: 'Reforço no calor, fins de semana e feriados.' },
            { icon: <UtensilsCrossed className="w-5 h-5" />, title: 'Restaurantes e Bares', desc: 'Escala de almoço, jantar e fechamento de caixa.' },
            { icon: <ShoppingBag className="w-5 h-5" />, title: 'Varejo e Shopping', desc: 'Revezamento em domingos e horários estendidos.' },
            { icon: <Stethoscope className="w-5 h-5" />, title: 'Clínicas e Farmácias', desc: 'Cobertura contínua sem descobrir recepção e atendimento.' },
          ].map((seg) => (
            <div
              key={seg.title}
              className="p-5 rounded-2xl border border-border bg-surface shadow-soft hover:border-primary/40 transition-colors"
            >
              <div className="w-9 h-9 rounded-lg bg-primary-light text-primary flex items-center justify-center mb-3">
                {seg.icon}
              </div>
              <h3 className="text-sm font-semibold text-foreground">{seg.title}</h3>
              <p className="text-xs text-text-secondary mt-1">{seg.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Pricing */}
      <section id="planos" className="bg-surface border-t border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="text-xs font-semibold uppercase tracking-wider text-primary">
              Planos e preços
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-foreground mt-1">
              Preço justo por tamanho da sua equipe
            </h2>
            <p className="text-sm text-text-secondary mt-2">
              Comece com 14 dias grátis no Mogesca Pro. Sem taxa por escala gerada ou limite de
              consultas.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {PLANS.map((plan) => (
              <div
                key={plan.code}
                className={`p-6 rounded-2xl border flex flex-col justify-between transition-all ${
                  plan.highlight
                    ? 'border-primary bg-primary-light/25 shadow-card ring-1 ring-primary/25'
                    : 'border-border bg-background shadow-soft hover:border-primary/30'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-lg font-bold text-foreground">{plan.name}</h3>
                      <p className="text-[11px] text-text-muted">{plan.subtitle}</p>
                    </div>
                    {plan.highlight && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-primary text-primary-foreground">
                        <Sparkles className="w-3 h-3" />
                        Recomendado
                      </span>
                    )}
                  </div>
                  <div className="mt-4 flex items-baseline gap-1">
                    <span className="text-3xl font-extrabold text-foreground tabular-nums">
                      {plan.price}
                    </span>
                    <span className="text-xs text-text-muted">{plan.period}</span>
                  </div>
                  <p className="text-[11px] text-primary font-medium mt-0.5">{plan.yearlyHint}</p>
                  <p className="text-xs text-text-secondary mt-2">{plan.desc}</p>

                  <ul className="mt-5 space-y-2.5 text-xs text-foreground">
                    {plan.items.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-success shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href={user ? '/assinatura' : '/cadastro'}
                  className={`mt-6 inline-flex items-center justify-center gap-1.5 h-10 rounded-xl text-xs font-semibold transition-colors ${
                    plan.highlight
                      ? 'bg-primary text-primary-foreground hover:bg-primary-hover'
                      : 'bg-surface border border-border text-foreground hover:bg-surface-secondary'
                  }`}
                >
                  <span>{plan.cta}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="duvidas" className="max-w-4xl mx-auto px-4 sm:px-6 py-16">
        <div className="text-center mb-10">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-foreground">
            Perguntas frequentes
          </h2>
          <p className="text-sm text-text-secondary mt-2">
            Respostas rápidas sobre regras, implantação e planos.
          </p>
        </div>

        <div className="space-y-3">
          {FAQS.map((faq) => (
            <details
              key={faq.q}
              className="group rounded-2xl border border-border bg-surface p-5 shadow-soft"
            >
              <summary className="cursor-pointer list-none flex items-center justify-between gap-4 text-sm font-semibold text-foreground">
                <span>{faq.q}</span>
                <span className="text-primary text-lg leading-none group-open:rotate-45 transition-transform">
                  +
                </span>
              </summary>
              <p className="mt-3 text-xs sm:text-sm text-text-secondary leading-relaxed">
                {faq.a}
              </p>
            </details>
          ))}
        </div>
      </section>

      {/* Final Conversion CTA */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-16">
        <div className="rounded-3xl bg-primary text-primary-foreground p-8 sm:p-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 shadow-card">
          <div className="max-w-2xl space-y-2">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Pronto para montar sua próxima escala em minutos?
            </h2>
            <p className="text-sm text-indigo-100 leading-relaxed">
              Crie sua conta gratuita, cadastre sua loja e teste o gerador automático por 14 dias
              sem compromisso.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 w-full lg:w-auto shrink-0">
            <Link
              href={user ? '/dashboard' : '/cadastro'}
              className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-xl bg-white text-slate-900 text-sm font-bold hover:bg-slate-100 transition-colors w-full sm:w-auto"
            >
              <span>{user ? 'Ir para o painel' : 'Criar conta grátis'}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center justify-center h-11 px-5 rounded-xl border border-white/30 text-white text-sm font-semibold hover:bg-white/10 transition-colors w-full sm:w-auto"
            >
              Já tenho conta
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border bg-surface py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-text-muted">
          <div className="flex items-center gap-3">
            <MogescaLogo size="sm" />
            <span>• Escalas inteligentes para equipes que não podem parar.</span>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/login" className="hover:text-foreground">
              Entrar
            </Link>
            <Link href="/cadastro" className="hover:text-foreground">
              Criar conta
            </Link>
            <a href="#planos" className="hover:text-foreground">
              Planos
            </a>
            <a href="#duvidas" className="hover:text-foreground">
              Dúvidas
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
