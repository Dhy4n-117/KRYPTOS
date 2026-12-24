// ===== KRYPTOS — Shamir's Secret Sharing & BIP-39 / BIP-32 Test Suite =====
// Run with: node tests/sss.test.js
'use strict';

const assert = require('assert');
const SecretSeedLab = require('../sss.js');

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
  console.log('\nKRYPTOS — Shamir Secret Sharing & BIP-39 Seed Test Suite\n');

  // 1. Shamir Secret Sharing (3-of-5) with arbitrary subsets & Unicode
  await test('Shamir 3-of-5 splits secret and reconstructs from any 3 shares', () => {
    const secret = 'Master vault key: alpha-7721-omega!';
    const shares = SecretSeedLab.splitSecret(secret, 5, 3);
    assert.strictEqual(shares.length, 5);

    // Any 3 shares must reconstruct the exact secret
    assert.strictEqual(SecretSeedLab.combineShares([shares[0], shares[2], shares[4]]).text, secret);
    assert.strictEqual(SecretSeedLab.combineShares([shares[1], shares[3], shares[4]]).text, secret);
    // All 5 shares also reconstruct cleanly
    assert.strictEqual(SecretSeedLab.combineShares(shares).text, secret);
    // Fewer than K shares must throw
    assert.throws(() => SecretSeedLab.combineShares([shares[0], shares[1]]));
  });

  // 2. BIP-39 Official Test Vector (12-word "abandon...about" + passphrase "TREZOR")
  await test('BIP-39 PBKDF2-HMAC-SHA512 seed matches official BIP-39 test vector', async () => {
    const mnemonic = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
    const expectedSeed = 'c55257c360c07c72029aebc1b53c05ed0362ada38ead3e3e9efa3708e53495531f09a6987599d18264c1e1c92f2cf141630c7a3c4ab7c81b2f001698e7463b04';
    const res = await SecretSeedLab.mnemonicToSeed(mnemonic, 'TREZOR');
    assert.strictEqual(res.wordCount, 12);
    assert.strictEqual(res.validWordCount, true);
    assert.strictEqual(res.seedHex, expectedSeed);
    assert.strictEqual(res.masterPrivateKeyHex.length, 64);
    assert.strictEqual(res.masterChainCodeHex.length, 64);
  });

  // 3. BIP-39 Entropy -> Checksum & 11-bit Word Index Mapping (0000... -> index 0 repeated)
  await test('BIP-39 entropy inspector computes exact SHA-256 checksum bits and 11-bit indices', async () => {
    const zero128 = '00'.repeat(16);
    const info = await SecretSeedLab.inspectBip39Entropy(zero128);
    assert.strictEqual(info.entropyBits, 128);
    assert.strictEqual(info.wordCount, 12);
    // Official vector: 128 zero bits -> 11 zeros + index 3 ("about")
    assert.deepStrictEqual(info.wordIndices, [0,0,0,0,0,0,0,0,0,0,0,3]);
  });

  console.log(`\nAll ${passed} SSS & BIP-39 tests passed!\n`);
})();
