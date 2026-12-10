// ===== KRYPTOS Phase 3 — Web Security, Tokens, Modern Hashes & Encodings Test Suite =====
// Run with: node tests/phase3.test.js
'use strict';

const assert = require('assert');
const crypto = require('crypto');
const HashEngine = require('../hashing.js');
const ModernEncodings = require('../encodings.js');
const JWTEngine = require('../jwt.js');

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
  console.log('\n🎫  KRYPTOS Phase 3 — Tokens, Hashes, HMAC, HKDF & Encodings Test Suite\n');

  // 1. SHA3-256, Keccak-256 & BLAKE2b-512 vs OpenSSL / Ethereum reference vectors
  await test('SHA3-256, Keccak-256 & BLAKE2b-512 match OpenSSL / Ethereum vectors', () => {
    for (const s of ['', 'abc', 'The quick brown fox jumps over the lazy dog'.repeat(5)]) {
      assert.strictEqual(HashEngine.sha3_256(s), crypto.createHash('sha3-256').update(s).digest('hex'));
      assert.strictEqual(HashEngine.blake2b(s, 64), crypto.createHash('blake2b512').update(s).digest('hex'));
    }
    // Official Ethereum Keccak-256("") vector
    assert.strictEqual(
      HashEngine.keccak256(''),
      'c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470'
    );
  });

  // 2. HMAC & HKDF vs Node.js crypto
  await test('HMAC (SHA-256/384/512) & HKDF-SHA256 match Node.js native crypto', async () => {
    assert.strictEqual(
      await HashEngine.hmac('kryptos-payload', 'my-secret', 'SHA-256'),
      crypto.createHmac('sha256', 'my-secret').update('kryptos-payload').digest('hex')
    );
    assert.strictEqual(
      await HashEngine.hmac('kryptos-payload', 'my-secret', 'SHA-512'),
      crypto.createHmac('sha512', 'my-secret').update('kryptos-payload').digest('hex')
    );
    assert.strictEqual(
      await HashEngine.hkdf('input-key-material', 'salt-bytes', 'app-info', 32, 'SHA-256'),
      Buffer.from(crypto.hkdfSync('sha256', 'input-key-material', 'salt-bytes', 'app-info', 32)).toString('hex')
    );
  });

  // 3. Base58, Ascii85, Bech32 & Punycode
  await test('Base58, Ascii85/Base85, Bech32 (BIP-173) & Punycode (RFC 3492)', () => {
    assert.strictEqual(ModernEncodings.base58Encode('Hello World!'), '2NEpo7TZRRrLZSi2U');
    assert.strictEqual(ModernEncodings.base58Decode('2NEpo7TZRRrLZSi2U'), 'Hello World!');

    const a85 = ModernEncodings.base85Encode('Man is distinguished, not only by his reason.');
    assert.strictEqual(ModernEncodings.base85Decode(a85), 'Man is distinguished, not only by his reason.');

    const b32 = ModernEncodings.bech32Encode('kryptos-bech32', 'kryptos');
    assert.ok(b32.startsWith('kryptos1'));
    assert.strictEqual(ModernEncodings.bech32Decode(b32).text, 'kryptos-bech32');
    // Corrupt last char -> checksum must fail
    const badB32 = b32.slice(0, -1) + (b32.endsWith('q') ? 'p' : 'q');
    assert.throws(() => ModernEncodings.bech32Decode(badB32));

    assert.strictEqual(ModernEncodings.punycodeEncode('münchen.de'), 'xn--mnchen-3ya.de');
    assert.strictEqual(ModernEncodings.punycodeDecode('xn--mnchen-3ya.de'), 'münchen.de');
  });

  // 4. Gzip & Deflate via CompressionStream
  await test('Gzip & Deflate Base64 round-trip via CompressionStream', async () => {
    const sample = 'KRYPTOS compressed JSON payload: {"role":"admin","verified":true}'.repeat(4);
    for (const fmt of ['gzip', 'deflate']) {
      const c = await ModernEncodings.compressBase64(sample, fmt);
      if (fmt === 'gzip') assert.ok(c.base64.startsWith('H4sI'));
      const d = await ModernEncodings.decompressBase64(c.base64, fmt);
      assert.strictEqual(d.text, sample);
    }
  });

  // 5. JWT Decode, Security Audit (alg:none, missing exp, sensitive claim) & HS256 Verify
  await test('JWT decode, alg:none security audit & HS256 sign/verify', async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = await JWTEngine.signHS({ sub: '117', role: 'analyst', iat: now, exp: now + 3600 }, 'supersecret', 'HS256');
    const d = JWTEngine.decode(token);
    assert.strictEqual(d.header.alg, 'HS256');
    assert.strictEqual(d.payload.sub, '117');
    assert.strictEqual(d.expiryStatus.state, 'active');

    assert.strictEqual((await JWTEngine.verify(token, 'supersecret')).valid, true);
    assert.strictEqual((await JWTEngine.verify(token, 'wrong-secret')).valid, false);

    // alg:none audit test
    const noneHdr = JWTEngine.bytesToBase64Url(new TextEncoder().encode(JSON.stringify({ alg: 'none', typ: 'JWT' })));
    const nonePay = JWTEngine.bytesToBase64Url(new TextEncoder().encode(JSON.stringify({ user: 'root', password: '123' })));
    const forged = `${noneHdr}.${nonePay}.`;
    const audit = JWTEngine.decode(forged);
    assert.ok(audit.findings.some(f => f.severity === 'critical' && f.title.includes('alg: none')));
    assert.ok(audit.findings.some(f => f.title.includes('Sensitive Data')));
    assert.strictEqual((await JWTEngine.verify(forged, 'anything')).valid, false);
  });

  // 6. JWT Asymmetric Verification (RS256 & ES256)
  await test('JWT asymmetric signature verification (RS256 & ES256)', async () => {
    const subtle = globalThis.crypto.subtle;
    // ES256
    const ecKp = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const pubJwk = JSON.stringify(await subtle.exportKey('jwk', ecKp.publicKey));
    const h = JWTEngine.bytesToBase64Url(new TextEncoder().encode(JSON.stringify({ alg: 'ES256', typ: 'JWT' })));
    const p = JWTEngine.bytesToBase64Url(new TextEncoder().encode(JSON.stringify({ sub: 'ecdsa-user' })));
    const sig = new Uint8Array(await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, ecKp.privateKey, new TextEncoder().encode(`${h}.${p}`)));
    const esToken = `${h}.${p}.${JWTEngine.bytesToBase64Url(sig)}`;
    assert.strictEqual((await JWTEngine.verify(esToken, pubJwk)).valid, true);

    // RS256
    const rsaKp = await subtle.generateKey(
      { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      true, ['sign', 'verify']
    );
    const rsaPubJwk = JSON.stringify(await subtle.exportKey('jwk', rsaKp.publicKey));
    const rh = JWTEngine.bytesToBase64Url(new TextEncoder().encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
    const rp = JWTEngine.bytesToBase64Url(new TextEncoder().encode(JSON.stringify({ sub: 'rsa-user' })));
    const rsig = new Uint8Array(await subtle.sign('RSASSA-PKCS1-v1_5', rsaKp.privateKey, new TextEncoder().encode(`${rh}.${rp}`)));
    const rsToken = `${rh}.${rp}.${JWTEngine.bytesToBase64Url(rsig)}`;
    assert.strictEqual((await JWTEngine.verify(rsToken, rsaPubJwk)).valid, true);
  });

  // 7. JWT Weak HMAC Secret Auditor
  await test('JWT weak HMAC secret wordlist auditor finds weak secret', async () => {
    const token = await JWTEngine.signHS({ sub: 'audit-target' }, 'jwt_secret', 'HS256');
    const res = await JWTEngine.crackWeakSecret(token);
    assert.strictEqual(res.found, true);
    assert.strictEqual(res.secret, 'jwt_secret');
  });

  console.log(`\n🎉 All ${passed} Phase 3 tests passed!\n`);
})();
