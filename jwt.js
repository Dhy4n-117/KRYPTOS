// ===== KRYPTOS — Phase 3: JWT Debugger, Verifier & Weak-Secret Auditor =====
// 100% client-side, zero dependencies. Uses native Web Crypto API (HMAC, RSASSA-PKCS1-v1_5, ECDSA).
const JWTEngine = (() => {
  'use strict';

  const getCrypto = () => {
    if (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.subtle) {
      return globalThis.crypto;
    }
    if (typeof require === 'function') return require('crypto').webcrypto;
    throw new Error('Web Crypto API is not available.');
  };

  const te = new TextEncoder();
  const td = new TextDecoder('utf-8');

  const COMMON_SECRETS = [
    'secret','password','123456','12345678','qwerty','admin','jwt_secret','mysecret','supersecret',
    'changeme','default','test','dev','development','production','key','token','auth','kryptos',
    'your-256-bit-secret','secretkey','secret_key','jwt','my-secret-key','topsecret','letmein',
    'welcome','monkey','dragon','master','hello','world','pass','pass123','admin123','root',
    'toor','1234','12345','0000','1111','abc123','iloveyou','trustno1','sunshine','princess',
    'football','shadow','michael','jennifer','hunter2','correcthorsebatterystaple','s3cr3t',
    'p@ssw0rd','P@ssword1','jwt123','api_secret','app_secret','flask_secret','django-insecure',
    'express','node','react','nextjs','supabase','firebase','demo','example','sample'
  ];

  function bytesToBase64Url(bytes) {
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

  function base64UrlToBytes(b64u) {
    let b64 = b64u.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    if (typeof Buffer !== 'undefined' && typeof atob === 'undefined') {
      return new Uint8Array(Buffer.from(b64, 'base64'));
    }
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function pemToBytes(pem) {
    const clean = pem.replace(/-----BEGIN [^-]+-----/g, '').replace(/-----END [^-]+-----/g, '').replace(/\s+/g, '');
    if (typeof Buffer !== 'undefined' && typeof atob === 'undefined') {
      return new Uint8Array(Buffer.from(clean, 'base64'));
    }
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function decode(token) {
    const clean = (token || '').trim().replace(/^Bearer\s+/i, '');
    const parts = clean.split('.');
    if (parts.length !== 3) throw new Error('Invalid JWT format (expected 3 dot-separated Base64URL segments)');
    let header, payload;
    try { header = JSON.parse(td.decode(base64UrlToBytes(parts[0]))); }
    catch { throw new Error('Invalid JWT header JSON'); }
    try { payload = JSON.parse(td.decode(base64UrlToBytes(parts[1]))); }
    catch { throw new Error('Invalid JWT payload JSON'); }

    const now = Math.floor(Date.now() / 1000);
    const timestamps = {};
    for (const k of ['iat', 'nbf', 'exp']) {
      if (typeof payload[k] === 'number') {
        timestamps[k] = new Date(payload[k] * 1000).toISOString();
      }
    }

    let expiryStatus = { state: 'none', label: 'No exp claim' };
    if (typeof payload.exp === 'number') {
      const diff = payload.exp - now;
      if (diff <= 0) {
        expiryStatus = { state: 'expired', label: `Expired ${formatDuration(-diff)} ago` };
      } else if (typeof payload.nbf === 'number' && payload.nbf > now) {
        expiryStatus = { state: 'not_yet_valid', label: `Not valid for ${formatDuration(payload.nbf - now)}` };
      } else {
        expiryStatus = { state: 'active', label: `Valid (${formatDuration(diff)} remaining)` };
      }
    }

    // Security Audit
    const findings = [];
    const alg = String(header.alg || '');
    if (!alg || alg.toLowerCase() === 'none') {
      findings.push({ severity: 'critical', title: 'alg: none Vulnerability', detail: 'Token uses unsigned "none" algorithm. Servers must strictly reject alg:none tokens.' });
    } else if (/^HS(256|384|512)$/.test(alg)) {
      findings.push({ severity: 'info', title: `Symmetric HMAC (${alg})`, detail: 'Signed with a shared secret. Ensure the secret has >= 256 bits of entropy to resist offline brute-force.' });
    } else if (/^(RS|ES|PS)(256|384|512)$/.test(alg)) {
      findings.push({ severity: 'ok', title: `Asymmetric Signature (${alg})`, detail: 'Public-key signature prevents secret-sharing risks across verifying services.' });
    }
    if (!parts[2]) {
      findings.push({ severity: 'critical', title: 'Missing Signature', detail: 'The 3rd segment (signature) is empty — payload integrity is completely unprotected.' });
    }
    if (typeof payload.exp !== 'number') {
      findings.push({ severity: 'warn', title: 'No Expiration (exp) Claim', detail: 'Token never expires automatically. Always set a short-lived exp timestamp.' });
    } else if (payload.exp - now > 86400 * 30) {
      findings.push({ severity: 'warn', title: 'Long-Lived Token (>30 days)', detail: 'Access tokens should generally expire in minutes or hours, paired with refresh tokens.' });
    }
    if (typeof header.kid === 'string' && /(\.\.|\/|\\|'|"|;|\|)/.test(header.kid)) {
      findings.push({ severity: 'critical', title: 'Suspicious kid Header', detail: `Header kid="${header.kid}" contains path-traversal or injection characters.` });
    }
    if (header.jku || header.x5u) {
      findings.push({ severity: 'warn', title: 'External Key URL (jku/x5u)', detail: 'Token references a remote key URL; verify the server enforces a strict host allowlist.' });
    }
    const sensitiveKeys = Object.keys(payload).filter(k => /(pass|secret|ssn|credit|card|cvv|private)/i.test(k));
    if (sensitiveKeys.length) {
      findings.push({ severity: 'warn', title: 'Sensitive Data in Plaintext Payload', detail: `JWT payloads are Base64URL-encoded, NOT encrypted. Found keys: ${sensitiveKeys.join(', ')}.` });
    }

    return {
      raw: clean,
      signingInput: parts[0] + '.' + parts[1],
      signatureB64Url: parts[2],
      header,
      payload,
      timestamps,
      expiryStatus,
      findings
    };
  }

  function formatDuration(sec) {
    if (sec < 60) return `${sec}s`;
    if (sec < 3600) return `${Math.floor(sec / 60)}m`;
    if (sec < 86400) return `${Math.floor(sec / 3600)}h`;
    return `${Math.floor(sec / 86400)}d`;
  }

  async function signHS(payloadObj, secret, alg = 'HS256', extraHeader = {}) {
    const hashMap = { HS256: 'SHA-256', HS384: 'SHA-384', HS512: 'SHA-512' };
    const hash = hashMap[alg];
    if (!hash) throw new Error(`Unsupported HMAC JWT alg: ${alg}`);
    const header = { alg, typ: 'JWT', ...extraHeader };
    const hB64 = bytesToBase64Url(te.encode(JSON.stringify(header)));
    const pB64 = bytesToBase64Url(te.encode(JSON.stringify(payloadObj)));
    const signingInput = `${hB64}.${pB64}`;
    const subtle = getCrypto().subtle;
    const key = await subtle.importKey('raw', te.encode(secret), { name: 'HMAC', hash }, false, ['sign']);
    const sig = new Uint8Array(await subtle.sign('HMAC', key, te.encode(signingInput)));
    return `${signingInput}.${bytesToBase64Url(sig)}`;
  }

  async function verify(token, keyOrSecret) {
    const decoded = decode(token);
    const alg = decoded.header.alg;
    if (!alg || alg.toLowerCase() === 'none') {
      return { valid: false, alg: alg || 'none', reason: 'Unsigned token (alg: none) cannot be cryptographically verified' };
    }
    if (!decoded.signatureB64Url) {
      return { valid: false, alg, reason: 'Signature segment is empty' };
    }
    if (!keyOrSecret) throw new Error('Secret or public key is required to verify signature');

    const subtle = getCrypto().subtle;
    const sigBytes = base64UrlToBytes(decoded.signatureB64Url);
    const dataBytes = te.encode(decoded.signingInput);

    // HMAC (HS256 / HS384 / HS512)
    const hsMap = { HS256: 'SHA-256', HS384: 'SHA-384', HS512: 'SHA-512' };
    if (hsMap[alg]) {
      const key = await subtle.importKey('raw', te.encode(keyOrSecret), { name: 'HMAC', hash: hsMap[alg] }, false, ['verify']);
      const valid = await subtle.verify('HMAC', key, sigBytes, dataBytes);
      return { valid, alg, reason: valid ? 'HMAC signature verified' : 'HMAC signature mismatch' };
    }

    // RSA PKCS#1 v1.5 (RS256 / RS384 / RS512)
    const rsMap = { RS256: 'SHA-256', RS384: 'SHA-384', RS512: 'SHA-512' };
    if (rsMap[alg]) {
      const trimmed = keyOrSecret.trim();
      const imp = { name: 'RSASSA-PKCS1-v1_5', hash: rsMap[alg] };
      const key = trimmed.startsWith('{')
        ? await subtle.importKey('jwk', JSON.parse(trimmed), imp, false, ['verify'])
        : await subtle.importKey('spki', pemToBytes(trimmed), imp, false, ['verify']);
      const valid = await subtle.verify('RSASSA-PKCS1-v1_5', key, sigBytes, dataBytes);
      return { valid, alg, reason: valid ? 'RSA signature verified' : 'RSA signature mismatch' };
    }

    // ECDSA (ES256 / ES384)
    const esMap = {
      ES256: { curve: 'P-256', hash: 'SHA-256' },
      ES384: { curve: 'P-384', hash: 'SHA-384' }
    };
    if (esMap[alg]) {
      const trimmed = keyOrSecret.trim();
      const imp = { name: 'ECDSA', namedCurve: esMap[alg].curve };
      const key = trimmed.startsWith('{')
        ? await subtle.importKey('jwk', JSON.parse(trimmed), imp, false, ['verify'])
        : await subtle.importKey('spki', pemToBytes(trimmed), imp, false, ['verify']);
      const valid = await subtle.verify({ name: 'ECDSA', hash: esMap[alg].hash }, key, sigBytes, dataBytes);
      return { valid, alg, reason: valid ? 'ECDSA signature verified' : 'ECDSA signature mismatch' };
    }

    throw new Error(`Unsupported JWT verification algorithm: ${alg}`);
  }

  async function crackWeakSecret(token, customWords = null, progressCallback = null) {
    const decoded = decode(token);
    const hsMap = { HS256: 'SHA-256', HS384: 'SHA-384', HS512: 'SHA-512' };
    const hash = hsMap[decoded.header.alg];
    if (!hash) throw new Error(`Weak-secret audit only applies to HMAC tokens (HS256/384/512), got ${decoded.header.alg}`);

    const list = (customWords && customWords.length) ? customWords : COMMON_SECRETS;
    const subtle = getCrypto().subtle;
    const sigBytes = base64UrlToBytes(decoded.signatureB64Url);
    const dataBytes = te.encode(decoded.signingInput);
    const start = Date.now();

    for (let i = 0; i < list.length; i++) {
      const secret = list[i];
      const key = await subtle.importKey('raw', te.encode(secret), { name: 'HMAC', hash }, false, ['verify']);
      const ok = await subtle.verify('HMAC', key, sigBytes, dataBytes);
      if (ok) {
        if (progressCallback) progressCallback(100, i + 1, list.length);
        return { found: true, secret, tested: i + 1, total: list.length, elapsedMs: Date.now() - start };
      }
      if (i % 20 === 19) {
        if (progressCallback) progressCallback(Math.round(((i + 1) / list.length) * 100), i + 1, list.length);
        await new Promise(r => setTimeout(r, 0));
      }
    }
    if (progressCallback) progressCallback(100, list.length, list.length);
    return { found: false, secret: null, tested: list.length, total: list.length, elapsedMs: Date.now() - start };
  }

  return { COMMON_SECRETS, decode, signHS, verify, crackWeakSecret, bytesToBase64Url, base64UrlToBytes };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = JWTEngine;
