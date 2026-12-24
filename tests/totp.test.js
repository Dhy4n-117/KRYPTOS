// ===== KRYPTOS — RFC 6238 TOTP, Password Generator & Encrypted Vault Test Suite =====
// Run with: node tests/totp.test.js
'use strict';

const assert = require('assert');
const AuthVaultLab = require('../totp-vault.js');

let passed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  PASS: ${name}`);
  } catch (err) {
    console.error(`  FAIL: ${name}\n     ${err.stack || err.message}`);
    process.exitCode = 1;
  }
}

(async () => {
  console.log('\nKRYPTOS — TOTP (RFC 6238), Password Lab & Encrypted Vault Test Suite\n');

  // 1. Official RFC 6238 Appendix B TOTP Test Vectors (SHA-1, SHA-256, SHA-512)
  await test('RFC 6238 Appendix B TOTP vectors match for SHA-1, SHA-256, and SHA-512', async () => {
    const secretSha1 = new TextEncoder().encode('12345678901234567890');
    const secretSha256 = new TextEncoder().encode('12345678901234567890123456789012');
    const secretSha512 = new TextEncoder().encode('1234567890123456789012345678901234567890123456789012345678901234');

    const v1 = await AuthVaultLab.generateTOTP(secretSha1, { timestampSec: 59, digits: 8, period: 30, algorithm: 'SHA-1' });
    assert.strictEqual(v1.code, '94287082');

    const v2 = await AuthVaultLab.generateTOTP(secretSha256, { timestampSec: 59, digits: 8, period: 30, algorithm: 'SHA-256' });
    assert.strictEqual(v2.code, '46119246');

    const v3 = await AuthVaultLab.generateTOTP(secretSha512, { timestampSec: 59, digits: 8, period: 30, algorithm: 'SHA-512' });
    assert.strictEqual(v3.code, '90693936');

    // Base32 secret ("12345678901234567890" in Base32) at t=1111111109
    const b32 = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
    const v4 = await AuthVaultLab.generateTOTP(b32, { timestampSec: 1111111109, digits: 8, period: 30, algorithm: 'SHA-1' });
    assert.strictEqual(v4.code, '07081804');
  });

  // 2. otpauth:// URI build & parse round-trip
  await test('otpauth://totp URI builder and parser round-trip cleanly', () => {
    const uri = AuthVaultLab.buildOtpAuthUri({
      label: 'KRYPTOS:alice@example.com',
      issuer: 'KRYPTOS',
      secret: 'JBSWY3DPEHPK3PXP',
      algorithm: 'SHA-256',
      digits: 6,
      period: 30
    });
    const parsed = AuthVaultLab.parseOtpAuthUri(uri);
    assert.strictEqual(parsed.secret, 'JBSWY3DPEHPK3PXP');
    assert.strictEqual(parsed.issuer, 'KRYPTOS');
    assert.strictEqual(parsed.algorithm, 'SHA-256');
    assert.strictEqual(parsed.digits, 6);
  });

  // 3. Unbiased CSPRNG Password & Diceware Passphrase Generators
  await test('Password and Diceware generators honor length, charset, and ambiguity rules', () => {
    const p = AuthVaultLab.generatePassword({ length: 24, excludeAmbiguous: true });
    assert.strictEqual(p.password.length, 24);
    assert.ok(!/[0O1lI]/.test(p.password));
    assert.ok(p.entropyBits >= 130);

    const d = AuthVaultLab.generateDicewarePassphrase({ words: 6, separator: '-', includeNumber: true });
    assert.strictEqual(d.passphrase.split('-').length, 7);
    assert.ok(d.entropyBits >= 50);
  });

  // 4. Local AES-256-GCM Encrypted Vault round-trip & wrong master passphrase rejection
  await test('Encrypted credential vault seals with AES-256-GCM and rejects wrong master passphrase', async () => {
    const entries = [
      { id: '1', title: 'GitHub', username: 'dhy4n', password: 'super-strong-password', totpSecret: 'JBSWY3DPEHPK3PXP' }
    ];
    const sealed = await AuthVaultLab.sealVault(entries, 'master-vault-pass');
    assert.ok(sealed.startsWith('KRYPTOS1:'));
    const opened = await AuthVaultLab.openVault(sealed, 'master-vault-pass');
    assert.deepStrictEqual(opened, entries);
    await assert.rejects(() => AuthVaultLab.openVault(sealed, 'wrong-master-pass'));
  });

  console.log(`\nAll ${passed} TOTP, Password Lab & Vault tests passed!\n`);
})();
