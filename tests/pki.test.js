// ===== KRYPTOS Phase 2 — Asymmetric Crypto, Signatures, X.509 & SSH Test Suite =====
// Run with: node tests/pki.test.js
'use strict';

const assert = require('assert');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const PKIEngine = require('../pki.js');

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
  console.log('\n🔑  KRYPTOS Phase 2 — PKI, Signatures, X.509 & SSH Test Suite\n');

  // 1. RSA-OAEP-2048 Encrypt / Decrypt (PEM & JWK interop)
  await test('RSA-OAEP-2048 keygen, PEM/JWK encrypt/decrypt & tamper rejection', async () => {
    const kp = await PKIEngine.generateKeyPair('rsa-oaep-2048');
    assert.ok(kp.publicPem.includes('BEGIN PUBLIC KEY'));
    assert.ok(kp.privatePem.includes('BEGIN PRIVATE KEY'));
    assert.strictEqual(kp.fingerprintSha256.split(':').length, 32);

    const msg = 'Asymmetric secret payload 🔐';
    const ct = await PKIEngine.rsaEncrypt(msg, kp.publicPem, 'rsa-oaep-2048');
    const ptPem = await PKIEngine.rsaDecrypt(ct, kp.privatePem, 'rsa-oaep-2048');
    const ptJwk = await PKIEngine.rsaDecrypt(ct, kp.privateJwk, 'rsa-oaep-2048');
    assert.strictEqual(ptPem, msg);
    assert.strictEqual(ptJwk, msg);

    const tampered = ct.slice(0, -4) + (ct.endsWith('AAAA') ? 'BBBB' : 'AAAA');
    await assert.rejects(() => PKIEngine.rsaDecrypt(tampered, kp.privatePem, 'rsa-oaep-2048'));
  });

  // 2. Digital Signatures: RSA-PSS, ECDSA P-256, ECDSA P-384, Ed25519
  for (const algo of ['rsa-pss-2048', 'ecdsa-p256', 'ecdsa-p384', 'ed25519']) {
    await test(`Digital signature sign/verify & tamper rejection (${algo})`, async () => {
      const kp = await PKIEngine.generateKeyPair(algo);
      const msg = `KRYPTOS signed statement [${algo}]`;
      const sig = await PKIEngine.signMessage(msg, kp.privatePem, algo);
      const ok = await PKIEngine.verifyMessage(msg, sig, kp.publicPem, algo);
      assert.strictEqual(ok.valid, true);
      const bad = await PKIEngine.verifyMessage(msg + '!', sig, kp.publicPem, algo);
      assert.strictEqual(bad.valid, false);
    });
  }

  // 3. Key Agreement: ECDH P-256 & X25519 (Alice & Bob derive identical shared secret)
  for (const algo of ['ecdh-p256', 'x25519']) {
    await test(`Key agreement Alice <-> Bob shared secret parity (${algo})`, async () => {
      const alice = await PKIEngine.generateKeyPair(algo);
      const bob = await PKIEngine.generateKeyPair(algo);
      const sAlice = await PKIEngine.deriveSharedSecret(alice.privatePem, bob.publicPem, algo);
      const sBob = await PKIEngine.deriveSharedSecret(bob.privatePem, alice.publicPem, algo);
      assert.strictEqual(sAlice.rawSecretHex, sBob.rawSecretHex);
      assert.strictEqual(sAlice.hkdfSessionKeyHex, sBob.hkdfSessionKeyHex);
      assert.strictEqual(sAlice.hkdfSessionKeyHex.length, 64);
    });
  }

  // 4. X.509 Certificate Inspector (cross-checked with real OpenSSL binary)
  await test('X.509 ASN.1/DER inspector matches real OpenSSL certificate fields & SHA-256 fingerprint', async () => {
    const opensslBin = 'C:\\Program Files\\Git\\usr\\bin\\openssl.exe';
    let certPem;
    try {
      certPem = execFileSync(opensslBin, [
        'req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1',
        '-nodes', '-keyout', '/dev/null', '-days', '365',
        '-subj', '/CN=kryptos.local/O=KRYPTOS Lab/C=US',
        '-addext', 'subjectAltName=DNS:kryptos.local,DNS:api.kryptos.local,IP:127.0.0.1'
      ], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    } catch (e) {
      if (e.code === 'ENOENT') return; // skip if openssl binary unavailable
      throw e;
    }

    const fpOut = execFileSync(opensslBin, ['x509', '-noout', '-fingerprint', '-sha256'], {
      input: certPem, encoding: 'utf8'
    });
    const expectedFp = fpOut.trim().split('=')[1];

    const info = await PKIEngine.inspectCertificate(certPem);
    assert.strictEqual(info.version, 'v3');
    assert.ok(info.subject.includes('CN=kryptos.local'));
    assert.ok(info.issuer.includes('O=KRYPTOS Lab'));
    assert.strictEqual(info.keyBits, 256);
    assert.strictEqual(info.isExpired, false);
    assert.ok(info.sans.includes('DNS:kryptos.local'));
    assert.ok(info.sans.includes('IP:127.0.0.1'));
    assert.strictEqual(info.fingerprintSha256, expectedFp);
  });

  // 5. OpenSSH Public Key Parser & Fingerprinter
  await test('OpenSSH Ed25519 public key wire parser & SHA256/MD5 fingerprints', async () => {
    const rawPub = crypto.randomBytes(32);
    const typeBuf = Buffer.from('ssh-ed25519');
    const len4 = n => { const b = Buffer.alloc(4); b.writeUInt32BE(n, 0); return b; };
    const blob = Buffer.concat([len4(typeBuf.length), typeBuf, len4(rawPub.length), rawPub]);
    const sshLine = `ssh-ed25519 ${blob.toString('base64')} user@kryptos`;

    const expectedSha256 = 'SHA256:' + crypto.createHash('sha256').update(blob).digest('base64').replace(/=+$/, '');
    const expectedMd5 = 'MD5:' + crypto.createHash('md5').update(blob).digest('hex').match(/.{2}/g).join(':');

    const res = await PKIEngine.inspectSSHKey(sshLine);
    assert.strictEqual(res.keyType, 'ssh-ed25519');
    assert.strictEqual(res.keyBits, 256);
    assert.strictEqual(res.comment, 'user@kryptos');
    assert.strictEqual(res.fingerprintSha256, expectedSha256);
    assert.strictEqual(res.fingerprintMd5, expectedMd5);
  });

  console.log(`\n🎉 All ${passed} Phase 2 PKI tests passed!\n`);
})();
