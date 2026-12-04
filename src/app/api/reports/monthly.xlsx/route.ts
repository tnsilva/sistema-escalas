import { NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Nao autenticado.' }, { status: 401 });
  }

  const schedule = await prisma.schedule.findFirst({ orderBy: { createdAt: 'desc' } });
  if (!schedule) {
    return NextResponse.json({ error: 'Nenhuma escala encontrada.' }, { status: 404 });
  }

  const shifts = await prisma.scheduleShift.findMany({
    where: { scheduleId: schedule.id },
    include: { employee: true },
    orderBy: [{ date: 'asc' }, { employee: { name: 'asc' } }],
  });

  const rows = shifts.map((s) => ({
    Data: s.date,
    Funcionaria: s.employee.name,
    Cargo: s.employee.role,
    Turno: s.shiftType,
    Inicio: s.startTime || '-',
    Fim: s.endTime || '-',
    Intervalo: s.breakStart && s.breakEnd ? `${s.breakStart}-${s.breakEnd}` : '-',
  }));

  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(workbook, sheet, 'Escala');
  const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  const body = new Uint8Array(buffer);

  return new NextResponse(body, {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="relatorio-${schedule.startDate}.xlsx"`,
      'Cache-Control': 'no-store',
    },
  });
}
