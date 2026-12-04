import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const STORE_ID = 'default-store';

const SHIFT_TIMES: Record<string, [string, string, string, string] | null> = {
  FOLGA: null,
  ABERTURA: ['10:30', '19:18', '14:00', '15:00'],
  INTERMEDIARIO: ['13:40', '22:28', '17:30', '18:30'],
  FECHAMENTO: ['14:30', '23:18', '18:30', '19:30'],
};

function nextMondayDate() {
  const now = new Date();
  now.setHours(12, 0, 0, 0);
  now.setDate(now.getDate() + ((1 + 7 - now.getDay()) % 7 || 7));
  return now;
}

async function main() {
  await prisma.schedule.deleteMany({ where: { title: { startsWith: 'E2E Fixture' } } });

  const employees = await prisma.employee.findMany({
    where: { storeId: STORE_ID, active: true },
    orderBy: { createdAt: 'asc' },
  });

  const sup = employees.find((e) => e.role === 'SUPERVISORA');
  const sub = employees.find((e) => e.role === 'SUBSTITUTA');
  if (!sup || !sub || employees.length < 6) {
    throw new Error('Equipe insuficiente para fixture E2E.');
  }

  const base = nextMondayDate();
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    return {
      date: d.toISOString().split('T')[0],
      dayOfWeek: d.getDay(),
    };
  });

  const others = employees.filter((e) => e.id !== sup.id && e.id !== sub.id);
  const openCapable = others.filter((e) => e.canOpenStore);
  const closeCapable = others.filter((e) => e.canCloseStore);
  const cashierCapable = others.filter((e) => e.canOperateCashier);

  const schedule = await prisma.schedule.create({
    data: {
      storeId: STORE_ID,
      title: `E2E Fixture ${days[0].date}`,
      startDate: days[0].date,
      endDate: days[6].date,
      month: Number(days[0].date.slice(5, 7)),
      year: Number(days[0].date.slice(0, 4)),
      status: 'RASCUNHO',
      seasonMode: 'NORMAL',
      version: 1,
      notes: 'Fixture automatica para testes E2E',
    },
  });

  const shifts = [] as Array<{
    scheduleId: string;
    employeeId: string;
    date: string;
    dayOfWeek: number;
    shiftType: string;
    startTime: string | null;
    endTime: string | null;
    breakStart: string | null;
    breakEnd: string | null;
    isManual: boolean;
  }>;

  for (let dayIdx = 0; dayIdx < days.length; dayIdx++) {
    const day = days[dayIdx];
    const dayMap = new Map<string, string>();

    dayMap.set(sup.id, dayIdx === 6 ? 'FOLGA' : 'ABERTURA');
    dayMap.set(sub.id, dayIdx === 5 ? 'FOLGA' : 'INTERMEDIARIO');

    const openingPool = [
      ...openCapable.map((e) => e.id),
      ...others.map((e) => e.id),
    ].filter((id, idx, arr) => arr.indexOf(id) === idx);

    let openingCount = Array.from(dayMap.values()).filter((v) => v === 'ABERTURA').length;
    for (const empId of openingPool) {
      if (openingCount >= 2) break;
      if (!dayMap.has(empId)) {
        dayMap.set(empId, 'ABERTURA');
        openingCount += 1;
      }
    }

    const closingPool = [
      ...cashierCapable.map((e) => e.id),
      ...closeCapable.map((e) => e.id),
      ...others.map((e) => e.id),
    ].filter((id, idx, arr) => arr.indexOf(id) === idx);

    let closingCount = 0;
    for (const empId of closingPool) {
      if (closingCount >= 3) break;
      if (!dayMap.has(empId)) {
        dayMap.set(empId, 'FECHAMENTO');
        closingCount += 1;
      }
    }

    for (const emp of employees) {
      if (!dayMap.has(emp.id)) {
        dayMap.set(emp.id, 'INTERMEDIARIO');
      }
    }

    for (const emp of employees) {
      const shiftType = dayMap.get(emp.id) || 'FOLGA';
      const times = SHIFT_TIMES[shiftType] || null;
      shifts.push({
        scheduleId: schedule.id,
        employeeId: emp.id,
        date: day.date,
        dayOfWeek: day.dayOfWeek,
        shiftType,
        startTime: times ? times[0] : null,
        endTime: times ? times[1] : null,
        breakStart: times ? times[2] : null,
        breakEnd: times ? times[3] : null,
        isManual: false,
      });
    }
  }

  await prisma.scheduleShift.createMany({ data: shifts });

  await prisma.scheduleVersion.create({
    data: {
      scheduleId: schedule.id,
      versionNumber: 1,
      status: 'RASCUNHO',
      summary: 'Fixture base para E2E.',
      snapshotJson: JSON.stringify(
        shifts.map((s) => ({
          employeeId: s.employeeId,
          date: s.date,
          shiftType: s.shiftType,
          startTime: s.startTime,
          endTime: s.endTime,
          breakStart: s.breakStart,
          breakEnd: s.breakEnd,
        }))
      ),
    },
  });

  const secondSnapshot = shifts.map((s, idx) => {
    if (idx === 0) {
      const t = SHIFT_TIMES['FECHAMENTO'];
      return {
        employeeId: s.employeeId,
        date: s.date,
        shiftType: 'FECHAMENTO',
        startTime: t ? t[0] : null,
        endTime: t ? t[1] : null,
        breakStart: t ? t[2] : null,
        breakEnd: t ? t[3] : null,
      };
    }
    return {
      employeeId: s.employeeId,
      date: s.date,
      shiftType: s.shiftType,
      startTime: s.startTime,
      endTime: s.endTime,
      breakStart: s.breakStart,
      breakEnd: s.breakEnd,
    };
  });

  await prisma.scheduleVersion.create({
    data: {
      scheduleId: schedule.id,
      versionNumber: 2,
      status: 'RASCUNHO',
      summary: 'Fixture de comparacao para E2E.',
      snapshotJson: JSON.stringify(secondSnapshot),
    },
  });

  await prisma.auditLog.create({
    data: {
      storeId: STORE_ID,
      scheduleId: schedule.id,
      action: 'E2E_FIXTURE_CREATED',
      details: `Fixture ${schedule.title} criada para testes E2E.`,
    },
  });

  console.log(`Fixture E2E pronta: ${schedule.title}`);
}

main()
  .finally(async () => {
    await prisma.$disconnect();
  })
  .catch(async (err) => {
    console.error(err);
    process.exit(1);
  });
