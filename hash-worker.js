// ===== KRYPTOS — Phase 5: Off-Main-Thread Hash Cracking Web Worker =====
// Runs MD5 / SHA-1 / SHA-256 / SHA-384 / SHA-512 wordlist cracking without blocking the UI thread.
'use strict';

importScripts('hashing.js');

const te = new TextEncoder();

function toHex(buf) {
  const arr = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < arr.length; i++) s += arr[i].toString(16).padStart(2, '0');
  return s;
}

self.onmessage = async (e) => {
  const { targetHash, algo, words } = e.data;
  const clean = (targetHash || '').trim().toLowerCase();
  const total = words.length;
  const t0 = Date.now();

  try {
    for (let i = 0; i < total; i++) {
      const w = words[i];
      let digest;
      if (algo === 'MD5') {
        digest = HashEngine.md5(w);
      } else if (algo === 'SHA3-256') {
        digest = HashEngine.sha3_256(w);
      } else {
        const buf = await crypto.subtle.digest(algo, te.encode(w));
        digest = toHex(buf);
      }
      if (digest === clean) {
        self.postMessage({
          type: 'done',
          found: true,
          plaintext: w,
          algo,
          tested: i + 1,
          total,
          elapsedMs: Date.now() - t0
        });
        return;
      }
      if (i % 400 === 399) {
        self.postMessage({
          type: 'progress',
          percent: Math.round(((i + 1) / total) * 100),
          tested: i + 1,
          total
        });
      }
    }
    self.postMessage({
      type: 'done',
      found: false,
      plaintext: null,
      algo,
      tested: total,
      total,
      elapsedMs: Date.now() - t0
    });
  } catch (err) {
    self.postMessage({ type: 'error', message: err.message || 'Worker error' });
  }
};
