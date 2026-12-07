// ===== KRYPTOS — ChaCha20-Poly1305 AEAD (RFC 8439) =====
// Pure, dependency-free JavaScript implementation.
// Verified against the RFC 8439 test vectors (see tests/crypto.test.js).
const ChaCha20Poly1305 = (() => {
  'use strict';

  // ---------- ChaCha20 block function (RFC 8439 §2.3) ----------
  const SIGMA = [0x61707865, 0x3320646e, 0x79622d32, 0x6b206574]; // "expand 32-byte k"

  function rotl(v, c) { return (v << c) | (v >>> (32 - c)); }

  function readU32LE(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }

  function initState(key, counter, nonce) {
    if (key.length !== 32) throw new Error('ChaCha20 key must be 32 bytes');
    if (nonce.length !== 12) throw new Error('ChaCha20 nonce must be 12 bytes');
    const s = new Uint32Array(16);
    s[0] = SIGMA[0]; s[1] = SIGMA[1]; s[2] = SIGMA[2]; s[3] = SIGMA[3];
    for (let i = 0; i < 8; i++) s[4 + i] = readU32LE(key, i * 4);
    s[12] = counter >>> 0;
    for (let i = 0; i < 3; i++) s[13 + i] = readU32LE(nonce, i * 4);
    return s;
  }

  // Writes one 64-byte keystream block for `state` into `out`.
  function block(state, out) {
    let x0 = state[0], x1 = state[1], x2 = state[2], x3 = state[3],
        x4 = state[4], x5 = state[5], x6 = state[6], x7 = state[7],
        x8 = state[8], x9 = state[9], x10 = state[10], x11 = state[11],
        x12 = state[12], x13 = state[13], x14 = state[14], x15 = state[15];
    for (let i = 0; i < 10; i++) {
      // Column rounds
      x0 = (x0 + x4) | 0; x12 = rotl(x12 ^ x0, 16); x8 = (x8 + x12) | 0; x4 = rotl(x4 ^ x8, 12);
      x0 = (x0 + x4) | 0; x12 = rotl(x12 ^ x0, 8);  x8 = (x8 + x12) | 0; x4 = rotl(x4 ^ x8, 7);
      x1 = (x1 + x5) | 0; x13 = rotl(x13 ^ x1, 16); x9 = (x9 + x13) | 0; x5 = rotl(x5 ^ x9, 12);
      x1 = (x1 + x5) | 0; x13 = rotl(x13 ^ x1, 8);  x9 = (x9 + x13) | 0; x5 = rotl(x5 ^ x9, 7);
      x2 = (x2 + x6) | 0; x14 = rotl(x14 ^ x2, 16); x10 = (x10 + x14) | 0; x6 = rotl(x6 ^ x10, 12);
      x2 = (x2 + x6) | 0; x14 = rotl(x14 ^ x2, 8);  x10 = (x10 + x14) | 0; x6 = rotl(x6 ^ x10, 7);
      x3 = (x3 + x7) | 0; x15 = rotl(x15 ^ x3, 16); x11 = (x11 + x15) | 0; x7 = rotl(x7 ^ x11, 12);
      x3 = (x3 + x7) | 0; x15 = rotl(x15 ^ x3, 8);  x11 = (x11 + x15) | 0; x7 = rotl(x7 ^ x11, 7);
      // Diagonal rounds
      x0 = (x0 + x5) | 0; x15 = rotl(x15 ^ x0, 16); x10 = (x10 + x15) | 0; x5 = rotl(x5 ^ x10, 12);
      x0 = (x0 + x5) | 0; x15 = rotl(x15 ^ x0, 8);  x10 = (x10 + x15) | 0; x5 = rotl(x5 ^ x10, 7);
      x1 = (x1 + x6) | 0; x12 = rotl(x12 ^ x1, 16); x11 = (x11 + x12) | 0; x6 = rotl(x6 ^ x11, 12);
      x1 = (x1 + x6) | 0; x12 = rotl(x12 ^ x1, 8);  x11 = (x11 + x12) | 0; x6 = rotl(x6 ^ x11, 7);
      x2 = (x2 + x7) | 0; x13 = rotl(x13 ^ x2, 16); x8 = (x8 + x13) | 0; x7 = rotl(x7 ^ x8, 12);
      x2 = (x2 + x7) | 0; x13 = rotl(x13 ^ x2, 8);  x8 = (x8 + x13) | 0; x7 = rotl(x7 ^ x8, 7);
      x3 = (x3 + x4) | 0; x14 = rotl(x14 ^ x3, 16); x9 = (x9 + x14) | 0; x4 = rotl(x4 ^ x9, 12);
      x3 = (x3 + x4) | 0; x14 = rotl(x14 ^ x3, 8);  x9 = (x9 + x14) | 0; x4 = rotl(x4 ^ x9, 7);
    }
    const xs = [x0, x1, x2, x3, x4, x5, x6, x7, x8, x9, x10, x11, x12, x13, x14, x15];
    for (let i = 0; i < 16; i++) {
      const v = (xs[i] + state[i]) | 0;
      out[i * 4] = v & 0xff; out[i * 4 + 1] = (v >>> 8) & 0xff;
      out[i * 4 + 2] = (v >>> 16) & 0xff; out[i * 4 + 3] = (v >>> 24) & 0xff;
    }
  }

  // Streaming ChaCha20 XOR (RFC 8439 §2.4). Keeps counter position between calls.
  class ChaCha20Stream {
    constructor(key, nonce, counter = 1) {
      this.state = initState(key, counter, nonce);
      this.ks = new Uint8Array(64);
      this.pos = 64;
    }
    xor(input) {
      const out = new Uint8Array(input.length);
      for (let i = 0; i < input.length; i++) {
        if (this.pos === 64) {
          block(this.state, this.ks);
          this.state[12] = (this.state[12] + 1) >>> 0;
          if (this.state[12] === 0) throw new Error('ChaCha20 counter overflow (message too long)');
          this.pos = 0;
        }
        out[i] = input[i] ^ this.ks[this.pos++];
      }
      return out;
    }
  }

  function chacha20(key, nonce, counter, data) {
    return new ChaCha20Stream(key, nonce, counter).xor(data);
  }

  // ---------- Poly1305 (RFC 8439 §2.5) ----------
  // 130-bit accumulator stored as ten 13-bit limbs, so every partial product
  // stays well below 2^53 and plain JS numbers are exact.
  const LIMBS = 10, BITS = 13, MASK = 0x1fff, BASE = 8192;

  function toLimbs(bytes17) {
    // bytes17: little-endian number in up to 17 bytes -> 10 x 13-bit limbs
    const l = new Array(LIMBS);
    for (let k = 0; k < LIMBS; k++) {
      const bit = k * BITS, byte = bit >> 3, sh = bit & 7;
      const v = (bytes17[byte] | 0) | ((bytes17[byte + 1] | 0) << 8) | ((bytes17[byte + 2] | 0) << 16);
      l[k] = (v >>> sh) & MASK;
    }
    return l;
  }

  class Poly1305 {
    constructor(key) {
      if (key.length !== 32) throw new Error('Poly1305 key must be 32 bytes');
      const r = new Uint8Array(17);
      r.set(key.subarray(0, 16));
      // Clamp r (RFC 8439 §2.5)
      r[3] &= 15; r[7] &= 15; r[11] &= 15; r[15] &= 15;
      r[4] &= 252; r[8] &= 252; r[12] &= 252;
      this.r = toLimbs(r);
      this.r5 = this.r.map(v => v * 5);
      this.s = key.slice(16, 32);
      this.h = new Array(LIMBS).fill(0);
      this.buf = new Uint8Array(16);
      this.bufLen = 0;
      this.blk = new Uint8Array(19);
    }

    _block(bytes, len) {
      const b = this.blk;
      b.fill(0);
      b.set(bytes.subarray(0, len));
      b[len] = 1; // the "hibit": append 0x01 after the block bytes
      const m = toLimbs(b);
      const h = this.h, r = this.r, r5 = this.r5;
      for (let i = 0; i < LIMBS; i++) h[i] += m[i];
      // h = h * r mod (2^130 - 5); wrap-around terms multiplied by 5 since 2^130 ≡ 5
      const d = new Array(LIMBS);
      for (let i = 0; i < LIMBS; i++) {
        let acc = 0;
        for (let j = 0; j < LIMBS; j++) acc += h[j] * (j <= i ? r[i - j] : r5[i + LIMBS - j]);
        d[i] = acc;
      }
      let c = 0;
      for (let i = 0; i < LIMBS; i++) {
        const v = d[i] + c;
        c = Math.floor(v / BASE);
        h[i] = v - c * BASE;
      }
      h[0] += c * 5;
      c = Math.floor(h[0] / BASE); h[0] -= c * BASE; h[1] += c;
    }

    update(data) {
      let i = 0;
      if (this.bufLen) {
        const take = Math.min(16 - this.bufLen, data.length);
        this.buf.set(data.subarray(0, take), this.bufLen);
        this.bufLen += take; i = take;
        if (this.bufLen < 16) return this;
        this._block(this.buf, 16); this.bufLen = 0;
      }
      for (; i + 16 <= data.length; i += 16) this._block(data.subarray(i, i + 16), 16);
      if (i < data.length) { this.buf.set(data.subarray(i)); this.bufLen = data.length - i; }
      return this;
    }

    finish() {
      if (this.bufLen) { this._block(this.buf, this.bufLen); this.bufLen = 0; }
      // Final reduction mod p and addition of s, done once with BigInt for clarity.
      let acc = 0n;
      for (let i = LIMBS - 1; i >= 0; i--) acc = (acc << 13n) + BigInt(this.h[i]);
      const p = (1n << 130n) - 5n;
      acc %= p;
      let s = 0n;
      for (let i = 15; i >= 0; i--) s = (s << 8n) + BigInt(this.s[i]);
      acc = (acc + s) & ((1n << 128n) - 1n);
      const tag = new Uint8Array(16);
      for (let i = 0; i < 16; i++) { tag[i] = Number(acc & 0xffn); acc >>= 8n; }
      return tag;
    }
  }

  function poly1305(key, msg) { return new Poly1305(key).update(msg).finish(); }

  // ---------- AEAD construction (RFC 8439 §2.8) ----------
  const ZERO16 = new Uint8Array(16);

  function le64(n) {
    const b = new Uint8Array(8);
    let v = n;
    for (let i = 0; i < 8; i++) { b[i] = v % 256; v = Math.floor(v / 256); }
    return b;
  }

  function polyKey(key, nonce) {
    const ks = new Uint8Array(64);
    block(initState(key, 0, nonce), ks);
    return ks.subarray(0, 32);
  }

  function computeTag(key, nonce, aad, ct) {
    const mac = new Poly1305(polyKey(key, nonce));
    mac.update(aad);
    if (aad.length % 16) mac.update(ZERO16.subarray(0, 16 - (aad.length % 16)));
    mac.update(ct);
    if (ct.length % 16) mac.update(ZERO16.subarray(0, 16 - (ct.length % 16)));
    mac.update(le64(aad.length));
    mac.update(le64(ct.length));
    return mac.finish();
  }

  function constantTimeEqual(a, b) {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
    return diff === 0;
  }

  /** Encrypt: returns ciphertext || 16-byte tag */
  function seal(key, nonce, plaintext, aad = new Uint8Array(0)) {
    const ct = chacha20(key, nonce, 1, plaintext);
    const tag = computeTag(key, nonce, aad, ct);
    const out = new Uint8Array(ct.length + 16);
    out.set(ct); out.set(tag, ct.length);
    return out;
  }

  /** Decrypt: input is ciphertext || tag. Throws if authentication fails. */
  function open(key, nonce, sealed, aad = new Uint8Array(0)) {
    if (sealed.length < 16) throw new Error('Ciphertext too short');
    const ct = sealed.subarray(0, sealed.length - 16);
    const tag = sealed.subarray(sealed.length - 16);
    const expected = computeTag(key, nonce, aad, ct);
    if (!constantTimeEqual(tag, expected)) {
      throw new Error('Authentication failed: wrong key or tampered ciphertext');
    }
    return chacha20(key, nonce, 1, ct);
  }

  return { seal, open, chacha20, poly1305, ChaCha20Stream, Poly1305, constantTimeEqual };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = ChaCha20Poly1305;
