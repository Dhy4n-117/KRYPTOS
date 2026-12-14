// ===== KRYPTOS Phase 6 — Steganography, Bit-Plane & Binary Forensics Test Suite =====
// Run with: node tests/phase6.test.js
'use strict';

const assert = require('assert');
const crypto = require('crypto');
const ForensicsEngine = require('../forensics.js');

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
  console.log('\n🔬  KRYPTOS Phase 6 — LSB Stego, Bit-Plane & Binary Forensics Test Suite\n');

  // 1. Plaintext PNG LSB Steganography round-trip (Alpha channel untouched)
  await test('PNG LSB steganography embeds & extracts UTF-8 payload without altering Alpha', async () => {
    const rgba = new Uint8ClampedArray(100 * 100 * 4);
    for (let i = 0; i < rgba.length; i += 4) {
      rgba[i] = 120; rgba[i + 1] = 180; rgba[i + 2] = 220; rgba[i + 3] = 255;
    }
    const secret = 'Hidden inside PNG RGB least-significant bits 🔐!';
    const emb = await ForensicsEngine.embedTextInImageData(rgba, secret);
    assert.strictEqual(emb.encrypted, false);
    // Verify Alpha channel untouched
    for (let i = 3; i < emb.rgba.length; i += 4) assert.strictEqual(emb.rgba[i], 255);

    const ext = await ForensicsEngine.extractTextFromImageData(emb.rgba);
    assert.strictEqual(ext.found, true);
    assert.strictEqual(ext.text, secret);
  });

  // 2. AES-256-GCM Encrypted LSB Steganography round-trip + wrong passphrase rejection
  await test('Encrypted PNG LSB steganography seals payload with AES-256-GCM and rejects wrong passphrase', async () => {
    const rgba = new Uint8ClampedArray(120 * 120 * 4).fill(200);
    const secret = 'Top secret AEAD stego payload!';
    const emb = await ForensicsEngine.embedTextInImageData(rgba, secret, 'stego-pass-2026');
    assert.strictEqual(emb.encrypted, true);

    const locked = await ForensicsEngine.extractTextFromImageData(emb.rgba, '');
    assert.strictEqual(locked.found, true);
    assert.strictEqual(locked.locked, true);

    const dec = await ForensicsEngine.extractTextFromImageData(emb.rgba, 'stego-pass-2026');
    assert.strictEqual(dec.locked, false);
    assert.strictEqual(dec.text, secret);

    await assert.rejects(() => ForensicsEngine.extractTextFromImageData(emb.rgba, 'wrong-pass'));
  });

  // 3. Bit-Plane Extractor
  await test('Bit-plane extractor isolates bit 0 (LSB) and bit 7 (MSB) cleanly', () => {
    const rgba = new Uint8ClampedArray([0b10000001, 0b00000000, 0b00000001, 255]);
    const lsb = ForensicsEngine.extractBitPlane(rgba, 'all', 0);
    assert.deepStrictEqual(Array.from(lsb), [255, 0, 255, 255]);
    const msb = ForensicsEngine.extractBitPlane(rgba, 'r', 7);
    assert.deepStrictEqual(Array.from(msb), [255, 255, 255, 255]);
  });

  // 4. Magic-Byte File Signatures & Polyglot Embedded Scanner
  await test('Magic-byte detector identifies PNG header and embedded ZIP polyglot payload', () => {
    const pngHdr = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const zipHdr = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
    const polyglot = new Uint8Array(Buffer.concat([pngHdr, Buffer.alloc(32), zipHdr, Buffer.alloc(16)]));
    const sigs = ForensicsEngine.detectFileSignatures(polyglot);
    assert.strictEqual(sigs.primary.ext, '.png');
    assert.ok(sigs.embedded.some(e => e.ext === '.zip' && e.offset === 42));
  });

  // 5. Interactive Hex Dump & Sliding-Window Shannon Entropy Heatmap
  await test('Hex dump formats offsets/ASCII and sliding-window entropy distinguishes plaintext vs encrypted regions', () => {
    const dump = ForensicsEngine.formatHexDump(new TextEncoder().encode('KRYPTOS!'), { width: 16 });
    assert.ok(dump.includes('00000000') && dump.includes('|KRYPTOS!'));

    const lowEnt = new Uint8Array(1024).fill(0x41); // all 'A' -> 0.0 entropy
    const highEnt = new Uint8Array(crypto.randomBytes(2048)); // CSPRNG -> ~7.8+ entropy
    const combined = new Uint8Array(lowEnt.length + highEnt.length);
    combined.set(lowEnt, 0);
    combined.set(highEnt, lowEnt.length);

    const ent = ForensicsEngine.slidingEntropy(combined, 256, 32);
    assert.strictEqual(ent.windows[0].entropy, 0);
    assert.ok(ent.windows[ent.windows.length - 1].entropy > 7.0);
    assert.ok(ent.highEntropyRegions > 0);
  });

  console.log(`\n🎉 All ${passed} Phase 6 forensics tests passed!\n`);
})();
