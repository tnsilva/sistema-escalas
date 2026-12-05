import { NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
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
    orderBy: [{ date: 'asc' }, { employee: { name: 'asc' } }],
  });

  const rows = shifts.map((s) => ({
    Data: sanitizeCsvCell(s.date),
    Colaborador: sanitizeCsvCell(s.employee.name),
    Cargo: sanitizeCsvCell(s.employee.role),
    Turno: sanitizeCsvCell(s.shiftType),
    Inicio: sanitizeCsvCell(s.startTime || '-'),
    Fim: sanitizeCsvCell(s.endTime || '-'),
    Intervalo: sanitizeCsvCell(s.breakStart && s.breakEnd ? `${s.breakStart}-${s.breakEnd}` : '-'),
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
