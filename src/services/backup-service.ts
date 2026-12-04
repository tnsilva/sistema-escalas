import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';

const BACKUP_DIR = path.join(process.cwd(), 'data', 'backups');

function resolveDatabasePath(): string {
  const url = process.env.DATABASE_URL || 'file:../data/sorveteria.db';
  if (!url.startsWith('file:')) {
    throw new Error('Backup suportado apenas para SQLite local (file:).');
  }

  const relativePath = url.replace('file:', '');
  const schemaDir = path.join(process.cwd(), 'prisma');
  return path.resolve(schemaDir, relativePath);
}

async function sha256(filePath: string): Promise<string> {
  const content = await fs.readFile(filePath);
  return crypto.createHash('sha256').update(content).digest('hex');
}

export async function checksumForFile(filePath: string): Promise<string> {
  return sha256(filePath);
}

export async function createSqliteBackup(): Promise<{
  fileName: string;
  filePath: string;
  sizeBytes: number;
  checksum: string;
}> {
  const dbPath = resolveDatabasePath();
  await fs.mkdir(BACKUP_DIR, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const fileName = `sorveteria-backup-${stamp}.db`;
  const backupPath = path.join(BACKUP_DIR, fileName);

  await fs.copyFile(dbPath, backupPath);

  const stat = await fs.stat(backupPath);
  const checksum = await sha256(backupPath);

  return {
    fileName,
    filePath: backupPath,
    sizeBytes: stat.size,
    checksum,
  };
}

export async function restoreSqliteBackupFromFileContent(
  fileName: string,
  fileContent: Buffer
): Promise<void> {
  if (!fileName.endsWith('.db')) {
    throw new Error('Arquivo invalido: envie um arquivo .db');
  }

  const dbPath = resolveDatabasePath();
  const dataDir = path.dirname(dbPath);
  await fs.mkdir(dataDir, { recursive: true });

  const recoveryDir = path.join(dataDir, 'recovery');
  await fs.mkdir(recoveryDir, { recursive: true });

  const safetyCopyName = `pre-restore-${new Date().toISOString().replace(/[:.]/g, '-')}.db`;
  const safetyCopyPath = path.join(recoveryDir, safetyCopyName);

  try {
    await fs.copyFile(dbPath, safetyCopyPath);
  } catch {
    // Banco pode nao existir na primeira restauracao.
  }

  const tempPath = path.join(recoveryDir, `incoming-${Date.now()}.db`);
  await fs.writeFile(tempPath, fileContent);
  await fs.copyFile(tempPath, dbPath);
  await fs.unlink(tempPath);
}

export async function readBackupFile(filePath: string): Promise<Buffer> {
  return fs.readFile(filePath);
}

export async function verifyBackupIntegrity(filePath: string, expectedChecksum?: string | null) {
  const stat = await fs.stat(filePath);
  const checksum = await sha256(filePath);

  return {
    checksum,
    sizeBytes: stat.size,
    ok: expectedChecksum ? expectedChecksum === checksum : true,
  };
}
