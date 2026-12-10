// ===== KRYPTOS — Phase 3: Modern Encodings & Compression Streams =====
// Zero dependencies: Base58, Ascii85/Base85, Bech32 (BIP-173), Punycode (RFC 3492), and Gzip/Deflate via CompressionStream.
const ModernEncodings = (() => {
  'use strict';

  const te = new TextEncoder();
  const td = new TextDecoder('utf-8');

  function bytesToBase64(bytes) {
    if (typeof Buffer !== 'undefined' && typeof btoa === 'undefined') {
      return Buffer.from(bytes).toString('base64');
    }
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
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

  // ---------- 1. Base58 (Bitcoin / Solana alphabet) ----------
  const B58_ALPHA = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  const B58_MAP = {};
  for (let i = 0; i < B58_ALPHA.length; i++) B58_MAP[B58_ALPHA[i]] = i;

  function base58Encode(input) {
    const bytes = input instanceof Uint8Array ? input : te.encode(String(input));
    if (!bytes.length) return '';
    let zeros = 0;
    while (zeros < bytes.length && bytes[zeros] === 0) zeros++;
    let num = 0n;
    for (let i = zeros; i < bytes.length; i++) num = (num << 8n) | BigInt(bytes[i]);
    let out = '';
    while (num > 0n) {
      out = B58_ALPHA[Number(num % 58n)] + out;
      num /= 58n;
    }
    return '1'.repeat(zeros) + out;
  }

  function base58DecodeBytes(str) {
    const s = str.trim();
    if (!s) return new Uint8Array(0);
    let zeros = 0;
    while (zeros < s.length && s[zeros] === '1') zeros++;
    let num = 0n;
    for (let i = zeros; i < s.length; i++) {
      const v = B58_MAP[s[i]];
      if (v === undefined) throw new Error(`Invalid Base58 character: "${s[i]}"`);
      num = num * 58n + BigInt(v);
    }
    const bytes = [];
    while (num > 0n) {
      bytes.unshift(Number(num & 0xffn));
      num >>= 8n;
    }
    const out = new Uint8Array(zeros + bytes.length);
    out.set(bytes, zeros);
    return out;
  }

  function base58Decode(str) { return td.decode(base58DecodeBytes(str)); }

  // ---------- 2. Ascii85 / Base85 (Adobe standard) ----------
  function base85Encode(input) {
    const bytes = input instanceof Uint8Array ? input : te.encode(String(input));
    let out = '';
    for (let i = 0; i < bytes.length; i += 4) {
      const remain = Math.min(4, bytes.length - i);
      let val = 0;
      for (let j = 0; j < 4; j++) {
        val = val * 256 + (j < remain ? bytes[i + j] : 0);
      }
      if (remain === 4 && val === 0) {
        out += 'z';
        continue;
      }
      const chars = new Array(5);
      for (let j = 4; j >= 0; j--) {
        chars[j] = String.fromCharCode((val % 85) + 33);
        val = Math.floor(val / 85);
      }
      out += chars.slice(0, remain + 1).join('');
    }
    return out;
  }

  function base85Decode(str) {
    let s = str.trim().replace(/^<~/, '').replace(/~>$/, '').replace(/\s+/g, '');
    const out = [];
    let i = 0;
    while (i < s.length) {
      if (s[i] === 'z') { out.push(0, 0, 0, 0); i++; continue; }
      const chunkLen = Math.min(5, s.length - i);
      let val = 0;
      for (let j = 0; j < 5; j++) {
        const code = j < chunkLen ? s.charCodeAt(i + j) - 33 : 84; // pad with 'u' (84)
        if (code < 0 || code > 84) throw new Error(`Invalid Ascii85 character: "${s[i + j]}"`);
        val = val * 85 + code;
      }
      if (val > 0xffffffff) throw new Error('Ascii85 32-bit overflow');
      const bytes = [(val >>> 24) & 0xff, (val >>> 16) & 0xff, (val >>> 8) & 0xff, val & 0xff];
      for (let j = 0; j < chunkLen - 1; j++) out.push(bytes[j]);
      i += chunkLen;
    }
    return td.decode(new Uint8Array(out));
  }

  // ---------- 3. Bech32 (BIP-173) ----------
  const BECH32_CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
  const BECH32_GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];

  function bech32Polymod(values) {
    let chk = 1;
    for (const v of values) {
      const top = chk >>> 25;
      chk = ((chk & 0x1ffffff) << 5) ^ v;
      for (let i = 0; i < 5; i++) if ((top >>> i) & 1) chk ^= BECH32_GEN[i];
    }
    return chk;
  }

  function bech32HrpExpand(hrp) {
    const out = [];
    for (let i = 0; i < hrp.length; i++) out.push(hrp.charCodeAt(i) >>> 5);
    out.push(0);
    for (let i = 0; i < hrp.length; i++) out.push(hrp.charCodeAt(i) & 31);
    return out;
  }

  function convertBits(data, fromBits, toBits, pad) {
    let acc = 0, bits = 0;
    const ret = [];
    const maxv = (1 << toBits) - 1;
    for (const value of data) {
      if (value < 0 || (value >>> fromBits) !== 0) throw new Error('Invalid bit value');
      acc = (acc << fromBits) | value;
      bits += fromBits;
      while (bits >= toBits) {
        bits -= toBits;
        ret.push((acc >>> bits) & maxv);
      }
    }
    if (pad) {
      if (bits > 0) ret.push((acc << (toBits - bits)) & maxv);
    } else if (bits >= fromBits || ((acc << (toBits - bits)) & maxv)) {
      throw new Error('Invalid Bech32 padding bits');
    }
    return ret;
  }

  function bech32Encode(text, hrp = 'kryptos') {
    const cleanHrp = (hrp || 'kryptos').toLowerCase().replace(/[^a-z0-9]/g, '') || 'kryptos';
    const data5 = convertBits(te.encode(String(text)), 8, 5, true);
    const values = bech32HrpExpand(cleanHrp).concat(data5);
    const polymod = bech32Polymod(values.concat([0, 0, 0, 0, 0, 0])) ^ 1;
    const checksum = [];
    for (let i = 0; i < 6; i++) checksum.push((polymod >>> (5 * (5 - i))) & 31);
    return cleanHrp + '1' + data5.concat(checksum).map(d => BECH32_CHARSET[d]).join('');
  }

  function bech32Decode(str) {
    const s = str.trim();
    if (s !== s.toLowerCase() && s !== s.toUpperCase()) throw new Error('Bech32 cannot mix upper and lower case');
    const lower = s.toLowerCase();
    const pos = lower.lastIndexOf('1');
    if (pos < 1 || pos + 7 > lower.length) throw new Error('Invalid Bech32 separator or length');
    const hrp = lower.slice(0, pos);
    const data = [];
    for (let i = pos + 1; i < lower.length; i++) {
      const idx = BECH32_CHARSET.indexOf(lower[i]);
      if (idx === -1) throw new Error(`Invalid Bech32 character: "${lower[i]}"`);
      data.push(idx);
    }
    if (bech32Polymod(bech32HrpExpand(hrp).concat(data)) !== 1) {
      throw new Error('Bech32 checksum verification failed');
    }
    const payload = new Uint8Array(convertBits(data.slice(0, -6), 5, 8, false));
    return { hrp, bytes: payload, text: td.decode(payload) };
  }

  // ---------- 4. Punycode / IDNA (RFC 3492) ----------
  const P_BASE = 36, P_TMIN = 1, P_TMAX = 26, P_SKEW = 38, P_DAMP = 700, P_INIT_BIAS = 72, P_INIT_N = 128;

  function pAdapt(delta, numPoints, firstTime) {
    delta = firstTime ? Math.floor(delta / P_DAMP) : (delta >> 1);
    delta += Math.floor(delta / numPoints);
    let k = 0;
    while (delta > (((P_BASE - P_TMIN) * P_TMAX) >> 1)) {
      delta = Math.floor(delta / (P_BASE - P_TMIN));
      k += P_BASE;
    }
    return Math.floor(k + ((P_BASE - P_TMIN + 1) * delta) / (delta + P_SKEW));
  }

  function pDigitToChar(d) { return String.fromCharCode(d + 22 + 75 * (d < 26 ? 1 : 0)); }
  function pCharToDigit(c) {
    if (c >= 48 && c <= 57) return c - 22;
    if (c >= 65 && c <= 90) return c - 65;
    if (c >= 97 && c <= 122) return c - 97;
    return P_BASE;
  }

  function punycodeEncodeLabel(label) {
    const cps = Array.from(label).map(ch => ch.codePointAt(0));
    const basic = cps.filter(cp => cp < 128);
    if (basic.length === cps.length) return label;
    let out = basic.map(cp => String.fromCharCode(cp)).join('');
    let h = basic.length, b = basic.length;
    if (b > 0) out += '-';
    let n = P_INIT_N, delta = 0, bias = P_INIT_BIAS;
    while (h < cps.length) {
      let m = Infinity;
      for (const cp of cps) if (cp >= n && cp < m) m = cp;
      delta += (m - n) * (h + 1);
      n = m;
      for (const cp of cps) {
        if (cp < n) delta++;
        if (cp === n) {
          let q = delta;
          for (let k = P_BASE; ; k += P_BASE) {
            const t = k <= bias ? P_TMIN : k >= bias + P_TMAX ? P_TMAX : k - bias;
            if (q < t) break;
            out += pDigitToChar(t + ((q - t) % (P_BASE - t)));
            q = Math.floor((q - t) / (P_BASE - t));
          }
          out += pDigitToChar(q);
          bias = pAdapt(delta, h + 1, h === b);
          delta = 0;
          h++;
        }
      }
      delta++;
      n++;
    }
    return 'xn--' + out;
  }

  function punycodeDecodeLabel(label) {
    const lower = label.toLowerCase();
    if (!lower.startsWith('xn--')) return label;
    const input = lower.slice(4);
    const out = [];
    const lastDash = input.lastIndexOf('-');
    let idx = 0;
    if (lastDash > 0) {
      for (let j = 0; j < lastDash; j++) out.push(input.charCodeAt(j));
      idx = lastDash + 1;
    }
    let n = P_INIT_N, i = 0, bias = P_INIT_BIAS;
    while (idx < input.length) {
      const oldi = i;
      let w = 1;
      for (let k = P_BASE; ; k += P_BASE) {
        if (idx >= input.length) throw new Error('Invalid Punycode input');
        const digit = pCharToDigit(input.charCodeAt(idx++));
        if (digit >= P_BASE) throw new Error('Invalid Punycode character');
        i += digit * w;
        const t = k <= bias ? P_TMIN : k >= bias + P_TMAX ? P_TMAX : k - bias;
        if (digit < t) break;
        w *= (P_BASE - t);
      }
      bias = pAdapt(i - oldi, out.length + 1, oldi === 0);
      n += Math.floor(i / (out.length + 1));
      i %= (out.length + 1);
      out.splice(i++, 0, n);
    }
    return String.fromCodePoint(...out);
  }

  function punycodeEncode(domain) {
    return String(domain).trim().split('.').map(punycodeEncodeLabel).join('.');
  }
  function punycodeDecode(domain) {
    return String(domain).trim().split('.').map(punycodeDecodeLabel).join('.');
  }

  // ---------- 5. Gzip / Deflate (Native CompressionStream API) ----------
  async function readAllStream(stream) {
    const reader = stream.getReader();
    const chunks = [];
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.length;
    }
    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) { out.set(c, offset); offset += c.length; }
    return out;
  }

  async function compressBase64(text, format = 'gzip') {
    if (typeof CompressionStream === 'undefined') throw new Error('CompressionStream API not supported in this browser');
    const cs = new CompressionStream(format);
    const writer = cs.writable.getWriter();
    writer.write(te.encode(String(text)));
    writer.close();
    const bytes = await readAllStream(cs.readable);
    return { base64: bytesToBase64(bytes), compressedBytes: bytes.length, originalBytes: te.encode(String(text)).length };
  }

  async function decompressBase64(b64, format = 'gzip') {
    if (typeof DecompressionStream === 'undefined') throw new Error('DecompressionStream API not supported in this browser');
    const raw = base64ToBytes(b64);
    const ds = new DecompressionStream(format);
    const writer = ds.writable.getWriter();
    writer.write(raw);
    writer.close();
    const bytes = await readAllStream(ds.readable);
    return { text: td.decode(bytes), decompressedBytes: bytes.length, compressedBytes: raw.length };
  }

  return {
    base58Encode, base58Decode, base58DecodeBytes,
    base85Encode, base85Decode,
    bech32Encode, bech32Decode,
    punycodeEncode, punycodeDecode,
    compressBase64, decompressBase64
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = ModernEncodings;
