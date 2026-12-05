import { NextResponse } from 'next/server';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { getActiveStoreId } from '@/lib/store-context';
import { formatDateBR, formatDateRangeBR } from '@/lib/date-br';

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

  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);

  let y = 800;
  page.drawText('Relatorio de Escala', {
    x: 40,
    y,
    size: 16,
    font,
    color: rgb(0.1, 0.1, 0.1),
  });

  y -= 24;
  page.drawText(`Periodo: ${formatDateRangeBR(schedule.startDate, schedule.endDate, 'ate')}`, {
    x: 40,
    y,
    size: 10,
    font,
    color: rgb(0.2, 0.2, 0.2),
  });

  y -= 20;
  for (const s of shifts) {
    if (y < 40) {
      y = 800;
      const p = pdf.addPage([595, 842]);
      p.drawText('Relatorio de Escala (continua)', {
        x: 40,
        y,
        size: 12,
        font,
      });
      y -= 20;
      p.drawText(
        `${formatDateBR(s.date)} | ${s.employee.name} | ${s.employee.role} | ${s.shiftType} | ${s.startTime || '-'}-${s.endTime || '-'}`,
        {
          x: 40,
          y,
          size: 8.5,
          font,
        }
      );
      y -= 12;
      continue;
    }

    page.drawText(
      `${formatDateBR(s.date)} | ${s.employee.name} | ${s.employee.role} | ${s.shiftType} | ${s.startTime || '-'}-${s.endTime || '-'}`,
      {
        x: 40,
        y,
        size: 8.5,
        font,
      }
    );
    y -= 12;
  }

  const bytes = await pdf.save();

  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="relatorio-${schedule.startDate}.pdf"`,
      'Cache-Control': 'no-store',
    },
  });
}
