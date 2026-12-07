// ===== KRYPTOS Phase 1 — Cryptographic Verification Suite =====
// Run with: node tests/crypto.test.js
'use strict';

const assert = require('assert');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const ChaCha20Poly1305 = require('../chacha20.js');
const ModernCrypto = require('../modern-crypto.js');

const hex = s => ModernCrypto.hexToBytes(s);
const toHex = b => ModernCrypto.bytesToHex(b);

let passed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✅ ${name}`);
  } catch (err) {
    console.error(`  ❌ ${name}\n     ${err.stack || err.message}`);
    process.exitCode = 1;
  }
}

(async () => {
  console.log('\n🛡️  KRYPTOS Phase 1 — Reference Vector & Interop Test Suite\n');

  // 1. RFC 8439 §2.4.2 — ChaCha20 Encryption Test Vector
  await test('RFC 8439 §2.4.2 ChaCha20 keystream & encryption vector', () => {
    const key = hex('000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f');
    const nonce = hex('000000000000004a00000000');
    const pt = new TextEncoder().encode("Ladies and Gentlemen of the class of '99: If I could offer you only one tip for the future, sunscreen would be it.");
    const expected = '6e2e359a2568f98041ba0728dd0d6981e97e7aec1d4360c20a27afccfd9fae0bf91b65c5524733ab8f593dabcd62b3571639d624e65152ab8f530c359f0861d807ca0dbf500d6a6156a38e088a22b65e52bc514d16ccf806818ce91ab77937365af90bbf74a35be6b40b8eedf2785e42874d';
    const ct = ChaCha20Poly1305.chacha20(key, nonce, 1, pt);
    assert.strictEqual(toHex(ct), expected);
    assert.deepStrictEqual(ChaCha20Poly1305.chacha20(key, nonce, 1, ct), pt);
  });

  // 2. RFC 8439 §2.5.2 — Poly1305 Test Vector
  await test('RFC 8439 §2.5.2 Poly1305 MAC vector', () => {
    const key = hex('85d6be7857556d337f4452fe42d506a80103808afb0db2fd4abff6af4149f51b');
    const msg = new TextEncoder().encode('Cryptographic Forum Research Group');
    const tag = ChaCha20Poly1305.poly1305(key, msg);
    assert.strictEqual(toHex(tag), 'a8061dc1305136c6c22b8baf0c0127a9');
  });

  // 3. RFC 8439 §2.8.2 — ChaCha20-Poly1305 AEAD Test Vector
  await test('RFC 8439 §2.8.2 ChaCha20-Poly1305 AEAD seal & open vector', () => {
    const key = hex('808182838485868788898a8b8c8d8e8f909192939495969798999a9b9c9d9e9f');
    const nonce = hex('070000004041424344454647');
    const aad = hex('50515253c0c1c2c3c4c5c6c7');
    const pt = new TextEncoder().encode("Ladies and Gentlemen of the class of '99: If I could offer you only one tip for the future, sunscreen would be it.");
    const expectedCt = 'd31a8d34648e60db7b86afbc53ef7ec2a4aded51296e08fea9e2b5a736ee62d63dbea45e8ca9671282fafb69da92728b1a71de0a9e060b2905d6a5b67ecd3b3692ddbd7f2d778b8c9803aee328091b58fab324e4fad675945585808b4831d7bc3ff4def08e4b7a9de576d26586cec64b6116';
    const expectedTag = '1ae10b594f09e26a7e902ecbd0600691';
    const sealed = ChaCha20Poly1305.seal(key, nonce, pt, aad);
    assert.strictEqual(toHex(sealed), expectedCt + expectedTag);
    const opened = ChaCha20Poly1305.open(key, nonce, sealed, aad);
    assert.deepStrictEqual(opened, pt);
  });

  // 4. Cross-check ChaCha20-Poly1305 against Node.js OpenSSL native implementation
  await test('ChaCha20-Poly1305 matches Node.js native OpenSSL AEAD', () => {
    const key = crypto.randomBytes(32);
    const nonce = crypto.randomBytes(12);
    const aad = Buffer.from('kryptos-aad-header');
    const pt = crypto.randomBytes(1024);
    const cipher = crypto.createCipheriv('chacha20-poly1305', key, nonce, { authTagLength: 16 });
    cipher.setAAD(aad);
    const nodeSealed = Buffer.concat([cipher.update(pt), cipher.final(), cipher.getAuthTag()]);
    const jsSealed = ChaCha20Poly1305.seal(new Uint8Array(key), new Uint8Array(nonce), new Uint8Array(pt), new Uint8Array(aad));
    assert.strictEqual(toHex(jsSealed), nodeSealed.toString('hex'));
  });

  // 5. KRYPTOS v1 Envelope — AES-256-GCM & ChaCha20-Poly1305 + Tamper Detection
  for (const algo of ['aes-256-gcm', 'chacha20-poly1305']) {
    await test(`KRYPTOS v1 Envelope (${algo}) round-trip, inspect & tamper rejection`, async () => {
      const msg = 'Top secret payload 🔐 — unicode & symbols: αβγδε!';
      const enc = await ModernCrypto.encryptText(msg, 'correct-horse-battery-staple', {
        algo, iterations: 10000, aad: 'session:42'
      });
      assert.ok(enc.output.startsWith('KRYPTOS1:'));
      const inspected = ModernCrypto.inspectEnvelope(enc.output);
      assert.strictEqual(inspected.algo, algo.toUpperCase());
      assert.strictEqual(inspected.iterations, 10000);

      const dec = await ModernCrypto.decryptText(enc.output, 'correct-horse-battery-staple', { aad: 'session:42' });
      assert.strictEqual(dec.output, msg);
      assert.strictEqual(dec.meta.verified, true);

      // Wrong passphrase must fail
      await assert.rejects(() => ModernCrypto.decryptText(enc.output, 'wrong-passphrase', { aad: 'session:42' }));
      // Wrong AAD must fail
      await assert.rejects(() => ModernCrypto.decryptText(enc.output, 'correct-horse-battery-staple', { aad: 'session:99' }));
      // Flip 1 bit in header (bound as AAD) must fail
      const raw = ModernCrypto.base64ToBytes(enc.output.slice('KRYPTOS1:'.length));
      raw[7] ^= 0x01; // reserved header byte
      const tamperedHeader = 'KRYPTOS1:' + ModernCrypto.bytesToBase64(raw);
      await assert.rejects(() => ModernCrypto.decryptText(tamperedHeader, 'correct-horse-battery-staple', { aad: 'session:42' }));
      // Flip 1 bit in ciphertext must fail
      raw[7] ^= 0x01;
      raw[raw.length - 1] ^= 0x80;
      const tamperedTag = 'KRYPTOS1:' + ModernCrypto.bytesToBase64(raw);
      await assert.rejects(() => ModernCrypto.decryptText(tamperedTag, 'correct-horse-battery-staple', { aad: 'session:42' }));
    });
  }

  // 6. OpenSSL AES-256-CBC Salted__ Interoperability
  await test('OpenSSL AES-256-CBC Salted__ round-trip & real openssl CLI interop', async () => {
    const msg = 'Hello from KRYPTOS <-> OpenSSL!';
    const pwd = 'openssl-test-password';
    const enc = await ModernCrypto.encryptOpenSSL(msg, pwd, { iterations: 10000 });
    assert.ok(enc.output.startsWith('U2FsdGVkX1'));
    const dec = await ModernCrypto.decryptText(enc.output, pwd);
    assert.strictEqual(dec.output, msg);

    // Cross-check with real OpenSSL binary if present (Windows Git Bash ships it)
    const opensslBin = 'C:\\Program Files\\Git\\usr\\bin\\openssl.exe';
    try {
      const cliDec = execFileSync(opensslBin, [
        'enc', '-d', '-aes-256-cbc', '-pbkdf2', '-iter', '10000', '-base64', '-A', '-pass', `pass:${pwd}`
      ], { input: enc.output, encoding: 'utf8' });
      assert.strictEqual(cliDec, msg);

      // And encrypt with OpenSSL CLI (legacy MD5 KDF) -> decrypt with KRYPTOS
      const cliLegacy = execFileSync(opensslBin, [
        'enc', '-aes-256-cbc', '-md', 'md5', '-base64', '-A', '-pass', `pass:${pwd}`
      ], { input: msg, encoding: 'utf8' });
      const decLegacy = await ModernCrypto.decryptText(cliLegacy.trim(), pwd);
      assert.strictEqual(decLegacy.output, msg);
      assert.ok(decLegacy.meta.kdf.includes('MD5'));
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
  });

  // 7. Expert / Raw Mode (AES-GCM, AES-CBC, AES-CTR, ChaCha20-Poly1305)
  await test('Expert / Raw Mode round-trips for AES-GCM, AES-CBC, AES-CTR & ChaCha20', async () => {
    const key256 = ModernCrypto.generateHexKey(32);
    const iv12 = ModernCrypto.generateHexKey(12);
    const iv16 = ModernCrypto.generateHexKey(16);
    const pt = 'Raw mode payload 0123456789';

    for (const [algo, nonceHex] of [['aes-gcm', iv12], ['chacha20-poly1305', iv12], ['aes-cbc', iv16], ['aes-ctr', iv16]]) {
      const ctHex = await ModernCrypto.rawEncrypt({ algo, keyHex: key256, nonceHex, plaintext: pt, aad: 'raw-aad', outputFormat: 'hex' });
      const out = await ModernCrypto.rawDecrypt({ algo, keyHex: key256, nonceHex, ciphertext: ctHex, aad: 'raw-aad', inputFormat: 'hex' });
      assert.strictEqual(out, pt);
    }
  });

  // 8. Local Binary File Vault
  await test('Local Binary File Vault round-trip, filename restoration & tamper rejection', async () => {
    const fileData = new Uint8Array(crypto.randomBytes(4096));
    const filename = 'confidential_report_🔐.pdf';
    const enc = await ModernCrypto.encryptFileBytes(fileData, filename, 'vault-passphrase', {
      algo: 'chacha20-poly1305', iterations: 10000
    });
    assert.strictEqual(enc.suggestedName, filename + '.kryptos');
    const dec = await ModernCrypto.decryptFileBytes(enc.bytes, 'vault-passphrase');
    assert.strictEqual(dec.filename, filename);
    assert.deepStrictEqual(dec.bytes, fileData);

    // Tamper 1 byte -> must fail
    const bad = new Uint8Array(enc.bytes);
    bad[bad.length - 5] ^= 0xff;
    await assert.rejects(() => ModernCrypto.decryptFileBytes(bad, 'vault-passphrase'));
  });

  // 9. Generators & Strength Meter
  await test('CSPRNG passphrase generator & strength estimator', () => {
    const p1 = ModernCrypto.generatePassphrase(5);
    const p2 = ModernCrypto.generatePassphrase(5);
    assert.notStrictEqual(p1, p2);
    assert.ok(ModernCrypto.estimatePassphraseStrength(p1).bits >= 80);
    assert.strictEqual(ModernCrypto.estimatePassphraseStrength('abc').level, 'weak');
  });

  console.log(`\n🎉 All ${passed} cryptographic test suites passed!\n`);
})();
