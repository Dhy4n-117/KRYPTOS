// ===== KRYPTOS Phase 5 — Next-Gen Automated Cryptanalysis Test Suite =====
// Run with: node tests/phase5.test.js
'use strict';

const assert = require('assert');
const CipherEngine = require('../ciphers.js');
const HashEngine = require('../hashing.js');
const CryptanalysisEngine = require('../cryptanalysis.js');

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
  console.log('\n🧠  KRYPTOS Phase 5 — Keyless Cryptanalysis & Wordlist Cracker Test Suite\n');

  const SAMPLE_ENGLISH =
    'Cryptography is the practice and study of techniques for secure communication in the presence of adversarial behavior. ' +
    'More generally, cryptography is about constructing and analyzing protocols that prevent third parties or the public from reading private messages. ' +
    'Modern cryptography exists at the intersection of the disciplines of mathematics, computer science, and information security.';

  // 1. Keyless Vigenère Cracker (non-dictionary key "ZEPPELIN")
  await test('Keyless Vigenère cracker recovers non-dictionary key "ZEPPELIN" via IC + Chi-Squared', () => {
    const ct = CipherEngine.vigenere(SAMPLE_ENGLISH, 'ZEPPELIN', true);
    const res = CryptanalysisEngine.crackVigenere(ct, 14);
    assert.ok(res.length > 0);
    assert.strictEqual(res[0].key, 'ZEPPELIN');
    assert.strictEqual(res[0].decrypted, SAMPLE_ENGLISH);
  });

  // 2. Keyless Repeating-Key XOR Cracker (multi-byte key "ICE" in Hex)
  await test('Keyless Repeating-Key XOR cracker recovers multi-byte key "ICE" from Hex via Hamming distance', () => {
    const key = 'ICE';
    const bytes = new TextEncoder().encode(SAMPLE_ENGLISH);
    const xored = bytes.map((b, i) => b ^ key.charCodeAt(i % key.length));
    const hexCt = Array.from(xored).map(b => b.toString(16).padStart(2, '0')).join('');
    const res = CryptanalysisEngine.crackRepeatingXor(hexCt, { maxKeyLen: 10 });
    assert.ok(res.length > 0);
    const match = res.find(r => r.key === 'ICE');
    assert.ok(match, 'Expected repeating-key XOR cracker to find key "ICE"');
    assert.strictEqual(match.decrypted, SAMPLE_ENGLISH);
  });

  // 3. Simulated Annealing Monoalphabetic Substitution Solver
  await test('Simulated Annealing substitution solver achieves high-fitness decryption on arbitrary key alphabet', () => {
    const subKey = 'QWERTYUIOPASDFGHJKLZXCVBNM';
    const ct = CipherEngine.substitutionCipher(SAMPLE_ENGLISH, subKey, true);
    const beforeScore = CryptanalysisEngine.scoreFitness(ct);
    const res = CryptanalysisEngine.crackSubstitution(ct, { restarts: 8, steps: 2200 });
    assert.ok(res.score > beforeScore + 15, `Expected significant fitness gain (${beforeScore} -> ${res.score})`);
    assert.ok(res.decrypted.toUpperCase().includes('THE') || res.decrypted.toUpperCase().includes('AND'));
  });

  // 4. Simulated Annealing Playfair Solver
  await test('Simulated Annealing Playfair solver improves n-gram fitness on Playfair ciphertext', () => {
    const ct = CipherEngine.playfair(SAMPLE_ENGLISH, 'MONARCHY', true);
    const beforeScore = CryptanalysisEngine.scoreFitness(ct);
    const res = CryptanalysisEngine.crackPlayfair(ct, { restarts: 3, steps: 800 });
    assert.ok(res.keySquare.length === 25);
    assert.ok(res.score > beforeScore, `Expected Playfair annealing to improve fitness (${beforeScore} -> ${res.score})`);
  });

  // 5. Custom Wordlist Hash Cracker (MD5 & SHA-256)
  await test('Custom wordlist hash cracker auto-detects & cracks MD5 and SHA-256 digests', async () => {
    const wordlist = ['alpha', 'bravo', 'charlie', 'kryptos2026', 'omega'];
    const md5Target = HashEngine.md5('kryptos2026');
    const md5Res = await CryptanalysisEngine.crackHashWithWordlist(md5Target, wordlist);
    assert.strictEqual(md5Res.found, true);
    assert.strictEqual(md5Res.algo, 'MD5');
    assert.strictEqual(md5Res.plaintext, 'kryptos2026');

    const shaTarget = (await HashEngine.hashAll('charlie')).sha256;
    const shaRes = await CryptanalysisEngine.crackHashWithWordlist(shaTarget, wordlist);
    assert.strictEqual(shaRes.found, true);
    assert.strictEqual(shaRes.algo, 'SHA-256');
    assert.strictEqual(shaRes.plaintext, 'charlie');
  });

  console.log(`\n🎉 All ${passed} Phase 5 cryptanalysis tests passed!\n`);
})();
