import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { readBackupFile } from '@/services/backup-service';
import { getCurrentUser, isAuthorizedRole } from '@/lib/auth';

export async function GET(_: Request, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Nao autenticado.' }, { status: 401 });
  }
  if (!isAuthorizedRole(user.role, 'GERENTE')) {
    return NextResponse.json({ error: 'Sem permissao.' }, { status: 403 });
  }

  const backup = await prisma.backupRecord.findUnique({ where: { id: params.id } });
  if (!backup) {
    return NextResponse.json({ error: 'Backup nao encontrado.' }, { status: 404 });
  }

  const file = await readBackupFile(backup.filePath);
  const body = new Uint8Array(file);

  return new NextResponse(body, {
    status: 200,
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${backup.fileName}"`,
      'Cache-Control': 'no-store',
    },
  });
}
