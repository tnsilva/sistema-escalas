import assert from 'node:assert/strict';
import test from 'node:test';
import {
  checkRateLimit,
  isBlockedScannerPath,
  resetRateLimit,
  sanitizeCsvCell,
  sanitizeRedirectPath,
} from './security';

test('checkRateLimit bloqueia apos limite e resetRateLimit libera novamente', () => {
  const key = `test-rl-${Date.now()}`;
  assert.equal(checkRateLimit(key, 2, 60_000).allowed, true);
  assert.equal(checkRateLimit(key, 2, 60_000).allowed, true);
  const blocked = checkRateLimit(key, 2, 60_000);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);

  resetRateLimit(key);
  assert.equal(checkRateLimit(key, 2, 60_000).allowed, true);
});

test('sanitizeRedirectPath bloqueia open redirect e preserva rotas internas', () => {
  assert.equal(sanitizeRedirectPath('/escalas?week=1'), '/escalas?week=1');
  assert.equal(sanitizeRedirectPath('//evil.com'), '/dashboard');
  assert.equal(sanitizeRedirectPath('/\\evil.com'), '/dashboard');
  assert.equal(sanitizeRedirectPath('https://evil.com'), '/dashboard');
  assert.equal(sanitizeRedirectPath('javascript:alert(1)'), '/dashboard');
  assert.equal(sanitizeRedirectPath('/http://evil.com'), '/dashboard');
});

test('sanitizeCsvCell neutraliza formulas maliciosas', () => {
  assert.equal(sanitizeCsvCell('=CMD("calc")'), '\'=CMD("calc")');
  assert.equal(sanitizeCsvCell('+1+1'), '\'+1+1');
  assert.equal(sanitizeCsvCell('-2+3'), '\'-2+3');
  assert.equal(sanitizeCsvCell('@SUM(A1:A2)'), '\'@SUM(A1:A2)');
  assert.equal(sanitizeCsvCell('Maria Silva'), 'Maria Silva');
});

test('isBlockedScannerPath bloqueia sondas e libera rotas legitimas', () => {
  assert.equal(isBlockedScannerPath('/.env'), true);
  assert.equal(isBlockedScannerPath('/.git/config'), true);
  assert.equal(isBlockedScannerPath('/wp-login.php'), true);
  assert.equal(isBlockedScannerPath('/phpmyadmin/index.php'), true);
  assert.equal(isBlockedScannerPath('/../../etc/passwd'), true);

  assert.equal(isBlockedScannerPath('/dashboard'), false);
  assert.equal(isBlockedScannerPath('/login'), false);
  assert.equal(isBlockedScannerPath('/api/reports/monthly.pdf'), false);
});
