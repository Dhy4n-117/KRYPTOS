// ===== KRYPTOS — Shamir's Secret Sharing (GF(256)) & BIP-39 / BIP-32 Seed Lab =====
// 100% client-side, zero dependencies.
const SecretSeedLab = (() => {
  'use strict';

  const getCrypto = () => {
    if (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.subtle) return globalThis.crypto;
    if (typeof require === 'function') return require('crypto').webcrypto;
    throw new Error('Web Crypto API is not available.');
  };

  const te = new TextEncoder();
  const td = new TextDecoder('utf-8');

  function bytesToHex(bytes) {
    let out = '';
    for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
    return out;
  }

  function hexToBytes(hex) {
    const clean = (hex || '').replace(/[\s:_-]+/g, '');
    if (!clean || clean.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(clean)) {
      throw new Error('Invalid hexadecimal string');
    }
    const out = new Uint8Array(clean.length / 2);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.substr(i * 2, 2), 16);
    return out;
  }

  function randomBytes(len) {
    const buf = new Uint8Array(len);
    getCrypto().getRandomValues(buf);
    return buf;
  }

  // ---------- GF(2^8) Arithmetic (Rijndael polynomial x^8 + x^4 + x^3 + x + 1 = 0x11b) ----------
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  (() => {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      // Multiply by generator 3 (x + 1) in GF(2^8) mod 0x11b
      const x2 = (x << 1) ^ (x & 0x80 ? 0x11b : 0);
      x = (x2 ^ x) & 0xff;
    }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function gfDiv(a, b) {
    if (b === 0) throw new Error('Division by zero in GF(256)');
    if (a === 0) return 0;
    return EXP[(LOG[a] - LOG[b] + 255) % 255];
  }

  // ---------- 1. Shamir's Secret Sharing ----------
  // Share format: KSSS1-<threshold>-<x>-<hexPayload>
  function splitSecret(secret, totalShares = 5, threshold = 3) {
    const n = parseInt(totalShares, 10);
    const k = parseInt(threshold, 10);
    if (!secret) throw new Error('Secret cannot be empty');
    if (k < 2 || k > 255) throw new Error('Threshold K must be between 2 and 255');
    if (n < k || n > 255) throw new Error('Total shares N must be >= K and <= 255');

    const secretBytes = secret instanceof Uint8Array ? secret : te.encode(String(secret));
    const shares = Array.from({ length: n }, () => new Uint8Array(secretBytes.length));

    for (let byteIdx = 0; byteIdx < secretBytes.length; byteIdx++) {
      // Polynomial f(x) = a0 + a1*x + ... + a_{k-1}*x^{k-1}, where a0 = secret byte
      const coeffs = new Uint8Array(k);
      coeffs[0] = secretBytes[byteIdx];
      if (k > 1) {
        const rand = randomBytes(k - 1);
        coeffs.set(rand, 1);
      }
      for (let s = 0; s < n; s++) {
        const x = s + 1; // x in 1..N (never 0)
        // Horner's method in GF(256)
        let y = 0;
        for (let d = k - 1; d >= 0; d--) {
          y = gfMul(y, x) ^ coeffs[d];
        }
        shares[s][byteIdx] = y;
      }
    }

    return shares.map((buf, idx) => `KSSS1-${k}-${idx + 1}-${bytesToHex(buf)}`);
  }

  function parseShare(line) {
    const m = (line || '').trim().match(/^KSSS1-(\d+)-(\d+)-([0-9a-fA-F]+)$/);
    if (!m) throw new Error(`Invalid share format: "${(line || '').slice(0, 32)}"`);
    const k = parseInt(m[1], 10);
    const x = parseInt(m[2], 10);
    if (x < 1 || x > 255) throw new Error(`Invalid share x-coordinate: ${x}`);
    return { threshold: k, x, bytes: hexToBytes(m[3]) };
  }

  function combineShares(shareLines) {
    const lines = Array.isArray(shareLines)
      ? shareLines.map(s => s.trim()).filter(Boolean)
      : String(shareLines || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    if (lines.length < 2) throw new Error('At least 2 shares are required to reconstruct a secret');

    const parsed = [];
    const seenX = new Set();
    for (const l of lines) {
      const p = parseShare(l);
      if (seenX.has(p.x)) continue;
      seenX.add(p.x);
      parsed.push(p);
    }

    const expectedLen = parsed[0].bytes.length;
    const expectedK = parsed[0].threshold;
    for (const p of parsed) {
      if (p.bytes.length !== expectedLen) throw new Error('Shares have mismatched payload lengths');
      if (p.threshold !== expectedK) throw new Error('Shares belong to different threshold schemes');
    }
    if (parsed.length < expectedK) {
      throw new Error(`Need at least ${expectedK} unique shares (only ${parsed.length} provided)`);
    }

    const active = parsed.slice(0, expectedK);
    const out = new Uint8Array(expectedLen);

    // Precompute Lagrange basis weights at x = 0: L_i(0) = prod_{j != i} (x_j / (x_j ^ x_i))
    const weights = new Uint8Array(active.length);
    for (let i = 0; i < active.length; i++) {
      let num = 1, den = 1;
      for (let j = 0; j < active.length; j++) {
        if (i === j) continue;
        num = gfMul(num, active[j].x);
        den = gfMul(den, active[j].x ^ active[i].x);
      }
      weights[i] = gfDiv(num, den);
    }

    for (let b = 0; b < expectedLen; b++) {
      let acc = 0;
      for (let i = 0; i < active.length; i++) {
        acc ^= gfMul(active[i].bytes[b], weights[i]);
      }
      out[b] = acc;
    }

    return {
      bytes: out,
      text: td.decode(out),
      hex: bytesToHex(out),
      threshold: expectedK,
      usedShares: active.length
    };
  }

  // ---------- 2. BIP-39 Mnemonic Seed & BIP-32 Root Key Lab ----------
  async function generateBip39Entropy(bits = 128) {
    if (![128, 160, 192, 224, 256].includes(bits)) {
      throw new Error('BIP-39 entropy must be 128, 160, 192, 224, or 256 bits');
    }
    const ent = randomBytes(bits / 8);
    return inspectBip39Entropy(bytesToHex(ent));
  }

  async function inspectBip39Entropy(entropyHex) {
    const ent = hexToBytes(entropyHex);
    const entBits = ent.length * 8;
    if (![128, 160, 192, 224, 256].includes(entBits)) {
      throw new Error(`Invalid BIP-39 entropy length: ${entBits} bits (expected 128, 160, 192, 224, or 256)`);
    }
    const csBitsLen = entBits / 32;
    const hashBuf = await getCrypto().subtle.digest('SHA-256', ent);
    const hashFirstByte = new Uint8Array(hashBuf)[0];

    let bitStr = '';
    for (let i = 0; i < ent.length; i++) bitStr += ent[i].toString(2).padStart(8, '0');
    const csBits = hashFirstByte.toString(2).padStart(8, '0').slice(0, csBitsLen);
    const fullBits = bitStr + csBits;

    const wordIndices = [];
    for (let i = 0; i < fullBits.length; i += 11) {
      wordIndices.push(parseInt(fullBits.slice(i, i + 11), 2));
    }
    return {
      entropyHex: bytesToHex(ent),
      entropyBits: entBits,
      checksumBits: csBits,
      wordCount: wordIndices.length,
      wordIndices
    };
  }

  // Standard BIP-39 PBKDF2-HMAC-SHA512 (2048 iterations, salt = "mnemonic" + passphrase)
  // + BIP-32 root HMAC-SHA512("Bitcoin seed", seed)
  async function mnemonicToSeed(mnemonic, passphrase = '') {
    const cleanMnemonic = String(mnemonic || '').trim().replace(/\s+/g, ' ').normalize('NFKD');
    if (!cleanMnemonic) throw new Error('Mnemonic phrase is required');
    const words = cleanMnemonic.split(' ');
    const saltStr = ('mnemonic' + String(passphrase || '')).normalize('NFKD');
    const subtle = getCrypto().subtle;

    const baseKey = await subtle.importKey('raw', te.encode(cleanMnemonic), 'PBKDF2', false, ['deriveBits']);
    const seedBits = await subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-512', salt: te.encode(saltStr), iterations: 2048 },
      baseKey,
      512
    );
    const seedBytes = new Uint8Array(seedBits);

    // BIP-32 Master Node: I = HMAC-SHA512(Key = "Bitcoin seed", Data = S)
    const hmacKey = await subtle.importKey('raw', te.encode('Bitcoin seed'), { name: 'HMAC', hash: 'SHA-512' }, false, ['sign']);
    const masterI = new Uint8Array(await subtle.sign('HMAC', hmacKey, seedBytes));

    return {
      wordCount: words.length,
      validWordCount: [12, 15, 18, 21, 24].includes(words.length),
      seedHex: bytesToHex(seedBytes),
      masterPrivateKeyHex: bytesToHex(masterI.subarray(0, 32)),
      masterChainCodeHex: bytesToHex(masterI.subarray(32, 64))
    };
  }

  return {
    splitSecret,
    combineShares,
    parseShare,
    generateBip39Entropy,
    inspectBip39Entropy,
    mnemonicToSeed
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = SecretSeedLab;
