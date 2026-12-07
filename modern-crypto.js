// ===== KRYPTOS — Modern Cryptography Engine (Phase 1) =====
// 100% client-side, zero dependencies. Uses native Web Crypto API + ChaCha20Poly1305 (RFC 8439).
const ModernCrypto = (() => {
  'use strict';

  const getCrypto = () => {
    if (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.subtle) {
      return globalThis.crypto;
    }
    if (typeof require === 'function') {
      return require('crypto').webcrypto;
    }
    throw new Error('Web Crypto API is not available in this environment.');
  };

  const getChaCha = () => {
    if (typeof ChaCha20Poly1305 !== 'undefined') return ChaCha20Poly1305;
    if (typeof require === 'function') return require('./chacha20.js');
    throw new Error('ChaCha20Poly1305 engine is not loaded.');
  };

  const te = new TextEncoder();
  const td = new TextDecoder('utf-8', { fatal: true });

  // ---------- Byte / Encoding Helpers ----------
  function bytesToHex(bytes) {
    let out = '';
    for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
    return out;
  }

  function hexToBytes(hex) {
    const clean = hex.replace(/[\s:_-]+/g, '');
    if (clean.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(clean)) {
      throw new Error('Invalid hexadecimal string');
    }
    const out = new Uint8Array(clean.length / 2);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.substr(i * 2, 2), 16);
    return out;
  }

  function bytesToBase64(bytes) {
    if (typeof Buffer !== 'undefined' && typeof btoa === 'undefined') {
      return Buffer.from(bytes).toString('base64');
    }
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function base64ToBytes(b64) {
    const clean = b64.replace(/\s+/g, '');
    if (typeof Buffer !== 'undefined' && typeof atob === 'undefined') {
      return new Uint8Array(Buffer.from(clean, 'base64'));
    }
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function concatBytes(...arrays) {
    let total = 0;
    for (const a of arrays) total += a.length;
    const out = new Uint8Array(total);
    let offset = 0;
    for (const a of arrays) { out.set(a, offset); offset += a.length; }
    return out;
  }

  function randomBytes(len) {
    const buf = new Uint8Array(len);
    getCrypto().getRandomValues(buf);
    return buf;
  }

  // ---------- Pure JS MD5 on Uint8Array (for OpenSSL legacy EVP_BytesToKey) ----------
  function md5Bytes(input) {
    const len = input.length;
    const bitLen = len * 8;
    const padLen = ((56 - ((len + 1) % 64)) + 64) % 64;
    const padded = new Uint8Array(len + 1 + padLen + 8);
    padded.set(input);
    padded[len] = 0x80;
    const dv = new DataView(padded.buffer);
    dv.setUint32(padded.length - 8, bitLen >>> 0, true);
    dv.setUint32(padded.length - 4, Math.floor(bitLen / 0x100000000) >>> 0, true);

    let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
    const s = [
      7,12,17,22, 7,12,17,22, 7,12,17,22, 7,12,17,22,
      5, 9,14,20, 5, 9,14,20, 5, 9,14,20, 5, 9,14,20,
      4,11,16,23, 4,11,16,23, 4,11,16,23, 4,11,16,23,
      6,10,15,21, 6,10,15,21, 6,10,15,21, 6,10,15,21
    ];
    const K = [
      0xd76aa478,0xe8c7b756,0x242070db,0xc1bdceee,0xf57c0faf,0x4787c62a,0xa8304613,0xfd469501,
      0x698098d8,0x8b44f7af,0xffff5bb1,0x895cd7be,0x6b901122,0xfd987193,0xa679438e,0x49b40821,
      0xf61e2562,0xc040b340,0x265e5a51,0xe9b6c7aa,0xd62f105d,0x02441453,0xd8a1e681,0xe7d3fbc8,
      0x21e1cde6,0xc33707d6,0xf4d50d87,0x455a14ed,0xa9e3e905,0xfcefa3f8,0x676f02d9,0x8d2a4c8a,
      0xfffa3942,0x8771f681,0x6d9d6122,0xfde5380c,0xa4beea44,0x4bdecfa9,0xf6bb4b60,0xbebfbc70,
      0x289b7ec6,0xeaa127fa,0xd4ef3085,0x04881d05,0xd9d4d039,0xe6db99e5,0x1fa27cf8,0xc4ac5665,
      0xf4292244,0x432aff97,0xab9423a7,0xfc93a039,0x655b59c3,0x8f0ccc92,0xffeff47d,0x85845dd1,
      0x6fa87e4f,0xfe2ce6e0,0xa3014314,0x4e0811a1,0xf7537e82,0xbd3af235,0x2ad7d2bb,0xeb86d391
    ];

    for (let offset = 0; offset < padded.length; offset += 64) {
      const M = new Uint32Array(16);
      for (let j = 0; j < 16; j++) M[j] = dv.getUint32(offset + j * 4, true);
      let A = a0, B = b0, C = c0, D = d0;
      for (let i = 0; i < 64; i++) {
        let F, g;
        if (i < 16)      { F = (B & C) | ((~B) & D); g = i; }
        else if (i < 32) { F = (D & B) | ((~D) & C); g = (5 * i + 1) % 16; }
        else if (i < 48) { F = B ^ C ^ D;            g = (3 * i + 5) % 16; }
        else             { F = C ^ (B | (~D));       g = (7 * i) % 16; }
        F = (F + A + K[i] + M[g]) >>> 0;
        A = D; D = C; C = B;
        B = (B + ((F << s[i]) | (F >>> (32 - s[i])))) >>> 0;
      }
      a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
    }
    const out = new Uint8Array(16);
    const odv = new DataView(out.buffer);
    odv.setUint32(0, a0, true); odv.setUint32(4, b0, true);
    odv.setUint32(8, c0, true); odv.setUint32(12, d0, true);
    return out;
  }

  // ---------- Key Derivation ----------
  async function pbkdf2(password, salt, iterations, lengthBytes = 32, hash = 'SHA-256') {
    const subtle = getCrypto().subtle;
    const pwdBytes = typeof password === 'string' ? te.encode(password) : password;
    const baseKey = await subtle.importKey('raw', pwdBytes, 'PBKDF2', false, ['deriveBits']);
    const bits = await subtle.deriveBits(
      { name: 'PBKDF2', salt, iterations, hash },
      baseKey,
      lengthBytes * 8
    );
    return new Uint8Array(bits);
  }

  function evpBytesToKeyMD5(passwordBytes, salt8, keyLen = 32, ivLen = 16) {
    const total = keyLen + ivLen;
    const derived = [];
    let prev = new Uint8Array(0);
    let len = 0;
    while (len < total) {
      prev = md5Bytes(concatBytes(prev, passwordBytes, salt8));
      derived.push(prev);
      len += prev.length;
    }
    const all = concatBytes(...derived);
    return { key: all.subarray(0, keyLen), iv: all.subarray(keyLen, keyLen + ivLen) };
  }

  // ---------- KRYPTOS Envelope Format (v1) ----------
  // Text envelope: "KRYPTOS1:" + Base64(header || ciphertext_with_tag)
  // File envelope: binary(header || ciphertext_with_tag) with magic "KRYF"
  // Header layout (fixed 12 bytes + salt + nonce):
  //   [0..3]  magic: "KRYP" (text) or "KRYF" (file)
  //   [4]     version: 0x01
  //   [5]     algo: 1 = AES-256-GCM, 2 = ChaCha20-Poly1305
  //   [6]     kdf:  1 = PBKDF2-HMAC-SHA256
  //   [7]     reserved (0x00)
  //   [8..11] iterations (uint32 big-endian)
  //   [12]    saltLen (16)
  //   [13]    nonceLen (12)
  //   [14..]  salt (saltLen bytes) || nonce (nonceLen bytes)
  // Entire header (+ optional user AAD) is bound as AEAD Additional Authenticated Data!
  const ALGO_ID = { 'aes-256-gcm': 1, 'chacha20-poly1305': 2 };
  const ALGO_NAME = { 1: 'aes-256-gcm', 2: 'chacha20-poly1305' };
  const TEXT_MAGIC = [0x4b, 0x52, 0x59, 0x50]; // "KRYP"
  const FILE_MAGIC = [0x4b, 0x52, 0x59, 0x46]; // "KRYF"
  const TEXT_PREFIX = 'KRYPTOS1:';

  function buildHeader(magic, algoId, iterations, salt, nonce) {
    const header = new Uint8Array(14 + salt.length + nonce.length);
    header.set(magic, 0);
    header[4] = 1;          // version 1
    header[5] = algoId;
    header[6] = 1;          // PBKDF2-HMAC-SHA256
    header[7] = 0;
    const dv = new DataView(header.buffer);
    dv.setUint32(8, iterations >>> 0, false);
    header[12] = salt.length;
    header[13] = nonce.length;
    header.set(salt, 14);
    header.set(nonce, 14 + salt.length);
    return header;
  }

  function parseHeader(bytes, expectedMagic) {
    if (bytes.length < 14) throw new Error('Invalid KRYPTOS envelope: too short');
    for (let i = 0; i < 4; i++) {
      if (bytes[i] !== expectedMagic[i]) throw new Error('Invalid KRYPTOS envelope header');
    }
    const version = bytes[4];
    if (version !== 1) throw new Error(`Unsupported KRYPTOS envelope version: ${version}`);
    const algoId = bytes[5];
    const algo = ALGO_NAME[algoId];
    if (!algo) throw new Error(`Unsupported algorithm ID: ${algoId}`);
    const kdf = bytes[6];
    if (kdf !== 1) throw new Error(`Unsupported KDF ID: ${kdf}`);
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const iterations = dv.getUint32(8, false);
    if (iterations < 1000 || iterations > 10_000_000) {
      throw new Error(`Unsafe or invalid PBKDF2 iteration count: ${iterations}`);
    }
    const saltLen = bytes[12];
    const nonceLen = bytes[13];
    const headerLen = 14 + saltLen + nonceLen;
    if (bytes.length < headerLen + 16) throw new Error('Invalid KRYPTOS envelope: truncated payload');
    const header = bytes.subarray(0, headerLen);
    const salt = bytes.subarray(14, 14 + saltLen);
    const nonce = bytes.subarray(14 + saltLen, headerLen);
    const ciphertext = bytes.subarray(headerLen);
    return { version, algo, algoId, kdf: 'PBKDF2-HMAC-SHA256', iterations, salt, nonce, header, ciphertext };
  }

  async function aeadEncrypt(algo, keyBytes, nonce, plaintext, aad) {
    if (algo === 'aes-256-gcm') {
      const subtle = getCrypto().subtle;
      const key = await subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['encrypt']);
      const ct = await subtle.encrypt({ name: 'AES-GCM', iv: nonce, additionalData: aad, tagLength: 128 }, key, plaintext);
      return new Uint8Array(ct);
    }
    if (algo === 'chacha20-poly1305') {
      return getChaCha().seal(keyBytes, nonce, plaintext, aad);
    }
    throw new Error(`Unsupported AEAD algorithm: ${algo}`);
  }

  async function aeadDecrypt(algo, keyBytes, nonce, ciphertext, aad) {
    if (algo === 'aes-256-gcm') {
      const subtle = getCrypto().subtle;
      const key = await subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['decrypt']);
      try {
        const pt = await subtle.decrypt({ name: 'AES-GCM', iv: nonce, additionalData: aad, tagLength: 128 }, key, ciphertext);
        return new Uint8Array(pt);
      } catch {
        throw new Error('Authentication failed: wrong passphrase, wrong AAD, or tampered ciphertext');
      }
    }
    if (algo === 'chacha20-poly1305') {
      return getChaCha().open(keyBytes, nonce, ciphertext, aad);
    }
    throw new Error(`Unsupported AEAD algorithm: ${algo}`);
  }

  // ---------- High-Level Text Envelope API ----------
  async function encryptText(plaintext, password, options = {}) {
    const algo = options.algo || 'aes-256-gcm';
    const iterations = options.iterations || 310000;
    const userAad = options.aad ? te.encode(options.aad) : new Uint8Array(0);

    if (algo === 'openssl-aes-256-cbc') {
      return encryptOpenSSL(plaintext, password, { iterations: options.iterations || 10000 });
    }
    const algoId = ALGO_ID[algo];
    if (!algoId) throw new Error(`Unknown algorithm: ${algo}`);
    if (!password) throw new Error('Passphrase is required');

    const salt = randomBytes(16);
    const nonce = randomBytes(12);
    const key = await pbkdf2(password, salt, iterations, 32);
    const header = buildHeader(TEXT_MAGIC, algoId, iterations, salt, nonce);
    const aad = userAad.length ? concatBytes(header, userAad) : header;
    const ct = await aeadEncrypt(algo, key, nonce, te.encode(plaintext), aad);
    const envelope = concatBytes(header, ct);
    return {
      output: TEXT_PREFIX + bytesToBase64(envelope),
      meta: {
        format: 'KRYPTOS Envelope v1',
        algo,
        kdf: `PBKDF2-HMAC-SHA256 (${iterations.toLocaleString()} iter)`,
        salt: bytesToHex(salt),
        nonce: bytesToHex(nonce),
        tagBits: 128,
        aadBound: true
      }
    };
  }

  async function decryptText(envelopeStr, password, options = {}) {
    if (!password) throw new Error('Passphrase is required');
    const trimmed = envelopeStr.trim();

    // Auto-route OpenSSL "Salted__" Base64 payloads
    if (trimmed.startsWith('U2FsdGVkX1')) {
      return decryptOpenSSL(trimmed, password, options);
    }

    const b64 = trimmed.startsWith(TEXT_PREFIX) ? trimmed.slice(TEXT_PREFIX.length) : trimmed;
    const raw = base64ToBytes(b64);
    const parsed = parseHeader(raw, TEXT_MAGIC);
    const userAad = options.aad ? te.encode(options.aad) : new Uint8Array(0);
    const aad = userAad.length ? concatBytes(parsed.header, userAad) : parsed.header;
    const key = await pbkdf2(password, parsed.salt, parsed.iterations, 32);
    const ptBytes = await aeadDecrypt(parsed.algo, key, parsed.nonce, parsed.ciphertext, aad);
    return {
      output: td.decode(ptBytes),
      meta: {
        format: 'KRYPTOS Envelope v1',
        algo: parsed.algo,
        kdf: `PBKDF2-HMAC-SHA256 (${parsed.iterations.toLocaleString()} iter)`,
        salt: bytesToHex(parsed.salt),
        nonce: bytesToHex(parsed.nonce),
        verified: true
      }
    };
  }

  // ---------- OpenSSL Compatibility (AES-256-CBC "Salted__") ----------
  // Matches: openssl enc -aes-256-cbc -pbkdf2 -iter <N> -base64 -pass pass:<pwd>
  const OPENSSL_MAGIC = te.encode('Salted__');

  async function encryptOpenSSL(plaintext, password, options = {}) {
    if (!password) throw new Error('Passphrase is required');
    const iterations = options.iterations || 10000;
    const salt = randomBytes(8);
    const derived = await pbkdf2(password, salt, iterations, 48, 'SHA-256');
    const keyBytes = derived.subarray(0, 32);
    const iv = derived.subarray(32, 48);
    const subtle = getCrypto().subtle;
    const key = await subtle.importKey('raw', keyBytes, 'AES-CBC', false, ['encrypt']);
    const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-CBC', iv }, key, te.encode(plaintext)));
    const payload = concatBytes(OPENSSL_MAGIC, salt, ct);
    return {
      output: bytesToBase64(payload),
      meta: {
        format: 'OpenSSL Salted__ (AES-256-CBC)',
        algo: 'openssl-aes-256-cbc',
        kdf: `PBKDF2-HMAC-SHA256 (${iterations.toLocaleString()} iter)`,
        salt: bytesToHex(salt),
        nonce: bytesToHex(iv),
        tagBits: 0,
        aadBound: false
      }
    };
  }

  async function decryptOpenSSL(b64, password, options = {}) {
    const raw = base64ToBytes(b64);
    if (raw.length < 32) throw new Error('Invalid OpenSSL payload: too short');
    for (let i = 0; i < 8; i++) {
      if (raw[i] !== OPENSSL_MAGIC[i]) throw new Error('Missing OpenSSL "Salted__" header');
    }
    const salt = raw.subarray(8, 16);
    const ct = raw.subarray(16);
    const subtle = getCrypto().subtle;
    const tryDecrypt = async (keyBytes, iv) => {
      const key = await subtle.importKey('raw', keyBytes, 'AES-CBC', false, ['decrypt']);
      const pt = new Uint8Array(await subtle.decrypt({ name: 'AES-CBC', iv }, key, ct));
      return td.decode(pt);
    };

    // 1. Try PBKDF2-SHA256 with requested or default (10000) iterations
    const iterList = options.iterations ? [options.iterations] : [10000, 100000, 310000];
    for (const iter of iterList) {
      try {
        const derived = await pbkdf2(password, salt, iter, 48, 'SHA-256');
        const text = await tryDecrypt(derived.subarray(0, 32), derived.subarray(32, 48));
        return {
          output: text,
          meta: {
            format: 'OpenSSL Salted__ (AES-256-CBC)',
            algo: 'openssl-aes-256-cbc',
            kdf: `PBKDF2-HMAC-SHA256 (${iter.toLocaleString()} iter)`,
            salt: bytesToHex(salt),
            verified: false
          }
        };
      } catch { /* try next KDF */ }
    }

    // 2. Fallback: Legacy OpenSSL EVP_BytesToKey (MD5)
    try {
      const { key, iv } = evpBytesToKeyMD5(te.encode(password), salt, 32, 16);
      const text = await tryDecrypt(key, iv);
      return {
        output: text,
        meta: {
          format: 'OpenSSL Salted__ (AES-256-CBC)',
          algo: 'openssl-aes-256-cbc',
          kdf: 'Legacy EVP_BytesToKey (MD5)',
          salt: bytesToHex(salt),
          verified: false
        }
      };
    } catch {
      throw new Error('OpenSSL decryption failed: wrong passphrase, iteration count, or corrupted data');
    }
  }

  // ---------- Expert / Raw Mode (Explicit Hex Key + Nonce/IV + AAD) ----------
  async function rawEncrypt({ algo, keyHex, nonceHex, plaintext, aad = '', outputFormat = 'hex' }) {
    const keyBytes = hexToBytes(keyHex);
    const nonce = hexToBytes(nonceHex);
    const ptBytes = typeof plaintext === 'string' ? te.encode(plaintext) : plaintext;
    const aadBytes = aad ? te.encode(aad) : new Uint8Array(0);
    const subtle = getCrypto().subtle;

    let ct;
    if (algo === 'chacha20-poly1305') {
      if (keyBytes.length !== 32) throw new Error('ChaCha20-Poly1305 requires a 32-byte (64 hex chars) key');
      if (nonce.length !== 12) throw new Error('ChaCha20-Poly1305 requires a 12-byte (24 hex chars) nonce');
      ct = getChaCha().seal(keyBytes, nonce, ptBytes, aadBytes);
    } else if (algo === 'aes-gcm') {
      if (![16, 24, 32].includes(keyBytes.length)) throw new Error('AES key must be 16, 24, or 32 bytes (32/48/64 hex chars)');
      if (nonce.length < 12) throw new Error('AES-GCM IV should be at least 12 bytes (24 hex chars)');
      const key = await subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['encrypt']);
      ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv: nonce, additionalData: aadBytes, tagLength: 128 }, key, ptBytes));
    } else if (algo === 'aes-cbc') {
      if (![16, 24, 32].includes(keyBytes.length)) throw new Error('AES key must be 16, 24, or 32 bytes');
      if (nonce.length !== 16) throw new Error('AES-CBC requires a 16-byte (32 hex chars) IV');
      const key = await subtle.importKey('raw', keyBytes, 'AES-CBC', false, ['encrypt']);
      ct = new Uint8Array(await subtle.encrypt({ name: 'AES-CBC', iv: nonce }, key, ptBytes));
    } else if (algo === 'aes-ctr') {
      if (![16, 24, 32].includes(keyBytes.length)) throw new Error('AES key must be 16, 24, or 32 bytes');
      if (nonce.length !== 16) throw new Error('AES-CTR requires a 16-byte (32 hex chars) counter block');
      const key = await subtle.importKey('raw', keyBytes, 'AES-CTR', false, ['encrypt']);
      ct = new Uint8Array(await subtle.encrypt({ name: 'AES-CTR', counter: nonce, length: 64 }, key, ptBytes));
    } else {
      throw new Error(`Unsupported raw algorithm: ${algo}`);
    }
    return outputFormat === 'base64' ? bytesToBase64(ct) : bytesToHex(ct);
  }

  async function rawDecrypt({ algo, keyHex, nonceHex, ciphertext, aad = '', inputFormat = 'hex' }) {
    const keyBytes = hexToBytes(keyHex);
    const nonce = hexToBytes(nonceHex);
    const ctBytes = inputFormat === 'base64' ? base64ToBytes(ciphertext) : hexToBytes(ciphertext);
    const aadBytes = aad ? te.encode(aad) : new Uint8Array(0);
    const subtle = getCrypto().subtle;

    let pt;
    if (algo === 'chacha20-poly1305') {
      pt = getChaCha().open(keyBytes, nonce, ctBytes, aadBytes);
    } else if (algo === 'aes-gcm') {
      const key = await subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['decrypt']);
      try {
        pt = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: nonce, additionalData: aadBytes, tagLength: 128 }, key, ctBytes));
      } catch {
        throw new Error('AES-GCM authentication failed: wrong key, IV, AAD, or tampered ciphertext');
      }
    } else if (algo === 'aes-cbc') {
      const key = await subtle.importKey('raw', keyBytes, 'AES-CBC', false, ['decrypt']);
      try {
        pt = new Uint8Array(await subtle.decrypt({ name: 'AES-CBC', iv: nonce }, key, ctBytes));
      } catch {
        throw new Error('AES-CBC decryption failed (invalid padding or wrong key/IV)');
      }
    } else if (algo === 'aes-ctr') {
      const key = await subtle.importKey('raw', keyBytes, 'AES-CTR', false, ['decrypt']);
      pt = new Uint8Array(await subtle.decrypt({ name: 'AES-CTR', counter: nonce, length: 64 }, key, ctBytes));
    } else {
      throw new Error(`Unsupported raw algorithm: ${algo}`);
    }
    return td.decode(pt);
  }

  // ---------- Binary File Encryption / Decryption ----------
  // Payload inside AEAD: [2-byte uint16be filenameLen][utf8 filename][raw file bytes]
  // Original filename is encrypted & authenticated inside the ciphertext!
  async function encryptFileBytes(fileBytes, filename, password, options = {}) {
    const algo = options.algo || 'aes-256-gcm';
    const iterations = options.iterations || 310000;
    const algoId = ALGO_ID[algo];
    if (!algoId) throw new Error(`File encryption requires an AEAD cipher (got ${algo})`);
    if (!password) throw new Error('Passphrase is required');

    const nameBytes = te.encode(filename || 'decrypted.bin');
    if (nameBytes.length > 65535) throw new Error('Filename too long');
    const inner = new Uint8Array(2 + nameBytes.length + fileBytes.length);
    new DataView(inner.buffer).setUint16(0, nameBytes.length, false);
    inner.set(nameBytes, 2);
    inner.set(fileBytes, 2 + nameBytes.length);

    const salt = randomBytes(16);
    const nonce = randomBytes(12);
    const key = await pbkdf2(password, salt, iterations, 32);
    const header = buildHeader(FILE_MAGIC, algoId, iterations, salt, nonce);
    const ct = await aeadEncrypt(algo, key, nonce, inner, header);
    return {
      bytes: concatBytes(header, ct),
      suggestedName: (filename || 'file') + '.kryptos',
      meta: { algo, iterations, originalSize: fileBytes.length, encryptedSize: header.length + ct.length }
    };
  }

  async function decryptFileBytes(encryptedBytes, password) {
    if (!password) throw new Error('Passphrase is required');
    const parsed = parseHeader(encryptedBytes, FILE_MAGIC);
    const key = await pbkdf2(password, parsed.salt, parsed.iterations, 32);
    const inner = await aeadDecrypt(parsed.algo, key, parsed.nonce, parsed.ciphertext, parsed.header);
    if (inner.length < 2) throw new Error('Corrupted file payload');
    const nameLen = new DataView(inner.buffer, inner.byteOffset, inner.byteLength).getUint16(0, false);
    if (inner.length < 2 + nameLen) throw new Error('Corrupted filename metadata');
    const filename = td.decode(inner.subarray(2, 2 + nameLen));
    const fileBytes = inner.slice(2 + nameLen);
    return {
      bytes: fileBytes,
      filename,
      meta: { algo: parsed.algo, iterations: parsed.iterations, decryptedSize: fileBytes.length, verified: true }
    };
  }

  // ---------- Envelope Inspector (non-destructive) ----------
  function inspectEnvelope(input) {
    const trimmed = (input || '').trim();
    if (trimmed.startsWith(TEXT_PREFIX)) {
      try {
        const raw = base64ToBytes(trimmed.slice(TEXT_PREFIX.length));
        const p = parseHeader(raw, TEXT_MAGIC);
        return {
          type: 'KRYPTOS Envelope v1',
          algo: p.algo.toUpperCase(),
          kdf: p.kdf,
          iterations: p.iterations,
          saltHex: bytesToHex(p.salt),
          nonceHex: bytesToHex(p.nonce),
          ciphertextBytes: p.ciphertext.length - 16,
          tagBytes: 16
        };
      } catch (e) { return { error: e.message }; }
    }
    if (trimmed.startsWith('U2FsdGVkX1')) {
      try {
        const raw = base64ToBytes(trimmed);
        return {
          type: 'OpenSSL Salted__ (AES-CBC)',
          algo: 'AES-256-CBC (OpenSSL)',
          kdf: 'PBKDF2-SHA256 or Legacy MD5',
          saltHex: bytesToHex(raw.subarray(8, 16)),
          ciphertextBytes: raw.length - 16,
          tagBytes: 0
        };
      } catch (e) { return { error: e.message }; }
    }
    return null;
  }

  // ---------- Secure Generators & Strength Meter ----------
  const PASSPHRASE_WORDS = [
    'cipher','vector','quantum','nebula','obsidian','matrix','prism','vortex','zenith','phantom',
    'cobalt','aurora','beacon','eclipse','falcon','glacier','horizon','impulse','jasper','krypton',
    'lantern','mirage','nexus','oracle','pulsar','quasar','raptor','solstice','tempest','umbra',
    'valkyrie','warden','xenon','yonder','zephyr','anchor','bastion','citadel','drifter','ember',
    'forge','griffin','harbor','ironclad','jigsaw','keystone','labyrinth','monolith','nomad','onyx',
    'paradox','quartz','relic','sentinel','titanium','vanguard','whisper','arcadia','bramble','cascade'
  ];

  function generatePassphrase(wordCount = 5) {
    const rand = new Uint32Array(wordCount + 1);
    getCrypto().getRandomValues(rand);
    const words = [];
    for (let i = 0; i < wordCount; i++) {
      words.push(PASSPHRASE_WORDS[rand[i] % PASSPHRASE_WORDS.length]);
    }
    const num = rand[wordCount] % 100;
    return words.join('-') + '-' + String(num).padStart(2, '0');
  }

  function generateHexKey(bytes = 32) {
    return bytesToHex(randomBytes(bytes));
  }

  function estimatePassphraseStrength(pwd) {
    if (!pwd) return { bits: 0, label: 'Empty', level: 'none', percent: 0 };
    let charset = 0;
    if (/[a-z]/.test(pwd)) charset += 26;
    if (/[A-Z]/.test(pwd)) charset += 26;
    if (/[0-9]/.test(pwd)) charset += 10;
    if (/[^a-zA-Z0-9]/.test(pwd)) charset += 32;
    const bits = Math.round(pwd.length * Math.log2(Math.max(charset, 1)));
    let label = 'Weak', level = 'weak';
    if (bits >= 80)      { label = 'Excellent'; level = 'strong'; }
    else if (bits >= 60) { label = 'Strong';    level = 'good'; }
    else if (bits >= 40) { label = 'Moderate';  level = 'medium'; }
    return { bits, label, level, percent: Math.min(100, Math.round((bits / 100) * 100)) };
  }

  return {
    encryptText, decryptText,
    encryptOpenSSL, decryptOpenSSL,
    rawEncrypt, rawDecrypt,
    encryptFileBytes, decryptFileBytes,
    inspectEnvelope,
    generatePassphrase, generateHexKey, estimatePassphraseStrength,
    pbkdf2, bytesToHex, hexToBytes, bytesToBase64, base64ToBytes, randomBytes
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = ModernCrypto;
