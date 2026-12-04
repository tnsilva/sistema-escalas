import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword } from './auth';
import { readBackupFile, restoreSqliteBackupFromFileContent } from '../services/backup-service';

test('hashPassword e verifyPassword validam senha correta e rejeitam incorreta', () => {
  const hash = hashPassword('SenhaForte123!');
  assert.equal(verifyPassword('SenhaForte123!', hash), true);
  assert.equal(verifyPassword('SenhaErrada', hash), false);
  assert.equal(verifyPassword('qualquer', null), false);
});

test('restoreSqliteBackupFromFileContent rejeita extensao invalida ou cabecalho nao-SQLite', async () => {
  await assert.rejects(
    () => restoreSqliteBackupFromFileContent('malicioso.txt', Buffer.from('SQLite format 3\0')),
    /Arquivo invalido/
  );

  await assert.rejects(
    () => restoreSqliteBackupFromFileContent('fake.db', Buffer.from('NOT_A_SQLITE_FILE')),
    /formato SQLite nao reconhecido/
  );
});

test('readBackupFile bloqueia path traversal fora de data/backups', async () => {
  await assert.rejects(
    () => readBackupFile('/etc/passwd'),
    /Caminho de backup invalido/
  );
});
