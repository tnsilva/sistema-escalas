import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { getActiveStoreId } from '@/lib/store-context';
import { sanitizeCsvCell } from '@/lib/security';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Nao autenticado.' }, { status: 401 });
  }

  const storeId = await getActiveStoreId();
  const schedule = await prisma.schedule.findFirst({
    where: { storeId },
    orderBy: { createdAt: 'desc' },
  });
  if (!schedule) {
    return NextResponse.json({ error: 'Nenhuma escala encontrada.' }, { status: 404 });
  }

  const shifts = await prisma.scheduleShift.findMany({
    where: { scheduleId: schedule.id },
    include: { employee: true },
    orderBy: [{ date: 'asc' }],
  });

  const header = ['Data', 'Colaborador', 'Cargo', 'Turno', 'Inicio', 'Fim', 'Intervalo'];
  const rows = shifts.map((s) => [
    s.date,
    s.employee.name,
    s.employee.role,
    s.shiftType,
    s.startTime || '-',
    s.endTime || '-',
    s.breakStart && s.breakEnd ? `${s.breakStart}-${s.breakEnd}` : '-',
  ]);

  const csv = [header, ...rows]
    .map((r) => r.map((v) => `"${sanitizeCsvCell(v).replaceAll('"', '""')}"`).join(';'))
    .join('\n');

  return new NextResponse(`\uFEFF${csv}`, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="relatorio-${schedule.startDate}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}
