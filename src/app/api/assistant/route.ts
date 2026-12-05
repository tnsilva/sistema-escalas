import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { getActiveStoreId } from '@/lib/store-context';
import { getStoreEntitlements } from '@/lib/plan-guard';
import { formatDateRangeBR } from '@/lib/date-br';

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Nao autenticado.' }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const question = String(body?.question || '').trim().slice(0, 1000);
  if (!question) {
    return NextResponse.json({ error: 'Pergunta vazia.' }, { status: 400 });
  }

  const storeId = await getActiveStoreId();
  const entitlements = await getStoreEntitlements(storeId);

  if (!entitlements.hasFeature('AI_ASSISTANT')) {
    return NextResponse.json(
      {
        error: entitlements.isTrialExpired
          ? 'Seu período de avaliação expirou. Ative um plano em Assinatura para continuar.'
          : 'O Assistente de IA está disponível a partir do plano Mogesca Business.',
      },
      { status: 403 }
    );
  }

  if (
    entitlements.aiQuotaMonthly > 0 &&
    entitlements.aiUsedThisMonth >= entitlements.aiQuotaMonthly
  ) {
    return NextResponse.json(
      {
        error: `Franquia mensal de ${entitlements.aiQuotaMonthly} consultas do Assistente de IA atingida.`,
      },
      { status: 429 }
    );
  }

  const currentMonth = new Date().toISOString().slice(0, 7);
  await prisma.subscription
    .updateMany({
      where: { storeId },
      data: {
        aiUsedThisMonth: entitlements.aiUsedThisMonth + 1,
        aiUsageMonth: currentMonth,
      },
    })
    .catch(() => null);

  const q = question.toLowerCase();

  const [store, storesCount, employees, latestSchedule, violations, rules] = await Promise.all([
    prisma.store.findUnique({ where: { id: storeId } }),
    prisma.store.count({ where: { active: true } }),
    prisma.employee.findMany({ where: { storeId, active: true } }),
    prisma.schedule.findFirst({
      where: { storeId },
      orderBy: { createdAt: 'desc' },
      include: { shifts: true },
    }),
    prisma.scheduleViolation.findMany({
      where: { resolved: false, schedule: { storeId } },
      take: 10,
    }),
    prisma.scheduleRule.findMany({ where: { storeId, active: true } }),
  ]);

  let answer = '';

  if (q.includes('fechamento') || q.includes('quem') || q.includes('mais')) {
    const counts = employees.map((e) => ({
      name: e.name,
      closings: (latestSchedule?.shifts || []).filter(
        (s) => s.employeeId === e.id && s.shiftType === 'FECHAMENTO'
      ).length,
      openings: (latestSchedule?.shifts || []).filter(
        (s) => s.employeeId === e.id && s.shiftType === 'ABERTURA'
      ).length,
    }));
    counts.sort((a, b) => b.closings - a.closings);

    if (!latestSchedule) {
      answer = `Ainda não há nenhuma escala salva na unidade "${store?.name || 'atual'}". Gere uma escala em Escalas para analisar a distribuição de fechamentos.`;
    } else {
      const top = counts.slice(0, 4).map((c) => `${c.name}: ${c.closings} fechamento(s) e ${c.openings} abertura(s)`);
      answer = `Na escala "${latestSchedule.title}" (${formatDateRangeBR(latestSchedule.startDate, latestSchedule.endDate)}), a distribuição é:\n• ${top.join('\n• ')}`;
    }
  } else if (q.includes('conflito') || q.includes('erro') || q.includes('problema') || q.includes('por que')) {
    if (violations.length === 0) {
      answer = `Não há conflitos ativos registrados na unidade "${store?.name || 'atual'}". Todas as regras obrigatórias estão atendidas.`;
    } else {
      answer = `Foram encontrados ${violations.length} conflito(s)/alerta(s) ativos:\n• ${violations
        .map((v) => `[${v.date || 'Semana'}] ${v.message}`)
        .join('\n• ')}`;
    }
  } else if (q.includes('regra')) {
    const hard = rules.filter((r) => r.isHardRule);
    const pref = rules.filter((r) => !r.isHardRule);
    answer = `Existem ${rules.length} regra(s) ativa(s) na unidade (${hard.length} obrigatória(s) e ${pref.length} preferencial(is)):\n• ${rules
      .slice(0, 6)
      .map((r) => `${r.title} (${r.isHardRule ? 'Obrigatória' : 'Preferência'})`)
      .join('\n• ')}`;
  } else {
    answer = `Resumo real da unidade "${store?.name || 'atual'}" (${storesCount} unidade(s) na rede):\n• Colaboradores ativos: ${employees.length}\n• Regras ativas: ${rules.length}\n• Última escala: ${
      latestSchedule ? `${latestSchedule.title} (${latestSchedule.status})` : 'Nenhuma'
    }\n• Conflitos pendentes: ${violations.length}\n\nVocê pode perguntar sobre: fechamentos, conflitos, regras ou distribuição da equipe.`;
  }

  return NextResponse.json({
    answer,
    metadata: {
      storeName: store?.name || 'Unidade',
      source: 'Dados reais do banco (Mogesca Intelligence)',
    },
  });
}
