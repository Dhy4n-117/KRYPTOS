// ===== KRYPTOS Phase 4 — Recipe Pipeline & Recursive Magic Auto-Unwrapper Test Suite =====
// Run with: node tests/phase4.test.js
'use strict';

const assert = require('assert');
const RecipeEngine = require('../recipe.js');
const MagicEngine = require('../magic.js');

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
  console.log('\n🧪  KRYPTOS Phase 4 — Recipe Pipeline & Magic Unwrapper Test Suite\n');

  // 1. Multi-step Recipe Pipeline round-trip + step trace
  await test('RecipeEngine chains XOR -> Hex -> Gzip -> Base64 and decodes cleanly with step trace', async () => {
    const plaintext = 'KRYPTOS Phase 4 CyberChef Pipeline Test!';
    const encSteps = [
      { opId: 'xor', args: { key: 'KRYP' } },
      { opId: 'hex_enc' },
      { opId: 'gzip_enc' },
      { opId: 'base64_enc' }
    ];
    const enc = await RecipeEngine.execute(plaintext, encSteps);
    assert.strictEqual(enc.error, null);
    assert.strictEqual(enc.trace.length, 4);

    const decSteps = [
      { opId: 'base64_dec' },
      { opId: 'gzip_dec' },
      { opId: 'hex_dec' },
      { opId: 'xor', args: { key: 'KRYP' } }
    ];
    const dec = await RecipeEngine.execute(enc.output, decSteps);
    assert.strictEqual(dec.error, null);
    assert.strictEqual(dec.output, plaintext);
  });

  // 2. Disabled steps & error trace
  await test('RecipeEngine skips disabled steps and reports errors with step index', async () => {
    const res = await RecipeEngine.execute('hello', [
      { opId: 'upper' },
      { opId: 'reverse', disabled: true },
      { opId: 'base64_enc' }
    ]);
    assert.strictEqual(res.error, null);
    assert.strictEqual(res.trace[1].skipped, true);
    assert.strictEqual(res.output, Buffer.from('HELLO').toString('base64'));

    const errRes = await RecipeEngine.execute('not-json', [{ opId: 'json_pretty' }]);
    assert.ok(errRes.error && errRes.error.includes('Step 1'));
  });

  // 3. Shareable URL Fragment (#recipe=...) round-trip
  await test('Shareable #recipe= URL fragment serializes & deserializes steps with args and flags', () => {
    const steps = [
      { opId: 'base64_dec', args: {}, disabled: false },
      { opId: 'vigenere_dec', args: { key: 'ENIGMA' }, disabled: false },
      { opId: 'trim', args: {}, disabled: true }
    ];
    const hash = RecipeEngine.encodeRecipeHash(steps);
    assert.ok(hash.startsWith('#recipe='));
    const restored = RecipeEngine.decodeRecipeHash(hash);
    assert.deepStrictEqual(restored, steps);
  });

  // 4. Recursive Magic Unwrapper: 3-layer Base64(Hex(URL(plaintext)))
  await test('MagicEngine peels 3-layer Base64(Hex(URL(plaintext))) automatically', async () => {
    const secret = 'Hello world! This is a secret KRYPTOS message.';
    const encoded = await RecipeEngine.execute(secret, [
      { opId: 'url_enc' },
      { opId: 'hex_enc' },
      { opId: 'base64_enc' }
    ]);
    const results = await MagicEngine.unwrap(encoded.output);
    assert.ok(results.length > 0);
    assert.strictEqual(results[0].output, secret);
    assert.strictEqual(results[0].depth, 3);
  });

  // 5. Recursive Magic Unwrapper: Base64(Gzip(JSON))
  await test('MagicEngine peels Base64(Gzip(JSON)) and classifies output as JSON', async () => {
    const json = JSON.stringify({ service: 'kryptos', role: 'analyst', verified: true });
    const encoded = await RecipeEngine.execute(json, [
      { opId: 'gzip_enc' },
      { opId: 'base64_enc' }
    ]);
    const results = await MagicEngine.unwrap(encoded.output);
    const match = results.find(r => r.output === json);
    assert.ok(match, 'Expected MagicEngine to recover original JSON');
    assert.strictEqual(match.detectedFormat, 'JSON');
  });

  // 6. Recursive Magic Unwrapper: Reverse(Base64(ROT13(flag))) -> executable Recipe replay
  await test('MagicEngine peels Reverse(Base64(ROT13(flag))) and replays path in RecipeEngine', async () => {
    const flag = 'KRYPTOS{magic_bfs_unwrapped_the_secret}';
    const encoded = await RecipeEngine.execute(flag, [
      { opId: 'rot13' },
      { opId: 'base64_enc' },
      { opId: 'reverse' }
    ]);
    const results = await MagicEngine.unwrap(encoded.output);
    const match = results.find(r => r.output === flag);
    assert.ok(match, 'Expected MagicEngine to unwrap Reverse -> Base64 -> ROT13 flag');
    assert.strictEqual(match.detectedFormat, 'Flag / Secret');

    // Replay discovered path directly inside RecipeEngine!
    const replay = await RecipeEngine.execute(encoded.output, match.path);
    assert.strictEqual(replay.output, flag);
  });

  console.log(`\n🎉 All ${passed} Phase 4 tests passed!\n`);
})();
