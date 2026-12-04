import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { createSqliteBackup } from '@/services/backup-service';

const DEFAULT_STORE_ID = 'default-store';

export async function POST(request: Request) {
  const token = request.headers.get('x-backup-token') || '';
  const expected = process.env.BACKUP_CRON_TOKEN || '';
  const tokenBuf = Buffer.from(token, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (!expected || tokenBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(tokenBuf, expectedBuf)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const settings = await prisma.storeSetting.findUnique({ where: { storeId: DEFAULT_STORE_ID } });
  if (!settings?.backupAutoEnabled) {
    await prisma.backupJobRun.create({
      data: {
        storeId: DEFAULT_STORE_ID,
        trigger: 'API',
        status: 'SKIPPED',
        details: 'Backup automatico desabilitado.',
      },
    });

    return NextResponse.json({ status: 'skipped', reason: 'disabled' });
  }

  const now = new Date();
  const last = settings.lastAutoBackupAt;
  const minIntervalMs = settings.backupIntervalHours * 60 * 60 * 1000;
  if (last && now.getTime() - last.getTime() < minIntervalMs) {
    await prisma.backupJobRun.create({
      data: {
        storeId: DEFAULT_STORE_ID,
        trigger: 'API',
        status: 'SKIPPED',
        details: 'Janela minima ainda nao atingida.',
      },
    });

    return NextResponse.json({ status: 'skipped', reason: 'interval' });
  }

  const backup = await createSqliteBackup();
  await prisma.backupRecord.create({
    data: {
      storeId: DEFAULT_STORE_ID,
      fileName: backup.fileName,
      filePath: backup.filePath,
      sizeBytes: backup.sizeBytes,
      checksum: backup.checksum,
      status: 'READY',
      trigger: 'AUTO',
    },
  });

  await prisma.storeSetting.update({
    where: { storeId: DEFAULT_STORE_ID },
    data: { lastAutoBackupAt: now },
  });

  const cutoff = new Date(Date.now() - settings.backupRetentionDays * 24 * 60 * 60 * 1000);
  await prisma.backupRecord.deleteMany({
    where: { storeId: DEFAULT_STORE_ID, createdAt: { lt: cutoff } },
  });

  await prisma.backupJobRun.create({
    data: {
      storeId: DEFAULT_STORE_ID,
      trigger: 'API',
      status: 'SUCCESS',
      details: `Backup ${backup.fileName} executado por endpoint agendado.`,
    },
  });

  return NextResponse.json({ status: 'ok', fileName: backup.fileName });
}
