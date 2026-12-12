// ===== KRYPTOS — Phase 4: Recursive "Magic" Auto-Unwrapper (BFS) =====
// Automatically peels multi-layer encodings (e.g. Base64 -> Hex -> Gzip -> URL -> ROT13 -> Plaintext/JSON).
// Zero dependencies; works in both browser and Node.js.
const MagicEngine = (() => {
  'use strict';

  const getCiphers = () => (typeof CipherEngine !== 'undefined' ? CipherEngine : (typeof require === 'function' ? require('./ciphers.js') : null));
  const getEnc = () => (typeof ModernEncodings !== 'undefined' ? ModernEncodings : (typeof require === 'function' ? require('./encodings.js') : null));
  const getAnalysis = () => (typeof AnalysisEngine !== 'undefined' ? AnalysisEngine : (typeof require === 'function' ? require('./analysis.js') : null));

  const COMMON_WORDS = ['THE','AND','FOR','ARE','BUT','NOT','YOU','WITH','THIS','THAT','FROM','HAVE','HELLO','WORLD','SECRET','FLAG','KRYPTOS','ADMIN','USER','TOKEN','KEY','DATA','HTTP','HTTPS','JSON','TRUE','FALSE','MESSAGE','ATTACK','CIPHER','PASSWORD'];

  function isMostlyPrintable(str) {
    if (!str || !str.length) return false;
    let ok = 0;
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      if ((c >= 32 && c <= 126) || c === 9 || c === 10 || c === 13 || c > 160) ok++;
    }
    return (ok / str.length) >= 0.92;
  }

  function detectFormat(text) {
    const t = text.trim();
    if ((t.startsWith('{') && t.endsWith('}')) || (t.startsWith('[') && t.endsWith(']'))) {
      try { JSON.parse(t); return 'JSON'; } catch {}
    }
    if (/^https?:\/\/\S+$/i.test(t)) return 'URL';
    if (/^eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$/.test(t)) return 'JWT';
    if (/\b(flag|ctf|kryptos)\{[^}]+\}/i.test(t)) return 'Flag / Secret';
    return 'Plaintext';
  }

  function scoreCandidate(text) {
    if (!isMostlyPrintable(text)) return -100;
    const analysis = getAnalysis();
    let score = analysis ? analysis.scoreEnglish(text) : 0;
    const upper = text.toUpperCase();
    for (const w of COMMON_WORDS) {
      if (upper.includes(w)) score += 6;
    }
    const fmt = detectFormat(text);
    if (fmt === 'JSON') score += 55;
    else if (fmt === 'URL') score += 45;
    else if (fmt === 'JWT') score += 40;
    else if (fmt === 'Flag / Secret') score += 60;
    // Penalize strings that still look like pure hex or base64 blobs
    const trimmed = text.trim();
    if (/^[0-9a-fA-F\s]{16,}$/.test(trimmed)) score -= 25;
    if (/^[A-Za-z0-9+/]{24,}={0,2}$/.test(trimmed) && !trimmed.includes(' ')) score -= 18;
    return Math.round(score * 100) / 100;
  }

  async function expandState(text) {
    const ciphers = getCiphers();
    const enc = getEnc();
    const next = [];
    const trimmed = text.trim();
    if (!trimmed) return next;

    const pushIfValid = (opId, name, out, args = {}) => {
      if (typeof out !== 'string' || !out || out === text || out === trimmed) return;
      if (out.startsWith('Error: ')) return;
      if (isMostlyPrintable(out)) next.push({ opId, name, args, output: out });
    };

    // 1. Gzip Base64 (magic H4sI)
    if (enc && trimmed.startsWith('H4sI') && /^[A-Za-z0-9+/=\s]+$/.test(trimmed)) {
      try {
        const res = await enc.decompressBase64(trimmed, 'gzip');
        pushIfValid('gzip_dec', 'Gzip Decompress', res.text);
      } catch {}
    }

    // 2. Hexadecimal
    if (ciphers && /^([0-9a-fA-F]{2}\s*){3,}$/.test(trimmed)) {
      try { pushIfValid('hex_dec', 'From Hex', ciphers.fromHex(trimmed)); } catch {}
    }

    // 3. Binary (8-bit)
    if (ciphers && /^([01]{8}\s*){2,}$/.test(trimmed)) {
      try { pushIfValid('bin_dec', 'From Binary', ciphers.fromBinary(trimmed)); } catch {}
    }

    // 4. URL Encoding
    if (/%[0-9A-Fa-f]{2}/.test(trimmed)) {
      try { pushIfValid('url_dec', 'URL Decode', decodeURIComponent(trimmed)); } catch {}
    }

    // 5. Unicode Escape
    if (ciphers && /\\u[0-9a-fA-F]{4}/.test(trimmed)) {
      try { pushIfValid('unicode_dec', 'Unicode Unescape', ciphers.unicodeDecode(trimmed)); } catch {}
    }

    // 6. HTML Entities
    if (ciphers && /&(#\d+|#x[0-9a-fA-F]+|[a-zA-Z]+);/.test(trimmed)) {
      try { pushIfValid('html_dec', 'HTML Decode', ciphers.htmlDecode(trimmed)); } catch {}
    }

    // 7. Base64
    if (ciphers && /^[A-Za-z0-9+/]+={0,2}$/.test(trimmed) && trimmed.length >= 4 && trimmed.length % 4 === 0) {
      try {
        const out = ciphers.process('base64', trimmed, '', false);
        pushIfValid('base64_dec', 'From Base64', out);
      } catch {}
    }

    // 8. Base32
    if (ciphers && /^[A-Z2-7]+={0,6}$/.test(trimmed.toUpperCase()) && trimmed.length >= 8 && trimmed.length % 8 === 0) {
      try { pushIfValid('base32_dec', 'From Base32', ciphers.base32Decode(trimmed)); } catch {}
    }

    // 9. Bech32
    if (enc && /^[a-z0-9]{1,32}1[qpzry9x8gf2tvdw0s3jn54khce6mua7l]{6,}$/i.test(trimmed)) {
      try { pushIfValid('bech32_dec', 'From Bech32', enc.bech32Decode(trimmed).text); } catch {}
    }

    // 10. Punycode
    if (enc && /(^|\.)xn--/i.test(trimmed)) {
      try { pushIfValid('punycode_dec', 'From Punycode', enc.punycodeDecode(trimmed)); } catch {}
    }

    // 11. Morse Code
    if (ciphers && /^[.\-/ ]+$/.test(trimmed) && (trimmed.includes('.') || trimmed.includes('-'))) {
      try { pushIfValid('morse_dec', 'From Morse Code', ciphers.morseDecode(trimmed)); } catch {}
    }

    // 12. Base58 (only if no spaces & not pure hex/base64 match that already decoded well)
    if (enc && /^[1-9A-HJ-NP-Za-km-z]{6,}$/.test(trimmed)) {
      try {
        const out = enc.base58Decode(trimmed);
        if (out.length >= 3 && /^[\x20-\x7E\n\r\t]+$/.test(out)) {
          pushIfValid('base58_dec', 'From Base58', out);
        }
      } catch {}
    }

    // 13. Reverse (when reversed looks like a known format, valid Base64/Hex, or better English)
    const rev = [...trimmed].reverse().join('');
    if (rev !== trimmed) {
      const revLooksEncoded =
        rev.startsWith('H4sI') || rev.startsWith('eyJ') || rev.startsWith('KRYPTOS1:') ||
        /^https?:\/\//i.test(rev) ||
        (/^={1,2}/.test(trimmed) && /^[A-Za-z0-9+/]+={1,2}$/.test(rev)) ||
        (ciphers && /^[A-Za-z0-9+/]+={0,2}$/.test(rev) && rev.length >= 8 && rev.length % 4 === 0 && (() => {
          try { const d = ciphers.process('base64', rev, '', false); return d && !d.startsWith('Error: ') && isMostlyPrintable(d); } catch { return false; }
        })());
      if (revLooksEncoded || scoreCandidate(rev) > scoreCandidate(trimmed) + 12) {
        pushIfValid('reverse', 'Reverse String', rev);
      }
    }

    // 14. ROT13 (when letters present and ROT13 improves score or unlocks encoding)
    if (ciphers && /[A-Za-z]{4,}/.test(trimmed)) {
      const r13 = ciphers.caesar(trimmed, 13, true);
      if (scoreCandidate(r13) > scoreCandidate(trimmed) + 10 || r13.startsWith('H4sI') || r13.startsWith('eyJ')) {
        pushIfValid('rot13', 'ROT13', r13);
      }
    }

    return next;
  }

  /**
   * Breadth-First Search over decoders to peel multi-layer encodings automatically.
   */
  async function unwrap(input, options = {}) {
    const maxDepth = options.maxDepth || 6;
    const maxStates = options.maxStates || 120;
    const startText = String(input ?? '').trim();
    if (!startText) return [];

    const visited = new Set([startText]);
    const queue = [{ text: startText, path: [], depth: 0 }];
    const candidates = [];
    let explored = 0;

    while (queue.length > 0 && explored < maxStates) {
      const curr = queue.shift();
      explored++;
      if (curr.depth >= maxDepth) continue;

      const children = await expandState(curr.text);
      for (const ch of children) {
        if (visited.has(ch.output)) continue;
        visited.add(ch.output);
        const newPath = [...curr.path, { opId: ch.opId, name: ch.name, args: ch.args }];
        const score = scoreCandidate(ch.output);
        const detectedFormat = detectFormat(ch.output);
        candidates.push({
          output: ch.output,
          path: newPath,
          depth: curr.depth + 1,
          score,
          detectedFormat
        });
        queue.push({ text: ch.output, path: newPath, depth: curr.depth + 1 });
      }
    }

    // Rank by score descending, preferring deeper decoded layers when scores are close
    candidates.sort((a, b) => (b.score + b.depth * 2) - (a.score + a.depth * 2));
    return candidates.slice(0, options.limit || 8);
  }

  return { unwrap, scoreCandidate, detectFormat };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = MagicEngine;
