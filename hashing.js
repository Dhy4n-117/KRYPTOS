// ===== KRYPTOS — Cryptographic Hashing, HMAC & HKDF Engine =====
// Zero dependencies: Web Crypto API (SHA-1/256/384/512, HMAC, HKDF) + pure-JS SHA3-256, Keccak-256, BLAKE2b-512, MD5, CRC-32.
const HashEngine = (() => {
  'use strict';

  const getCrypto = () => {
    if (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.subtle) {
      return globalThis.crypto;
    }
    if (typeof require === 'function') return require('crypto').webcrypto;
    throw new Error('Web Crypto API is not available.');
  };

  const te = new TextEncoder();

  function bytesToHex(bytes) {
    let out = '';
    for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
    return out;
  }

  function toBytes(input) {
    if (input instanceof Uint8Array) return input;
    return te.encode(String(input));
  }

  // ---------- Pure-JS Keccak-f[1600] (SHA3-256 & Keccak-256) ----------
  const KECCAK_RC = [
    0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an, 0x8000000080008000n,
    0x000000000000808bn, 0x0000000080000001n, 0x8000000080008081n, 0x8000000000008009n,
    0x000000000000008an, 0x0000000000000088n, 0x0000000080008009n, 0x000000008000000an,
    0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n,
    0x8000000000008002n, 0x8000000000000080n, 0x000000000000800an, 0x800000008000000an,
    0x8000000080008081n, 0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n
  ];
  const KECCAK_ROTC = [1, 3, 6, 10, 15, 21, 28, 36, 45, 55, 2, 14, 27, 41, 56, 8, 25, 43, 62, 18, 39, 61, 20, 44];
  const KECCAK_PILN = [10, 7, 11, 17, 18, 3, 5, 16, 8, 21, 24, 4, 15, 23, 19, 13, 12, 2, 20, 14, 22, 9, 6, 1];
  const MASK64 = 0xffffffffffffffffn;

  function rotl64(x, n) {
    const bn = BigInt(n);
    return ((x << bn) | (x >> (64n - bn))) & MASK64;
  }

  function keccakF1600(st) {
    const bc = new Array(5);
    for (let round = 0; round < 24; round++) {
      // Theta
      for (let i = 0; i < 5; i++) bc[i] = st[i] ^ st[i + 5] ^ st[i + 10] ^ st[i + 15] ^ st[i + 20];
      for (let i = 0; i < 5; i++) {
        const t = bc[(i + 4) % 5] ^ rotl64(bc[(i + 1) % 5], 1);
        for (let j = 0; j < 25; j += 5) st[j + i] ^= t;
      }
      // Rho & Pi
      let t = st[1];
      for (let i = 0; i < 24; i++) {
        const j = KECCAK_PILN[i];
        const tmp = st[j];
        st[j] = rotl64(t, KECCAK_ROTC[i]);
        t = tmp;
      }
      // Chi
      for (let j = 0; j < 25; j += 5) {
        for (let i = 0; i < 5; i++) bc[i] = st[j + i];
        for (let i = 0; i < 5; i++) st[j + i] ^= ((~bc[(i + 1) % 5]) & MASK64) & bc[(i + 2) % 5];
      }
      // Iota
      st[0] ^= KECCAK_RC[round];
    }
  }

  function keccakSponge(input, rateBytes, outLen, domainPad) {
    const data = toBytes(input);
    const st = new Array(25).fill(0n);
    const block = new Uint8Array(rateBytes);
    let offset = 0;
    while (offset + rateBytes <= data.length) {
      for (let i = 0; i < rateBytes; i += 8) {
        let w = 0n;
        for (let b = 0; b < 8; b++) w |= BigInt(data[offset + i + b]) << BigInt(b * 8);
        st[i >> 3] ^= w;
      }
      keccakF1600(st);
      offset += rateBytes;
    }
    block.fill(0);
    const rem = data.length - offset;
    block.set(data.subarray(offset), 0);
    block[rem] = domainPad;
    block[rateBytes - 1] |= 0x80;
    for (let i = 0; i < rateBytes; i += 8) {
      let w = 0n;
      for (let b = 0; b < 8; b++) w |= BigInt(block[i + b]) << BigInt(b * 8);
      st[i >> 3] ^= w;
    }
    keccakF1600(st);

    const out = new Uint8Array(outLen);
    for (let i = 0; i < outLen; i++) {
      out[i] = Number((st[i >> 3] >> BigInt((i & 7) * 8)) & 0xffn);
    }
    return bytesToHex(out);
  }

  function sha3_256(input) { return keccakSponge(input, 136, 32, 0x06); }
  function keccak256(input) { return keccakSponge(input, 136, 32, 0x01); }

  // ---------- Pure-JS BLAKE2b (RFC 7693) ----------
  const BLAKE2B_IV = [
    0x6a09e667f3bcc908n, 0xbb67ae8584caa73bn, 0x3c6ef372fe94f82bn, 0xa54ff53a5f1d36f1n,
    0x510e527fade682d1n, 0x9b05688c2b3e6c1fn, 0x1f83d9abfb41bd6bn, 0x5be0cd19137e2179n
  ];
  const BLAKE2B_SIGMA = [
    [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15],
    [14,10,4,8,9,15,13,6,1,12,0,2,11,7,5,3],
    [11,8,12,0,5,2,15,13,10,14,3,6,7,1,9,4],
    [7,9,3,1,13,12,11,14,2,6,5,10,4,0,15,8],
    [9,0,5,7,2,4,10,15,14,1,11,12,6,8,3,13],
    [2,12,6,10,0,11,8,3,4,13,7,5,15,14,1,9],
    [12,5,1,15,14,13,4,10,0,7,6,3,9,2,8,11],
    [13,11,7,14,12,1,3,9,5,0,15,4,8,6,2,10],
    [6,15,14,9,11,3,0,8,12,2,13,7,1,4,10,5],
    [10,2,8,4,7,6,1,5,15,11,9,14,3,12,13,0]
  ];

  function rotr64(x, n) {
    const bn = BigInt(n);
    return ((x >> bn) | (x << (64n - bn))) & MASK64;
  }

  function blake2b(input, outLen = 64) {
    const data = toBytes(input);
    const h = BLAKE2B_IV.slice();
    h[0] ^= 0x01010000n ^ BigInt(outLen);

    function compress(block, tLow, isLast) {
      const m = new Array(16);
      for (let i = 0; i < 16; i++) {
        let w = 0n;
        for (let b = 0; b < 8; b++) w |= BigInt(block[i * 8 + b]) << BigInt(b * 8);
        m[i] = w;
      }
      const v = new Array(16);
      for (let i = 0; i < 8; i++) { v[i] = h[i]; v[i + 8] = BLAKE2B_IV[i]; }
      v[12] ^= tLow & MASK64;
      v[13] ^= (tLow >> 64n) & MASK64;
      if (isLast) v[14] ^= MASK64;

      function G(a, b, c, d, x, y) {
        v[a] = (v[a] + v[b] + x) & MASK64; v[d] = rotr64(v[d] ^ v[a], 32);
        v[c] = (v[c] + v[d]) & MASK64;     v[b] = rotr64(v[b] ^ v[c], 24);
        v[a] = (v[a] + v[b] + y) & MASK64; v[d] = rotr64(v[d] ^ v[a], 16);
        v[c] = (v[c] + v[d]) & MASK64;     v[b] = rotr64(v[b] ^ v[c], 63);
      }

      for (let r = 0; r < 12; r++) {
        const s = BLAKE2B_SIGMA[r % 10];
        G(0, 4,  8, 12, m[s[0]],  m[s[1]]);
        G(1, 5,  9, 13, m[s[2]],  m[s[3]]);
        G(2, 6, 10, 14, m[s[4]],  m[s[5]]);
        G(3, 7, 11, 15, m[s[6]],  m[s[7]]);
        G(0, 5, 10, 15, m[s[8]],  m[s[9]]);
        G(1, 6, 11, 12, m[s[10]], m[s[11]]);
        G(2, 7,  8, 13, m[s[12]], m[s[13]]);
        G(3, 4,  9, 14, m[s[14]], m[s[15]]);
      }
      for (let i = 0; i < 8; i++) h[i] ^= v[i] ^ v[i + 8];
    }

    const block = new Uint8Array(128);
    let offset = 0;
    while (data.length - offset > 128) {
      block.set(data.subarray(offset, offset + 128));
      offset += 128;
      compress(block, BigInt(offset), false);
    }
    block.fill(0);
    block.set(data.subarray(offset));
    compress(block, BigInt(data.length), true);

    const out = new Uint8Array(outLen);
    for (let i = 0; i < outLen; i++) {
      out[i] = Number((h[i >> 3] >> BigInt((i & 7) * 8)) & 0xffn);
    }
    return bytesToHex(out);
  }

  // ---------- MD5 & CRC-32 (legacy checksums) ----------
  function md5(string) {
    function md5cycle(x, k) {
      let a=x[0],b=x[1],c=x[2],d=x[3];
      a=ff(a,b,c,d,k[0],7,-680876936);d=ff(d,a,b,c,k[1],12,-389564586);c=ff(c,d,a,b,k[2],17,606105819);b=ff(b,c,d,a,k[3],22,-1044525330);
      a=ff(a,b,c,d,k[4],7,-176418897);d=ff(d,a,b,c,k[5],12,1200080426);c=ff(c,d,a,b,k[6],17,-1473231341);b=ff(b,c,d,a,k[7],22,-45705983);
      a=ff(a,b,c,d,k[8],7,1770035416);d=ff(d,a,b,c,k[9],12,-1958414417);c=ff(c,d,a,b,k[10],17,-42063);b=ff(b,c,d,a,k[11],22,-1990404162);
      a=ff(a,b,c,d,k[12],7,1804603682);d=ff(d,a,b,c,k[13],12,-40341101);c=ff(c,d,a,b,k[14],17,-1502002290);b=ff(b,c,d,a,k[15],22,1236535329);
      a=gg(a,b,c,d,k[1],5,-165796510);d=gg(d,a,b,c,k[6],9,-1069501632);c=gg(c,d,a,b,k[11],14,643717713);b=gg(b,c,d,a,k[0],20,-373897302);
      a=gg(a,b,c,d,k[5],5,-701558691);d=gg(d,a,b,c,k[10],9,38016083);c=gg(c,d,a,b,k[15],14,-660478335);b=gg(b,c,d,a,k[4],20,-405537848);
      a=gg(a,b,c,d,k[9],5,568446438);d=gg(d,a,b,c,k[14],9,-1019803690);c=gg(c,d,a,b,k[3],14,-187363961);b=gg(b,c,d,a,k[8],20,1163531501);
      a=gg(a,b,c,d,k[13],5,-1444681467);d=gg(d,a,b,c,k[2],9,-51403784);c=gg(c,d,a,b,k[7],14,1735328473);b=gg(b,c,d,a,k[12],20,-1926607734);
      a=hh(a,b,c,d,k[5],4,-378558);d=hh(d,a,b,c,k[8],11,-2022574463);c=hh(c,d,a,b,k[11],16,1839030562);b=hh(b,c,d,a,k[14],23,-35309556);
      a=hh(a,b,c,d,k[1],4,-1530992060);d=hh(d,a,b,c,k[4],11,1272893353);c=hh(c,d,a,b,k[7],16,-155497632);b=hh(b,c,d,a,k[10],23,-1094730640);
      a=hh(a,b,c,d,k[13],4,681279174);d=hh(d,a,b,c,k[0],11,-358537222);c=hh(c,d,a,b,k[3],16,-722521979);b=hh(b,c,d,a,k[6],23,76029189);
      a=hh(a,b,c,d,k[9],4,-640364487);d=hh(d,a,b,c,k[12],11,-421815835);c=hh(c,d,a,b,k[15],16,530742520);b=hh(b,c,d,a,k[2],23,-995338651);
      a=ii(a,b,c,d,k[0],6,-198630844);d=ii(d,a,b,c,k[7],10,1126891415);c=ii(c,d,a,b,k[14],15,-1416354905);b=ii(b,c,d,a,k[5],21,-57434055);
      a=ii(a,b,c,d,k[12],6,1700485571);d=ii(d,a,b,c,k[3],10,-1894986606);c=ii(c,d,a,b,k[10],15,-1051523);b=ii(b,c,d,a,k[1],21,-2054922799);
      a=ii(a,b,c,d,k[8],6,1873313359);d=ii(d,a,b,c,k[15],10,-30611744);c=ii(c,d,a,b,k[6],15,-1560198380);b=ii(b,c,d,a,k[13],21,1309151649);
      a=ii(a,b,c,d,k[4],6,-145523070);d=ii(d,a,b,c,k[11],10,-1120210379);c=ii(c,d,a,b,k[2],15,718787259);b=ii(b,c,d,a,k[9],21,-343485551);
      x[0]=add32(a,x[0]);x[1]=add32(b,x[1]);x[2]=add32(c,x[2]);x[3]=add32(d,x[3]);
    }
    function cmn(q,a,b,x,s,t){a=add32(add32(a,q),add32(x,t));return add32((a<<s)|(a>>>(32-s)),b)}
    function ff(a,b,c,d,x,s,t){return cmn((b&c)|((~b)&d),a,b,x,s,t)}
    function gg(a,b,c,d,x,s,t){return cmn((b&d)|(c&(~d)),a,b,x,s,t)}
    function hh(a,b,c,d,x,s,t){return cmn(b^c^d,a,b,x,s,t)}
    function ii(a,b,c,d,x,s,t){return cmn(c^(b|(~d)),a,b,x,s,t)}
    function add32(a,b){return(a+b)&0xFFFFFFFF}
    function md5blk(s){const md5blks=[];for(let i=0;i<64;i+=4)md5blks[i>>2]=s.charCodeAt(i)+(s.charCodeAt(i+1)<<8)+(s.charCodeAt(i+2)<<16)+(s.charCodeAt(i+3)<<24);return md5blks}
    let n=string.length,state=[1732584193,-271733879,-1732584194,271733878],i;
    for(i=64;i<=n;i+=64)md5cycle(state,md5blk(string.substring(i-64,i)));
    string=string.substring(i-64);let tail=[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];
    for(i=0;i<string.length;i++)tail[i>>2]|=string.charCodeAt(i)<<((i%4)<<3);
    tail[i>>2]|=0x80<<((i%4)<<3);
    if(i>55){md5cycle(state,tail);for(i=0;i<16;i++)tail[i]=0}
    tail[14]=n*8;md5cycle(state,tail);
    const hex='0123456789abcdef';let s='';
    for(i=0;i<4;i++)for(let j=0;j<4;j++)s+=hex[(state[i]>>(j*8+4))&0xF]+hex[(state[i]>>(j*8))&0xF];
    return s;
  }

  let _crc32Table = null;
  function crc32(str) {
    if (!_crc32Table) {
      _crc32Table = [];
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
        _crc32Table[n] = c;
      }
    }
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < str.length; i++) crc = _crc32Table[(crc ^ str.charCodeAt(i)) & 0xFF] ^ (crc >>> 8);
    return ((crc ^ 0xFFFFFFFF) >>> 0).toString(16).padStart(8, '0');
  }

  // ---------- HMAC & HKDF (Web Crypto API) ----------
  async function hmac(message, secret, hash = 'SHA-256') {
    const subtle = getCrypto().subtle;
    const key = await subtle.importKey('raw', toBytes(secret), { name: 'HMAC', hash }, false, ['sign']);
    const sig = await subtle.sign('HMAC', key, toBytes(message));
    return bytesToHex(new Uint8Array(sig));
  }

  async function hkdf(ikm, salt = '', info = '', lengthBytes = 32, hash = 'SHA-256') {
    const subtle = getCrypto().subtle;
    const baseKey = await subtle.importKey('raw', toBytes(ikm), 'HKDF', false, ['deriveBits']);
    const bits = await subtle.deriveBits(
      { name: 'HKDF', hash, salt: toBytes(salt), info: toBytes(info) },
      baseKey,
      lengthBytes * 8
    );
    return bytesToHex(new Uint8Array(bits));
  }

  // ---------- Hash All ----------
  async function hashAll(text) {
    const data = toBytes(text);
    const subtle = getCrypto().subtle;
    const results = {};
    for (const algo of ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512']) {
      const hash = await subtle.digest(algo, data);
      results[algo.toLowerCase().replace('-', '')] = bytesToHex(new Uint8Array(hash));
    }
    results.sha3_256 = sha3_256(data);
    results.keccak256 = keccak256(data);
    results.blake2b512 = blake2b(data, 64);
    results.md5 = md5(text);
    results.crc32 = crc32(text);
    return results;
  }

  return { hashAll, sha3_256, keccak256, blake2b, hmac, hkdf, md5, crc32 };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = HashEngine;
