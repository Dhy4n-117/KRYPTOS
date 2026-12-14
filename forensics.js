// ===== KRYPTOS — Phase 6: PNG LSB Steganography, Bit-Plane & Binary Forensics Engine =====
// 100% client-side, zero dependencies. Works on RGBA pixel buffers and raw Uint8Array binaries.
const ForensicsEngine = (() => {
  'use strict';

  const getModern = () => (typeof ModernCrypto !== 'undefined' ? ModernCrypto : (typeof require === 'function' ? require('./modern-crypto.js') : null));
  const te = new TextEncoder();
  const td = new TextDecoder('utf-8');

  // ---------- 1. PNG LSB Steganography (RGB channels, Alpha untouched) ----------
  // Frame layout: [4B magic "KSTG"][1B flags: bit0=encrypted][4B uint32be payloadLen][payloadBytes]
  const STEGO_MAGIC = [0x4b, 0x53, 0x54, 0x47]; // "KSTG"

  function maxLsbCapacityBytes(rgbaLength) {
    const pixels = Math.floor(rgbaLength / 4);
    const totalBits = pixels * 3; // 1 LSB per R, G, B channel
    return Math.max(0, Math.floor(totalBits / 8) - 9);
  }

  function embedLSB(rgba, payloadBytes, options = {}) {
    const encrypted = Boolean(options.encrypted);
    const capacity = maxLsbCapacityBytes(rgba.length);
    if (payloadBytes.length > capacity) {
      throw new Error(`Payload too large (${payloadBytes.length} B) for image capacity (${capacity} B)`);
    }
    const frame = new Uint8Array(9 + payloadBytes.length);
    frame.set(STEGO_MAGIC, 0);
    frame[4] = encrypted ? 1 : 0;
    new DataView(frame.buffer).setUint32(5, payloadBytes.length >>> 0, false);
    frame.set(payloadBytes, 9);

    const out = new Uint8ClampedArray(rgba);
    let bitIdx = 0;
    const totalBits = frame.length * 8;
    for (let p = 0; p < out.length && bitIdx < totalBits; p++) {
      if ((p & 3) === 3) continue; // skip Alpha channel to prevent premultiplied-alpha loss
      const bytePos = bitIdx >> 3;
      const bitPos = 7 - (bitIdx & 7);
      const bit = (frame[bytePos] >> bitPos) & 1;
      out[p] = (out[p] & 0xfe) | bit;
      bitIdx++;
    }
    return {
      rgba: out,
      capacityBytes: capacity,
      usedBytes: payloadBytes.length,
      utilizationPct: capacity ? Number(((payloadBytes.length / capacity) * 100).toFixed(2)) : 0
    };
  }

  function extractLSB(rgba) {
    const readBytes = (startBit, count) => {
      const out = new Uint8Array(count);
      let bitIdx = 0;
      const needed = startBit + count * 8;
      let cursor = 0;
      for (let p = 0; p < rgba.length && cursor < needed; p++) {
        if ((p & 3) === 3) continue;
        if (cursor >= startBit) {
          const bit = rgba[p] & 1;
          out[bitIdx >> 3] = (out[bitIdx >> 3] << 1) | bit;
          bitIdx++;
        }
        cursor++;
      }
      if (bitIdx < count * 8) throw new Error('Image too small to contain hidden payload');
      return out;
    };

    const header = readBytes(0, 9);
    for (let i = 0; i < 4; i++) {
      if (header[i] !== STEGO_MAGIC[i]) {
        return { found: false, encrypted: false, payloadBytes: new Uint8Array(0) };
      }
    }
    const encrypted = (header[4] & 1) === 1;
    const len = new DataView(header.buffer).getUint32(5, false);
    const maxCap = maxLsbCapacityBytes(rgba.length);
    if (len > maxCap) throw new Error('Corrupted steganography length header');
    const payloadBytes = readBytes(72, len);
    return { found: true, encrypted, payloadBytes };
  }

  async function embedTextInImageData(rgba, text, passphrase = '') {
    let payloadStr = String(text);
    let encrypted = false;
    if (passphrase) {
      const modern = getModern();
      const res = await modern.encryptText(payloadStr, passphrase, { algo: 'aes-256-gcm', iterations: 100000 });
      payloadStr = res.output;
      encrypted = true;
    }
    const bytes = te.encode(payloadStr);
    const res = embedLSB(rgba, bytes, { encrypted });
    return { ...res, encrypted };
  }

  async function extractTextFromImageData(rgba, passphrase = '') {
    const raw = extractLSB(rgba);
    if (!raw.found) return { found: false, encrypted: false, text: '' };
    const decodedStr = td.decode(raw.payloadBytes);
    if (raw.encrypted) {
      if (!passphrase) {
        return { found: true, encrypted: true, locked: true, text: decodedStr };
      }
      const modern = getModern();
      const dec = await modern.decryptText(decodedStr, passphrase);
      return { found: true, encrypted: true, locked: false, text: dec.output, meta: dec.meta };
    }
    return { found: true, encrypted: false, locked: false, text: decodedStr };
  }

  // ---------- 2. Bit-Plane Visualizer ----------
  function extractBitPlane(rgba, channel = 'all', bit = 0) {
    const shift = Math.max(0, Math.min(7, bit | 0));
    const out = new Uint8ClampedArray(rgba.length);
    for (let i = 0; i < rgba.length; i += 4) {
      const r = ((rgba[i] >> shift) & 1) * 255;
      const g = ((rgba[i + 1] >> shift) & 1) * 255;
      const b = ((rgba[i + 2] >> shift) & 1) * 255;
      if (channel === 'r')      { out[i] = r; out[i + 1] = r; out[i + 2] = r; }
      else if (channel === 'g') { out[i] = g; out[i + 1] = g; out[i + 2] = g; }
      else if (channel === 'b') { out[i] = b; out[i + 1] = b; out[i + 2] = b; }
      else                      { out[i] = r; out[i + 1] = g; out[i + 2] = b; }
      out[i + 3] = 255;
    }
    return out;
  }

  // ---------- 3. Magic-Byte File Signature Detection ----------
  const SIGNATURES = [
    { name: 'KRYPTOS Encrypted File Vault', ext: '.kryptos', bytes: [0x4b, 0x52, 0x59, 0x46] },
    { name: 'OpenSSL Salted__ Ciphertext', ext: '.enc', bytes: [0x53, 0x61, 0x6c, 0x74, 0x65, 0x64, 0x5f, 0x5f] },
    { name: 'PNG Image', ext: '.png', bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
    { name: 'JPEG Image', ext: '.jpg', bytes: [0xff, 0xd8, 0xff] },
    { name: 'GIF Image', ext: '.gif', bytes: [0x47, 0x49, 0x46, 0x38] },
    { name: 'PDF Document', ext: '.pdf', bytes: [0x25, 0x50, 0x44, 0x46, 0x2d] },
    { name: 'ZIP / DOCX / APK Archive', ext: '.zip', bytes: [0x50, 0x4b, 0x03, 0x04] },
    { name: 'Gzip Compressed Data', ext: '.gz', bytes: [0x1f, 0x8b, 0x08] },
    { name: '7-Zip Archive', ext: '.7z', bytes: [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c] },
    { name: 'RAR Archive', ext: '.rar', bytes: [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07] },
    { name: 'ELF Executable (Linux/Unix)', ext: '.elf', bytes: [0x7f, 0x45, 0x4c, 0x46] },
    { name: 'PE / MZ Executable (Windows)', ext: '.exe', bytes: [0x4d, 0x5a] },
    { name: 'WebAssembly Binary (WASM)', ext: '.wasm', bytes: [0x00, 0x61, 0x73, 0x6d] },
    { name: 'SQLite 3 Database', ext: '.sqlite', bytes: [0x53, 0x51, 0x4c, 0x69, 0x74, 0x65, 0x20, 0x66] },
    { name: 'BMP Image', ext: '.bmp', bytes: [0x42, 0x4d] },
    { name: 'OGG Media', ext: '.ogg', bytes: [0x4f, 0x67, 0x67, 0x53] },
    { name: 'MP3 Audio (ID3)', ext: '.mp3', bytes: [0x49, 0x44, 0x33] },
    { name: 'PEM Cryptographic Block', ext: '.pem', bytes: [0x2d, 0x2d, 0x2d, 0x2d, 0x2d, 0x42, 0x45, 0x47, 0x49, 0x4e] }
  ];

  function matchesAt(bytes, offset, sigBytes) {
    if (offset + sigBytes.length > bytes.length) return false;
    for (let i = 0; i < sigBytes.length; i++) {
      if (bytes[offset + i] !== sigBytes[i]) return false;
    }
    return true;
  }

  function detectFileSignatures(bytes, scanLimit = 262144) {
    const primary = [];
    for (const sig of SIGNATURES) {
      if (matchesAt(bytes, 0, sig.bytes)) primary.push({ ...sig, offset: 0 });
    }
    // Scan for embedded / appended signatures (polyglot / binwalk-style)
    const embedded = [];
    const maxScan = Math.min(bytes.length, scanLimit);
    const strongSigs = SIGNATURES.filter(s => s.bytes.length >= 4);
    for (let off = 1; off < maxScan && embedded.length < 12; off++) {
      for (const sig of strongSigs) {
        if (bytes[off] === sig.bytes[0] && matchesAt(bytes, off, sig.bytes)) {
          embedded.push({ name: sig.name, ext: sig.ext, offset: off });
          off += sig.bytes.length - 1;
          break;
        }
      }
    }
    return {
      primary: primary.length ? primary[0] : { name: 'Unknown / Raw Binary or Plaintext', ext: '.bin', offset: 0 },
      embedded
    };
  }

  // ---------- 4. Interactive Hex Dump Formatter ----------
  function formatHexDump(bytes, options = {}) {
    const start = Math.max(0, options.offset || 0);
    const limit = Math.min(bytes.length - start, options.limit || 512);
    const width = options.width || 16;
    const lines = [];
    for (let off = 0; off < limit; off += width) {
      const absOff = start + off;
      const addr = absOff.toString(16).padStart(8, '0');
      const hexParts = [];
      let ascii = '';
      for (let i = 0; i < width; i++) {
        if (off + i < limit) {
          const b = bytes[absOff + i];
          hexParts.push(b.toString(16).padStart(2, '0'));
          ascii += (b >= 32 && b <= 126) ? String.fromCharCode(b) : '.';
        } else {
          hexParts.push('  ');
          ascii += ' ';
        }
      }
      const hexStr = hexParts.slice(0, 8).join(' ') + '  ' + hexParts.slice(8).join(' ');
      lines.push(`${addr}  ${hexStr}  |${ascii}|`);
    }
    return lines.join('\n');
  }

  // ---------- 5. Sliding-Window Shannon Entropy (0..8 bits/byte) ----------
  function shannonEntropy(bytes) {
    if (!bytes.length) return 0;
    const freq = new Uint32Array(256);
    for (let i = 0; i < bytes.length; i++) freq[bytes[i]]++;
    let ent = 0;
    const n = bytes.length;
    for (let i = 0; i < 256; i++) {
      if (freq[i] > 0) {
        const p = freq[i] / n;
        ent -= p * Math.log2(p);
      }
    }
    return Math.round(ent * 1000) / 1000;
  }

  function slidingEntropy(bytes, windowSize = 256, maxPoints = 128) {
    const overall = shannonEntropy(bytes);
    if (!bytes.length) return { overall: 0, windows: [], highEntropyRegions: 0, classification: 'Empty' };
    const win = Math.min(windowSize, Math.max(16, bytes.length));
    const step = Math.max(1, Math.floor((bytes.length - win) / Math.max(1, maxPoints - 1)));
    const windows = [];
    let highEntropyRegions = 0;
    for (let off = 0; off + win <= bytes.length && windows.length < maxPoints; off += step) {
      const e = shannonEntropy(bytes.subarray(off, off + win));
      if (e >= 7.2) highEntropyRegions++;
      windows.push({ offset: off, entropy: e });
    }
    if (!windows.length) windows.push({ offset: 0, entropy: overall });
    let classification = 'Low (Plaintext / Sparse)';
    if (overall >= 7.5) classification = 'Very High (Encrypted / Compressed)';
    else if (overall >= 6.5) classification = 'High (Compiled / Packed)';
    else if (overall >= 4.5) classification = 'Moderate (Structured / Text)';
    return { overall, windows, highEntropyRegions, classification };
  }

  return {
    maxLsbCapacityBytes,
    embedLSB,
    extractLSB,
    embedTextInImageData,
    extractTextFromImageData,
    extractBitPlane,
    detectFileSignatures,
    formatHexDump,
    shannonEntropy,
    slidingEntropy
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = ForensicsEngine;
