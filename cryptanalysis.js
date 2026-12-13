// ===== KRYPTOS — Phase 5: Next-Gen Automated Cryptanalysis Engine =====
// Pure, zero-dependency JS: Keyless Vigenère (IC + Chi-Squared), Keyless Repeating-Key XOR (Hamming Distance),
// Simulated Annealing Monoalphabetic Substitution & Playfair solvers with N-gram scoring, and Wordlist Hash Cracker.
const CryptanalysisEngine = (() => {
  'use strict';

  const getCiphers = () => (typeof CipherEngine !== 'undefined' ? CipherEngine : (typeof require === 'function' ? require('./ciphers.js') : null));
  const getHash = () => (typeof HashEngine !== 'undefined' ? HashEngine : (typeof require === 'function' ? require('./hashing.js') : null));

  // Standard English letter frequencies (%)
  const ENG_FREQ = [
    8.167, 1.492, 2.782, 4.253, 12.702, 2.228, 2.015, 6.094, 6.966, 0.153,
    0.772, 4.025, 2.406, 6.749, 7.507, 1.929, 0.095, 5.987, 6.327, 9.056,
    2.758, 0.978, 2.360, 0.150, 1.974, 0.074
  ];

  // Top English bigrams, trigrams & quadgrams with log-likelihood weights for fast hill-climbing
  const BIGRAMS = {
    TH:3.56, HE:3.07, IN:2.43, ER:2.05, AN:1.99, RE:1.85, ON:1.76, AT:1.49, EN:1.45, ND:1.35,
    TI:1.34, ES:1.34, OR:1.28, TE:1.20, OF:1.17, ED:1.17, IS:1.13, IT:1.12, AL:1.09, AR:1.07,
    ST:1.05, TO:1.04, NT:1.04, NG:0.95, SE:0.93, HA:0.93, AS:0.87, OU:0.87, IO:0.83, LE:0.83,
    VE:0.83, CO:0.79, ME:0.79, DE:0.76, HI:0.76, RI:0.73, RO:0.73, IC:0.70, NE:0.69, EA:0.69,
    RA:0.69, CE:0.65, LI:0.62, CH:0.60, LL:0.58, BE:0.58, MA:0.57, SI:0.55, OM:0.55, UR:0.54
  };
  const TRIGRAMS = {
    THE:4.5, AND:3.2, ING:2.9, ION:2.3, TIO:2.2, ENT:2.1, ATI:2.0, FOR:2.0, HER:1.9, TER:1.9,
    HAT:1.8, THA:1.8, ERE:1.8, ATE:1.7, HIS:1.7, CON:1.7, RES:1.6, VER:1.6, ALL:1.6, ONS:1.6,
    NCE:1.5, MEN:1.5, ITH:1.5, TED:1.5, ERS:1.5, PRO:1.5, THI:1.5, WIT:1.5, ARE:1.5, ESS:1.4,
    NOT:1.4, IVE:1.4, WAS:1.4, ECT:1.4, REA:1.4, COM:1.4, EVE:1.4, PER:1.4, INT:1.4, EST:1.4,
    STA:1.4, CTI:1.3, ICA:1.3, IST:1.3, EAR:1.3, AIN:1.3, ONE:1.3, OUR:1.3, ITI:1.3, RAT:1.3
  };
  const QUADGRAMS = {
    TION:6.0, NTHE:5.2, THER:5.1, THAT:5.0, OFTH:4.8, FTHE:4.7, THES:4.5, WITH:4.5, INTH:4.4,
    ATIO:4.4, OTHE:4.3, TTED:4.0, DTHE:4.0, INGS:4.0, ITHE:3.9, MENT:3.9, IONS:3.8, THIS:3.8,
    HERE:3.8, FROM:3.8, ETHE:3.7, TION:3.7, STHE:3.7, HETH:3.6, EVER:3.6, TTHE:3.6, HAVE:3.6,
    RTHE:3.6, ANDT:3.5, ANCE:3.5, WERE:3.5, ENTS:3.5, THEY:3.5, TION:3.5, CTION:3.5, SOME:3.4,
    THEI:3.4, WILL:3.4, YOUR:3.4, MORE:3.4, WHEN:3.3, WHAT:3.3, INTO:3.3, OVER:3.3, ALSO:3.2
  };

  function scoreFitness(text) {
    const clean = text.toUpperCase().replace(/[^A-Z]/g, '');
    const n = clean.length;
    if (n < 4) return -100;
    let score = 0;
    for (let i = 0; i < n - 1; i++) {
      const bi = clean.slice(i, i + 2);
      if (BIGRAMS[bi]) score += BIGRAMS[bi] * 1.4;
    }
    for (let i = 0; i < n - 2; i++) {
      const tri = clean.slice(i, i + 3);
      if (TRIGRAMS[tri]) score += TRIGRAMS[tri] * 2.4;
    }
    for (let i = 0; i < n - 3; i++) {
      const quad = clean.slice(i, i + 4);
      if (QUADGRAMS[quad]) score += QUADGRAMS[quad] * 3.5;
    }
    // Chi-squared penalty on letter distribution (scaled lightly)
    const counts = new Uint32Array(26);
    for (let i = 0; i < n; i++) counts[clean.charCodeAt(i) - 65]++;
    let chi2 = 0;
    for (let i = 0; i < 26; i++) {
      const expected = (ENG_FREQ[i] / 100) * n;
      const diff = counts[i] - expected;
      chi2 += (diff * diff) / (expected + 0.5);
    }
    return Math.round(((score / n) * 40 - (chi2 / n) * 8) * 100) / 100;
  }

  function chiSquaredForShift(column, shift) {
    const counts = new Uint32Array(26);
    const n = column.length;
    if (!n) return Infinity;
    for (let i = 0; i < n; i++) {
      const idx = (column.charCodeAt(i) - 65 - shift + 26) % 26;
      counts[idx]++;
    }
    let chi2 = 0;
    for (let i = 0; i < 26; i++) {
      const expected = (ENG_FREQ[i] / 100) * n;
      const diff = counts[i] - expected;
      chi2 += (diff * diff) / expected;
    }
    return chi2;
  }

  function indexOfCoincidence(str) {
    const n = str.length;
    if (n < 2) return 0;
    const counts = new Uint32Array(26);
    for (let i = 0; i < n; i++) counts[str.charCodeAt(i) - 65]++;
    let sum = 0;
    for (let i = 0; i < 26; i++) sum += counts[i] * (counts[i] - 1);
    return sum / (n * (n - 1));
  }

  // ---------- 1. Keyless Vigenère Cracker (IC + Chi-Squared Column Solving) ----------
  function crackVigenere(ciphertext, maxKeyLen = 16) {
    const ciphers = getCiphers();
    const clean = ciphertext.toUpperCase().replace(/[^A-Z]/g, '');
    if (clean.length < 12) return [];
    const limit = Math.min(maxKeyLen, Math.max(2, Math.floor(clean.length / 3)));

    // Rank key lengths by average IC across columns
    const keyLens = [];
    for (let kl = 1; kl <= limit; kl++) {
      let avgIc = 0;
      for (let col = 0; col < kl; col++) {
        let s = '';
        for (let i = col; i < clean.length; i += kl) s += clean[i];
        avgIc += indexOfCoincidence(s);
      }
      avgIc /= kl;
      keyLens.push({ kl, avgIc });
    }
    keyLens.sort((a, b) => b.avgIc - a.avgIc);
    const topLens = keyLens.slice(0, 6);

    const results = [];
    const seenKeys = new Set();
    for (const { kl, avgIc } of topLens) {
      let key = '';
      for (let col = 0; col < kl; col++) {
        let s = '';
        for (let i = col; i < clean.length; i += kl) s += clean[i];
        let bestShift = 0, bestChi = Infinity;
        for (let sh = 0; sh < 26; sh++) {
          const chi = chiSquaredForShift(s, sh);
          if (chi < bestChi) { bestChi = chi; bestShift = sh; }
        }
        key += String.fromCharCode(65 + bestShift);
      }
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      const decrypted = ciphers.vigenere(ciphertext, key, false);
      const score = scoreFitness(decrypted);
      results.push({ key, keyLength: kl, ic: Number(avgIc.toFixed(5)), decrypted, score });
    }
    results.sort((a, b) => b.score - a.score);
    return results;
  }

  // ---------- 2. Keyless Repeating-Key XOR Cracker (Hamming Distance + Byte Frequency) ----------
  function popcount8(b) {
    let c = 0;
    while (b) { c += b & 1; b >>= 1; }
    return c;
  }

  function hammingBytes(a, b) {
    let d = 0;
    const len = Math.min(a.length, b.length);
    for (let i = 0; i < len; i++) d += popcount8(a[i] ^ b[i]);
    return d;
  }

  function scoreAsciiEnglishBytes(bytes) {
    let score = 0;
    for (let i = 0; i < bytes.length; i++) {
      const b = bytes[i];
      if (b === 32) score += 13; // space is the most frequent English char
      else if (b >= 97 && b <= 122) score += ENG_FREQ[b - 97] * 1.1;
      else if (b >= 65 && b <= 90) score += ENG_FREQ[b - 65] * 0.9;
      else if ((b >= 48 && b <= 57) || b === 44 || b === 46 || b === 39 || b === 33 || b === 63 || b === 45 || b === 10 || b === 13) score += 1.5;
      else if (b >= 32 && b <= 126) score -= 2;
      else score -= 35; // non-printable penalty
    }
    return score / Math.max(1, bytes.length);
  }

  function parseXorInputBytes(input, format = 'auto') {
    const trimmed = (input || '').trim();
    const hexClean = trimmed.replace(/[\s:]+/g, '');
    if (format === 'hex' || (format === 'auto' && hexClean.length >= 8 && hexClean.length % 2 === 0 && /^[0-9a-fA-F]+$/.test(hexClean))) {
      const out = new Uint8Array(hexClean.length / 2);
      for (let i = 0; i < out.length; i++) out[i] = parseInt(hexClean.substr(i * 2, 2), 16);
      return out;
    }
    if (format === 'base64' || (format === 'auto' && /^[A-Za-z0-9+/]+=*$/.test(trimmed) && trimmed.length >= 8 && trimmed.length % 4 === 0)) {
      try {
        if (typeof Buffer !== 'undefined' && typeof atob === 'undefined') {
          return new Uint8Array(Buffer.from(trimmed, 'base64'));
        }
        const bin = atob(trimmed);
        const out = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
        return out;
      } catch {}
    }
    return new TextEncoder().encode(input);
  }

  function crackRepeatingXor(input, options = {}) {
    const bytes = input instanceof Uint8Array ? input : parseXorInputBytes(input, options.format || 'auto');
    if (bytes.length < 4) return [];
    const maxKeyLen = Math.min(options.maxKeyLen || 16, Math.max(1, Math.floor(bytes.length / 3)));

    // Rank key lengths by normalized pairwise Hamming distance across up to 4 blocks
    const candidatesLen = [];
    for (let kl = 1; kl <= maxKeyLen; kl++) {
      let totalDist = 0, pairs = 0;
      const blocks = Math.min(4, Math.floor(bytes.length / kl));
      for (let i = 0; i < blocks; i++) {
        for (let j = i + 1; j < blocks; j++) {
          const b1 = bytes.subarray(i * kl, (i + 1) * kl);
          const b2 = bytes.subarray(j * kl, (j + 1) * kl);
          totalDist += hammingBytes(b1, b2) / kl;
          pairs++;
        }
      }
      if (pairs > 0) candidatesLen.push({ kl, dist: totalDist / pairs });
    }
    candidatesLen.sort((a, b) => a.dist - b.dist);
    const topLens = candidatesLen.slice(0, 6);

    const results = [];
    const seen = new Set();
    for (const { kl, dist } of topLens) {
      const keyBytes = new Uint8Array(kl);
      for (let pos = 0; pos < kl; pos++) {
        const col = [];
        for (let i = pos; i < bytes.length; i += kl) col.push(bytes[i]);
        let bestByte = 0, bestScore = -Infinity;
        for (let k = 0; k < 256; k++) {
          const decCol = new Uint8Array(col.length);
          for (let i = 0; i < col.length; i++) decCol[i] = col[i] ^ k;
          const sc = scoreAsciiEnglishBytes(decCol);
          if (sc > bestScore) { bestScore = sc; bestByte = k; }
        }
        keyBytes[pos] = bestByte;
      }
      const keyHex = Array.from(keyBytes).map(b => b.toString(16).padStart(2, '0')).join('');
      if (seen.has(keyHex)) continue;
      seen.add(keyHex);

      const decBytes = new Uint8Array(bytes.length);
      for (let i = 0; i < bytes.length; i++) decBytes[i] = bytes[i] ^ keyBytes[i % kl];
      const decrypted = new TextDecoder('utf-8', { fatal: false }).decode(decBytes);
      const printableKey = Array.from(keyBytes).every(b => b >= 32 && b <= 126)
        ? String.fromCharCode(...keyBytes)
        : `0x${keyHex}`;
      const score = Math.round((scoreAsciiEnglishBytes(decBytes) * 4 + scoreFitness(decrypted)) * 100) / 100;
      results.push({ key: printableKey, keyHex, keyLength: kl, hamming: Number(dist.toFixed(3)), decrypted, score });
    }
    results.sort((a, b) => b.score - a.score);
    return results;
  }

  // ---------- 3. Simulated Annealing Monoalphabetic Substitution Solver ----------
  function applySubKey(text, keyArr) {
    // keyArr[cipherIndex] = plainCharCode (65..90)
    let out = '';
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      if (c >= 65 && c <= 90) out += String.fromCharCode(keyArr[c - 65]);
      else if (c >= 97 && c <= 122) out += String.fromCharCode(keyArr[c - 97] + 32);
      else out += text[i];
    }
    return out;
  }

  function crackSubstitution(ciphertext, options = {}) {
    const restarts = options.restarts || 6;
    const steps = options.steps || 1800;
    const clean = ciphertext.toUpperCase().replace(/[^A-Z]/g, '');
    if (clean.length < 20) return { key: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', decrypted: ciphertext, score: scoreFitness(ciphertext) };

    // Frequency-ordered initial guess
    const counts = Array.from({ length: 26 }, (_, i) => ({ i, c: 0 }));
    for (let i = 0; i < clean.length; i++) counts[clean.charCodeAt(i) - 65].c++;
    counts.sort((a, b) => b.c - a.c);
    const engOrder = 'ETAOINSHRDLCUMWFGYPBVKJXQZ';
    const baseKey = new Uint8Array(26);
    for (let r = 0; r < 26; r++) baseKey[counts[r].i] = engOrder.charCodeAt(r);

    let globalBestKey = baseKey.slice();
    let globalBestScore = scoreFitness(applySubKey(clean, globalBestKey));

    for (let r = 0; r < restarts; r++) {
      const curKey = baseKey.slice();
      if (r > 0) {
        // Perturb initial key for diverse restarts
        for (let k = 0; k < 8; k++) {
          const a = Math.floor(Math.random() * 26), b = Math.floor(Math.random() * 26);
          const tmp = curKey[a]; curKey[a] = curKey[b]; curKey[b] = tmp;
        }
      }
      let curScore = scoreFitness(applySubKey(clean, curKey));
      for (let s = 0; s < steps; s++) {
        const temp = 12 * (1 - s / steps) + 0.1;
        const a = Math.floor(Math.random() * 26);
        let b = Math.floor(Math.random() * 25);
        if (b >= a) b++;
        const tmp = curKey[a]; curKey[a] = curKey[b]; curKey[b] = tmp;
        const nextScore = scoreFitness(applySubKey(clean, curKey));
        const delta = nextScore - curScore;
        if (delta > 0 || Math.exp(delta / temp) > Math.random()) {
          curScore = nextScore;
          if (curScore > globalBestScore) {
            globalBestScore = curScore;
            globalBestKey = curKey.slice();
          }
        } else {
          curKey[b] = curKey[a]; curKey[a] = tmp;
        }
      }
    }

    // Build encryption alphabet key (plainIndex -> cipherLetter) for display
    const encAlpha = new Array(26);
    for (let cIdx = 0; cIdx < 26; cIdx++) {
      encAlpha[globalBestKey[cIdx] - 65] = String.fromCharCode(65 + cIdx);
    }
    return {
      key: encAlpha.join(''),
      decrypted: applySubKey(ciphertext, globalBestKey),
      score: globalBestScore
    };
  }

  // ---------- 4. Simulated Annealing Playfair Solver ----------
  function playfairDecryptGrid(cleanPairs, grid) {
    const pos = new Int8Array(26);
    for (let i = 0; i < 25; i++) pos[grid.charCodeAt(i) - 65] = i;
    let out = '';
    for (let i = 0; i < cleanPairs.length; i += 2) {
      const ia = pos[cleanPairs.charCodeAt(i) - 65];
      const ib = pos[cleanPairs.charCodeAt(i + 1) - 65];
      const ra = (ia / 5) | 0, ca = ia % 5;
      const rb = (ib / 5) | 0, cb = ib % 5;
      if (ra === rb) {
        out += grid[ra * 5 + ((ca + 4) % 5)] + grid[rb * 5 + ((cb + 4) % 5)];
      } else if (ca === cb) {
        out += grid[((ra + 4) % 5) * 5 + ca] + grid[((rb + 4) % 5) * 5 + cb];
      } else {
        out += grid[ra * 5 + cb] + grid[rb * 5 + ca];
      }
    }
    return out;
  }

  function crackPlayfair(ciphertext, options = {}) {
    const restarts = options.restarts || 4;
    const steps = options.steps || 1400;
    const clean = ciphertext.toUpperCase().replace(/J/g, 'I').replace(/[^A-Z]/g, '');
    if (clean.length < 10 || clean.length % 2 !== 0) {
      return { keySquare: 'ABCDEFGHIKLMNOPQRSTUVWXYZ', decrypted: ciphertext, score: -100 };
    }
    const base = 'ABCDEFGHIKLMNOPQRSTUVWXYZ'.split('');
    let bestGrid = base.join('');
    let bestScore = scoreFitness(playfairDecryptGrid(clean, bestGrid));

    for (let r = 0; r < restarts; r++) {
      const g = base.slice();
      for (let i = g.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [g[i], g[j]] = [g[j], g[i]];
      }
      let curGrid = g.join('');
      let curScore = scoreFitness(playfairDecryptGrid(clean, curGrid));
      for (let s = 0; s < steps; s++) {
        const temp = 10 * (1 - s / steps) + 0.1;
        const arr = curGrid.split('');
        const a = Math.floor(Math.random() * 25);
        let b = Math.floor(Math.random() * 24);
        if (b >= a) b++;
        [arr[a], arr[b]] = [arr[b], arr[a]];
        const candGrid = arr.join('');
        const nextScore = scoreFitness(playfairDecryptGrid(clean, candGrid));
        const delta = nextScore - curScore;
        if (delta > 0 || Math.exp(delta / temp) > Math.random()) {
          curGrid = candGrid;
          curScore = nextScore;
          if (curScore > bestScore) { bestScore = curScore; bestGrid = curGrid; }
        }
      }
    }
    return { keySquare: bestGrid, decrypted: playfairDecryptGrid(clean, bestGrid), score: bestScore };
  }

  // ---------- 5. Wordlist Hash Cracker (MD5, SHA-1, SHA-256, SHA-384, SHA-512) ----------
  function detectHashAlgo(hexHash) {
    const clean = (hexHash || '').trim().toLowerCase();
    if (!/^[0-9a-f]+$/.test(clean)) return null;
    const map = { 32: 'MD5', 40: 'SHA-1', 64: 'SHA-256', 96: 'SHA-384', 128: 'SHA-512' };
    return map[clean.length] || null;
  }

  async function crackHashWithWordlist(targetHash, words, progressCallback = null) {
    const clean = (targetHash || '').trim().toLowerCase();
    const algo = detectHashAlgo(clean);
    if (!algo) throw new Error('Unsupported hash format (expected hex MD5, SHA-1, SHA-256, SHA-384, or SHA-512)');
    const hashEngine = getHash();
    const subtle = (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) || (typeof require === 'function' ? require('crypto').webcrypto.subtle : null);
    const te = new TextEncoder();
    const t0 = Date.now();

    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      let digest;
      if (algo === 'MD5') {
        digest = hashEngine.md5(w);
      } else {
        const buf = await subtle.digest(algo, te.encode(w));
        const arr = new Uint8Array(buf);
        digest = '';
        for (let j = 0; j < arr.length; j++) digest += arr[j].toString(16).padStart(2, '0');
      }
      if (digest === clean) {
        if (progressCallback) progressCallback(100, i + 1, words.length);
        return { found: true, plaintext: w, algo, tested: i + 1, total: words.length, elapsedMs: Date.now() - t0 };
      }
      if (i % 200 === 199 && progressCallback) {
        progressCallback(Math.round(((i + 1) / words.length) * 100), i + 1, words.length);
      }
    }
    if (progressCallback) progressCallback(100, words.length, words.length);
    return { found: false, plaintext: null, algo, tested: words.length, total: words.length, elapsedMs: Date.now() - t0 };
  }

  return {
    scoreFitness,
    crackVigenere,
    crackRepeatingXor,
    crackSubstitution,
    crackPlayfair,
    detectHashAlgo,
    crackHashWithWordlist
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = CryptanalysisEngine;
