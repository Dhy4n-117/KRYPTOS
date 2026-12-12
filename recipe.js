// ===== KRYPTOS — Phase 4: CyberChef-Style Recipe Pipeline Engine =====
// Zero dependencies. Chains encodings, ciphers, compression streams, hashes & text utilities with live step traces
// and 100% client-side shareable URL fragments (#recipe=...).
const RecipeEngine = (() => {
  'use strict';

  const getCiphers = () => (typeof CipherEngine !== 'undefined' ? CipherEngine : (typeof require === 'function' ? require('./ciphers.js') : null));
  const getEnc = () => (typeof ModernEncodings !== 'undefined' ? ModernEncodings : (typeof require === 'function' ? require('./encodings.js') : null));
  const getHash = () => (typeof HashEngine !== 'undefined' ? HashEngine : (typeof require === 'function' ? require('./hashing.js') : null));

  const te = new TextEncoder();
  const td = new TextDecoder('utf-8');

  function toB64Url(str) {
    const bytes = te.encode(str);
    let b64;
    if (typeof Buffer !== 'undefined' && typeof btoa === 'undefined') {
      b64 = Buffer.from(bytes).toString('base64');
    } else {
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      b64 = btoa(bin);
    }
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function fromB64Url(b64u) {
    let b64 = b64u.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    if (typeof Buffer !== 'undefined' && typeof atob === 'undefined') {
      return Buffer.from(b64, 'base64').toString('utf8');
    }
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return td.decode(bytes);
  }

  // ---------- Operation Catalog ----------
  const OPERATIONS = [
    // Encodings
    { id: 'base64_enc', name: 'To Base64', cat: 'Encoding', args: [], run: (t) => getCiphers().process('base64', t, '', true) },
    { id: 'base64_dec', name: 'From Base64', cat: 'Encoding', args: [], run: (t) => getCiphers().process('base64', t.trim(), '', false) },
    { id: 'base32_enc', name: 'To Base32', cat: 'Encoding', args: [], run: (t) => getCiphers().process('base32', t, '', true) },
    { id: 'base32_dec', name: 'From Base32', cat: 'Encoding', args: [], run: (t) => getCiphers().process('base32', t.trim(), '', false) },
    { id: 'base58_enc', name: 'To Base58', cat: 'Encoding', args: [], run: (t) => getEnc().base58Encode(t) },
    { id: 'base58_dec', name: 'From Base58', cat: 'Encoding', args: [], run: (t) => getEnc().base58Decode(t.trim()) },
    { id: 'base85_enc', name: 'To Ascii85', cat: 'Encoding', args: [], run: (t) => getEnc().base85Encode(t) },
    { id: 'base85_dec', name: 'From Ascii85', cat: 'Encoding', args: [], run: (t) => getEnc().base85Decode(t.trim()) },
    { id: 'hex_enc', name: 'To Hex', cat: 'Encoding', args: [], run: (t) => getCiphers().toHex(t) },
    { id: 'hex_dec', name: 'From Hex', cat: 'Encoding', args: [], run: (t) => getCiphers().fromHex(t) },
    { id: 'bin_enc', name: 'To Binary', cat: 'Encoding', args: [], run: (t) => getCiphers().toBinary(t) },
    { id: 'bin_dec', name: 'From Binary', cat: 'Encoding', args: [], run: (t) => getCiphers().fromBinary(t) },
    { id: 'url_enc', name: 'URL Encode', cat: 'Encoding', args: [], run: (t) => encodeURIComponent(t) },
    { id: 'url_dec', name: 'URL Decode', cat: 'Encoding', args: [], run: (t) => decodeURIComponent(t) },
    { id: 'html_enc', name: 'HTML Entities Encode', cat: 'Encoding', args: [], run: (t) => getCiphers().htmlEncode(t) },
    { id: 'html_dec', name: 'HTML Entities Decode', cat: 'Encoding', args: [], run: (t) => getCiphers().htmlDecode(t) },
    { id: 'unicode_enc', name: 'Unicode Escape', cat: 'Encoding', args: [], run: (t) => getCiphers().unicodeEncode(t) },
    { id: 'unicode_dec', name: 'Unicode Unescape', cat: 'Encoding', args: [], run: (t) => getCiphers().unicodeDecode(t) },
    { id: 'morse_enc', name: 'To Morse Code', cat: 'Encoding', args: [], run: (t) => getCiphers().morseEncode(t) },
    { id: 'morse_dec', name: 'From Morse Code', cat: 'Encoding', args: [], run: (t) => getCiphers().morseDecode(t) },
    { id: 'bech32_enc', name: 'To Bech32', cat: 'Encoding', args: [{ name: 'hrp', label: 'HRP Prefix', default: 'kryptos' }], run: (t, a) => getEnc().bech32Encode(t, a.hrp || 'kryptos') },
    { id: 'bech32_dec', name: 'From Bech32', cat: 'Encoding', args: [], run: (t) => getEnc().bech32Decode(t.trim()).text },
    { id: 'punycode_enc', name: 'To Punycode', cat: 'Encoding', args: [], run: (t) => getEnc().punycodeEncode(t) },
    { id: 'punycode_dec', name: 'From Punycode', cat: 'Encoding', args: [], run: (t) => getEnc().punycodeDecode(t) },

    // Compression
    { id: 'gzip_enc', name: 'Gzip Compress (Base64)', cat: 'Compression', args: [], run: async (t) => (await getEnc().compressBase64(t, 'gzip')).base64 },
    { id: 'gzip_dec', name: 'Gzip Decompress (Base64)', cat: 'Compression', args: [], run: async (t) => (await getEnc().decompressBase64(t.trim(), 'gzip')).text },
    { id: 'deflate_enc', name: 'Deflate Compress (Base64)', cat: 'Compression', args: [], run: async (t) => (await getEnc().compressBase64(t, 'deflate')).base64 },
    { id: 'deflate_dec', name: 'Deflate Decompress (Base64)', cat: 'Compression', args: [], run: async (t) => (await getEnc().decompressBase64(t.trim(), 'deflate')).text },

    // Ciphers & Bitwise
    { id: 'caesar_enc', name: 'Caesar Shift (+)', cat: 'Cipher', args: [{ name: 'shift', label: 'Shift', default: '13' }], run: (t, a) => getCiphers().caesar(t, parseInt(a.shift, 10) || 0, true) },
    { id: 'caesar_dec', name: 'Caesar Shift (-)', cat: 'Cipher', args: [{ name: 'shift', label: 'Shift', default: '13' }], run: (t, a) => getCiphers().caesar(t, parseInt(a.shift, 10) || 0, false) },
    { id: 'rot13', name: 'ROT13', cat: 'Cipher', args: [], run: (t) => getCiphers().caesar(t, 13, true) },
    { id: 'rot47', name: 'ROT47', cat: 'Cipher', args: [], run: (t) => getCiphers().rot47(t) },
    { id: 'atbash', name: 'Atbash', cat: 'Cipher', args: [], run: (t) => getCiphers().atbash(t) },
    { id: 'vigenere_enc', name: 'Vigenère Encrypt', cat: 'Cipher', args: [{ name: 'key', label: 'Key', default: 'SECRET' }], run: (t, a) => getCiphers().vigenere(t, a.key || 'SECRET', true) },
    { id: 'vigenere_dec', name: 'Vigenère Decrypt', cat: 'Cipher', args: [{ name: 'key', label: 'Key', default: 'SECRET' }], run: (t, a) => getCiphers().vigenere(t, a.key || 'SECRET', false) },
    { id: 'xor', name: 'XOR (Key)', cat: 'Cipher', args: [{ name: 'key', label: 'Key', default: 'KEY' }], run: (t, a) => getCiphers().xorCipher(t, a.key || 'KEY') },
    { id: 'reverse', name: 'Reverse String', cat: 'Cipher', args: [], run: (t) => [...t].reverse().join('') },

    // Hashing
    { id: 'sha256', name: 'SHA-256 Digest', cat: 'Hash', args: [], run: async (t) => (await getHash().hashAll(t)).sha256 },
    { id: 'sha3_256', name: 'SHA3-256 Digest', cat: 'Hash', args: [], run: (t) => getHash().sha3_256(t) },
    { id: 'keccak256', name: 'Keccak-256 Digest', cat: 'Hash', args: [], run: (t) => getHash().keccak256(t) },
    { id: 'md5', name: 'MD5 Digest', cat: 'Hash', args: [], run: (t) => getHash().md5(t) },

    // Text Utilities
    { id: 'trim', name: 'Trim Whitespace', cat: 'Utility', args: [], run: (t) => t.trim() },
    { id: 'strip_ws', name: 'Remove All Whitespace', cat: 'Utility', args: [], run: (t) => t.replace(/\s+/g, '') },
    { id: 'upper', name: 'To Uppercase', cat: 'Utility', args: [], run: (t) => t.toUpperCase() },
    { id: 'lower', name: 'To Lowercase', cat: 'Utility', args: [], run: (t) => t.toLowerCase() },
    { id: 'json_pretty', name: 'Format JSON (Pretty)', cat: 'Utility', args: [], run: (t) => JSON.stringify(JSON.parse(t), null, 2) }
  ];

  const OP_MAP = {};
  for (const op of OPERATIONS) OP_MAP[op.id] = op;

  function getOperation(id) { return OP_MAP[id] || null; }

  // ---------- Execute Recipe Pipeline ----------
  async function execute(input, steps = []) {
    let current = String(input ?? '');
    const trace = [];
    for (let i = 0; i < steps.length; i++) {
      const step = steps[i];
      const op = OP_MAP[step.opId];
      if (!op) {
        trace.push({ stepIndex: i, opId: step.opId, name: step.opId, skipped: false, error: `Unknown operation: ${step.opId}`, output: current, durationMs: 0 });
        return { output: current, trace, error: `Step ${i + 1}: Unknown operation "${step.opId}"` };
      }
      if (step.disabled) {
        trace.push({ stepIndex: i, opId: op.id, name: op.name, skipped: true, error: null, output: current, durationMs: 0 });
        continue;
      }
      const t0 = Date.now();
      try {
        const res = await op.run(current, step.args || {});
        if (typeof res === 'string' && res.startsWith('Error: ')) {
          throw new Error(res.slice(7));
        }
        current = String(res);
        trace.push({
          stepIndex: i,
          opId: op.id,
          name: op.name,
          skipped: false,
          error: null,
          output: current,
          preview: current.slice(0, 140),
          durationMs: Date.now() - t0
        });
      } catch (e) {
        trace.push({
          stepIndex: i,
          opId: op.id,
          name: op.name,
          skipped: false,
          error: e.message || 'Operation failed',
          output: current,
          durationMs: Date.now() - t0
        });
        return { output: current, trace, error: `Step ${i + 1} (${op.name}): ${e.message}` };
      }
    }
    return { output: current, trace, error: null };
  }

  // ---------- Shareable URL Fragment (#recipe=...) ----------
  // Never sent to a server (RFC 3986 §3.5 fragment stays 100% in browser).
  function encodeRecipeHash(steps) {
    const compact = steps.map(s => {
      const o = { o: s.opId };
      if (s.args && Object.keys(s.args).length) o.a = s.args;
      if (s.disabled) o.d = 1;
      return o;
    });
    return '#recipe=' + toB64Url(JSON.stringify(compact));
  }

  function decodeRecipeHash(hashStr) {
    const clean = (hashStr || '').trim();
    const match = clean.match(/#?recipe=([A-Za-z0-9_-]+)/);
    if (!match) return null;
    const arr = JSON.parse(fromB64Url(match[1]));
    if (!Array.isArray(arr)) throw new Error('Invalid recipe fragment');
    return arr
      .filter(item => item && typeof item.o === 'string' && OP_MAP[item.o])
      .map(item => ({ opId: item.o, args: item.a || {}, disabled: Boolean(item.d) }));
  }

  return { OPERATIONS, getOperation, execute, encodeRecipeHash, decodeRecipeHash };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = RecipeEngine;
