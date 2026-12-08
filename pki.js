// ===== KRYPTOS — Phase 2: Asymmetric Cryptography, Signatures, X.509 & SSH Engine =====
// 100% client-side, zero dependencies. Uses native Web Crypto API + pure-JS ASN.1/DER & SSH wire parser.
const PKIEngine = (() => {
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

  // ---------- Byte / PEM / Base64 Helpers ----------
  function bytesToHex(bytes, sep = '') {
    const parts = [];
    for (let i = 0; i < bytes.length; i++) parts.push(bytes[i].toString(16).padStart(2, '0'));
    return parts.join(sep);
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

  function toPem(bytes, label) {
    const b64 = bytesToBase64(bytes);
    const lines = b64.match(/.{1,64}/g) || [];
    return `-----BEGIN ${label}-----\n${lines.join('\n')}\n-----END ${label}-----`;
  }

  function pemToBytes(pem) {
    const clean = pem.replace(/-----BEGIN [^-]+-----/g, '')
                     .replace(/-----END [^-]+-----/g, '')
                     .replace(/\s+/g, '');
    if (!clean) throw new Error('Empty PEM / Base64 input');
    return base64ToBytes(clean);
  }

  async function shaDigest(algo, bytes) {
    const buf = await getCrypto().subtle.digest(algo, bytes);
    return new Uint8Array(buf);
  }

  // Pure-JS MD5 on Uint8Array for SSH legacy MD5 fingerprint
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

  // ---------- Algorithm Profiles ----------
  const ALGOS = {
    'rsa-oaep-2048': {
      name: 'RSA-OAEP (2048-bit, SHA-256)',
      kind: 'encrypt',
      gen: { name: 'RSA-OAEP', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      imp: { name: 'RSA-OAEP', hash: 'SHA-256' },
      usages: ['encrypt', 'decrypt']
    },
    'rsa-oaep-4096': {
      name: 'RSA-OAEP (4096-bit, SHA-256)',
      kind: 'encrypt',
      gen: { name: 'RSA-OAEP', modulusLength: 4096, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      imp: { name: 'RSA-OAEP', hash: 'SHA-256' },
      usages: ['encrypt', 'decrypt']
    },
    'rsa-pss-2048': {
      name: 'RSA-PSS (2048-bit, SHA-256)',
      kind: 'sign',
      gen: { name: 'RSA-PSS', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      imp: { name: 'RSA-PSS', hash: 'SHA-256' },
      signParams: { name: 'RSA-PSS', saltLength: 32 },
      usages: ['sign', 'verify']
    },
    'ecdsa-p256': {
      name: 'ECDSA (P-256, SHA-256)',
      kind: 'sign',
      gen: { name: 'ECDSA', namedCurve: 'P-256' },
      imp: { name: 'ECDSA', namedCurve: 'P-256' },
      signParams: { name: 'ECDSA', hash: 'SHA-256' },
      usages: ['sign', 'verify']
    },
    'ecdsa-p384': {
      name: 'ECDSA (P-384, SHA-384)',
      kind: 'sign',
      gen: { name: 'ECDSA', namedCurve: 'P-384' },
      imp: { name: 'ECDSA', namedCurve: 'P-384' },
      signParams: { name: 'ECDSA', hash: 'SHA-384' },
      usages: ['sign', 'verify']
    },
    'ed25519': {
      name: 'Ed25519 (Edwards Curve)',
      kind: 'sign',
      gen: { name: 'Ed25519' },
      imp: { name: 'Ed25519' },
      signParams: { name: 'Ed25519' },
      usages: ['sign', 'verify']
    },
    'ecdh-p256': {
      name: 'ECDH (P-256 Key Agreement)',
      kind: 'derive',
      gen: { name: 'ECDH', namedCurve: 'P-256' },
      imp: { name: 'ECDH', namedCurve: 'P-256' },
      bits: 256,
      usages: ['deriveBits']
    },
    'ecdh-p384': {
      name: 'ECDH (P-384 Key Agreement)',
      kind: 'derive',
      gen: { name: 'ECDH', namedCurve: 'P-384' },
      imp: { name: 'ECDH', namedCurve: 'P-384' },
      bits: 384,
      usages: ['deriveBits']
    },
    'x25519': {
      name: 'X25519 (Curve25519 Key Agreement)',
      kind: 'derive',
      gen: { name: 'X25519' },
      imp: { name: 'X25519' },
      bits: 256,
      usages: ['deriveBits']
    }
  };

  // ---------- Keypair Generation & Import ----------
  async function generateKeyPair(algoId) {
    const spec = ALGOS[algoId];
    if (!spec) throw new Error(`Unsupported algorithm: ${algoId}`);
    const subtle = getCrypto().subtle;
    const kp = await subtle.generateKey(spec.gen, true, spec.usages);
    const spki = new Uint8Array(await subtle.exportKey('spki', kp.publicKey));
    const pkcs8 = new Uint8Array(await subtle.exportKey('pkcs8', kp.privateKey));
    const publicJwk = await subtle.exportKey('jwk', kp.publicKey);
    const privateJwk = await subtle.exportKey('jwk', kp.privateKey);
    const fpBytes = await shaDigest('SHA-256', spki);

    return {
      algo: algoId,
      algoName: spec.name,
      kind: spec.kind,
      publicPem: toPem(spki, 'PUBLIC KEY'),
      privatePem: toPem(pkcs8, 'PRIVATE KEY'),
      publicJwk: JSON.stringify(publicJwk, null, 2),
      privateJwk: JSON.stringify(privateJwk, null, 2),
      fingerprintSha256: bytesToHex(fpBytes, ':').toUpperCase()
    };
  }

  async function importKey(keyInput, algoId, isPrivate) {
    const spec = ALGOS[algoId];
    if (!spec) throw new Error(`Unsupported algorithm: ${algoId}`);
    const subtle = getCrypto().subtle;
    const trimmed = (keyInput || '').trim();
    if (!trimmed) throw new Error(isPrivate ? 'Private key is required' : 'Public key is required');

    let usages = [];
    if (spec.kind === 'encrypt') usages = isPrivate ? ['decrypt'] : ['encrypt'];
    else if (spec.kind === 'sign') usages = isPrivate ? ['sign'] : ['verify'];
    else if (spec.kind === 'derive') usages = isPrivate ? ['deriveBits'] : [];

    if (trimmed.startsWith('{')) {
      const jwk = JSON.parse(trimmed);
      return subtle.importKey('jwk', jwk, spec.imp, true, usages);
    }
    const der = pemToBytes(trimmed);
    const format = isPrivate ? 'pkcs8' : 'spki';
    return subtle.importKey(format, der, spec.imp, true, usages);
  }

  // ---------- RSA-OAEP Encrypt / Decrypt ----------
  async function rsaEncrypt(plaintext, publicKeyInput, algoId = 'rsa-oaep-2048') {
    const pubKey = await importKey(publicKeyInput, algoId, false);
    const ct = await getCrypto().subtle.encrypt({ name: 'RSA-OAEP' }, pubKey, te.encode(plaintext));
    return bytesToBase64(new Uint8Array(ct));
  }

  async function rsaDecrypt(ciphertextB64, privateKeyInput, algoId = 'rsa-oaep-2048') {
    const privKey = await importKey(privateKeyInput, algoId, true);
    try {
      const pt = await getCrypto().subtle.decrypt({ name: 'RSA-OAEP' }, privKey, base64ToBytes(ciphertextB64));
      return td.decode(new Uint8Array(pt));
    } catch {
      throw new Error('RSA-OAEP decryption failed: wrong private key or corrupted ciphertext');
    }
  }

  // ---------- Digital Signatures (RSA-PSS, ECDSA, Ed25519) ----------
  async function signMessage(message, privateKeyInput, algoId = 'ed25519') {
    const spec = ALGOS[algoId];
    if (!spec || spec.kind !== 'sign') throw new Error(`Algorithm ${algoId} does not support signing`);
    const privKey = await importKey(privateKeyInput, algoId, true);
    const sig = await getCrypto().subtle.sign(spec.signParams, privKey, te.encode(message));
    return bytesToBase64(new Uint8Array(sig));
  }

  async function verifyMessage(message, signatureB64, publicKeyInput, algoId = 'ed25519') {
    const spec = ALGOS[algoId];
    if (!spec || spec.kind !== 'sign') throw new Error(`Algorithm ${algoId} does not support verification`);
    const pubKey = await importKey(publicKeyInput, algoId, false);
    const valid = await getCrypto().subtle.verify(
      spec.signParams,
      pubKey,
      base64ToBytes(signatureB64),
      te.encode(message)
    );
    return { valid, algo: spec.name };
  }

  // ---------- Key Agreement (ECDH P-256 / P-384 & X25519) ----------
  async function deriveSharedSecret(myPrivateKeyInput, peerPublicKeyInput, algoId = 'x25519', info = 'KRYPTOS-SESSION-v1') {
    const spec = ALGOS[algoId];
    if (!spec || spec.kind !== 'derive') throw new Error(`Algorithm ${algoId} does not support key agreement`);
    const subtle = getCrypto().subtle;
    const privKey = await importKey(myPrivateKeyInput, algoId, true);
    const pubKey = await importKey(peerPublicKeyInput, algoId, false);
    const deriveAlgo = algoId === 'x25519'
      ? { name: 'X25519', public: pubKey }
      : { name: 'ECDH', public: pubKey };
    const rawBits = await subtle.deriveBits(deriveAlgo, privKey, spec.bits);
    const rawSecret = new Uint8Array(rawBits);

    // Derive a clean 256-bit AES/ChaCha session key via HKDF-SHA256
    const hkdfKey = await subtle.importKey('raw', rawSecret, 'HKDF', false, ['deriveBits']);
    const sessionBits = await subtle.deriveBits(
      { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: te.encode(info) },
      hkdfKey,
      256
    );
    return {
      algo: spec.name,
      bits: spec.bits,
      rawSecretHex: bytesToHex(rawSecret),
      hkdfSessionKeyHex: bytesToHex(new Uint8Array(sessionBits))
    };
  }

  // ---------- Pure-JS ASN.1 DER Parser & X.509 Certificate Inspector ----------
  const OIDS = {
    '2.5.4.3': 'CN', '2.5.4.6': 'C', '2.5.4.7': 'L', '2.5.4.8': 'ST',
    '2.5.4.10': 'O', '2.5.4.11': 'OU', '1.2.840.113549.1.9.1': 'emailAddress',
    '1.2.840.113549.1.1.1': 'RSA', '1.2.840.113549.1.1.5': 'SHA1-RSA',
    '1.2.840.113549.1.1.11': 'SHA256-RSA', '1.2.840.113549.1.1.12': 'SHA384-RSA',
    '1.2.840.113549.1.1.13': 'SHA512-RSA', '1.2.840.113549.1.1.10': 'RSA-PSS',
    '1.2.840.10045.2.1': 'EC', '1.2.840.10045.3.1.7': 'P-256 (prime256v1)',
    '1.3.132.0.34': 'P-384 (secp384r1)', '1.3.132.0.35': 'P-521 (secp521r1)',
    '1.2.840.10045.4.3.2': 'ECDSA-SHA256', '1.2.840.10045.4.3.3': 'ECDSA-SHA384',
    '1.2.840.10045.4.3.4': 'ECDSA-SHA512',
    '1.3.101.112': 'Ed25519', '1.3.101.110': 'X25519',
    '2.5.29.17': 'subjectAltName', '2.5.29.19': 'basicConstraints', '2.5.29.15': 'keyUsage'
  };

  function decodeOid(bytes) {
    if (!bytes.length) return '';
    const first = bytes[0];
    const parts = [Math.floor(first / 40), first % 40];
    let val = 0;
    for (let i = 1; i < bytes.length; i++) {
      val = (val << 7) | (bytes[i] & 0x7f);
      if ((bytes[i] & 0x80) === 0) { parts.push(val); val = 0; }
    }
    return parts.join('.');
  }

  function parseAsn1(bytes, offset = 0, end = bytes.length) {
    if (offset >= end) throw new Error('Unexpected end of ASN.1 DER data');
    const start = offset;
    const tag = bytes[offset++];
    const constructed = (tag & 0x20) !== 0;
    const tagClass = tag >> 6;
    const tagNum = tag & 0x1f;

    let len = bytes[offset++];
    if (len & 0x80) {
      const count = len & 0x7f;
      if (count === 0 || count > 4) throw new Error('Unsupported ASN.1 length encoding');
      len = 0;
      for (let i = 0; i < count; i++) len = (len << 8) | bytes[offset++];
    }
    const contentStart = offset;
    const contentEnd = offset + len;
    if (contentEnd > end) throw new Error('ASN.1 element exceeds buffer bounds');
    const content = bytes.subarray(contentStart, contentEnd);
    const node = { tag, tagClass, tagNum, constructed, start, end: contentEnd, content, children: [] };
    if (constructed) {
      let cur = contentStart;
      while (cur < contentEnd) {
        const child = parseAsn1(bytes, cur, contentEnd);
        node.children.push(child);
        cur = child.end;
      }
    }
    return node;
  }

  function parseAsn1Time(node) {
    const s = td.decode(node.content);
    if (node.tag === 0x17) { // UTCTime YYMMDDHHMMSSZ
      const yy = parseInt(s.slice(0, 2), 10);
      const year = yy >= 50 ? 1900 + yy : 2000 + yy;
      return new Date(Date.UTC(year, parseInt(s.slice(2, 4), 10) - 1, parseInt(s.slice(4, 6), 10),
        parseInt(s.slice(6, 8), 10), parseInt(s.slice(8, 10), 10), parseInt(s.slice(10, 12), 10)));
    }
    // GeneralizedTime YYYYMMDDHHMMSSZ
    return new Date(Date.UTC(parseInt(s.slice(0, 4), 10), parseInt(s.slice(4, 6), 10) - 1,
      parseInt(s.slice(6, 8), 10), parseInt(s.slice(8, 10), 10), parseInt(s.slice(10, 12), 10), parseInt(s.slice(12, 14), 10)));
  }

  function parseDistinguishedName(seqNode) {
    const fields = [];
    for (const rdn of seqNode.children) {
      for (const atv of rdn.children) {
        if (atv.children.length >= 2) {
          const oid = decodeOid(atv.children[0].content);
          const name = OIDS[oid] || oid;
          const val = td.decode(atv.children[1].content);
          fields.push(`${name}=${val}`);
        }
      }
    }
    return fields.join(', ');
  }

  async function inspectCertificate(pemOrBase64) {
    const der = pemToBytes(pemOrBase64);
    const root = parseAsn1(der);
    if (root.tag !== 0x30 || root.children.length < 3) {
      throw new Error('Not a valid X.509 certificate (expected outer SEQUENCE)');
    }
    const tbs = root.children[0];
    const sigAlgSeq = root.children[1];
    let idx = 0;

    // Optional explicit [0] version
    let version = 1;
    if (tbs.children[idx].tagClass === 2 && tbs.children[idx].tagNum === 0) {
      version = tbs.children[idx].children[0].content[0] + 1;
      idx++;
    }
    const serialNode = tbs.children[idx++];
    const serialHex = bytesToHex(serialNode.content, ':').toUpperCase();
    idx++; // skip tbs signature algorithm (use outer sigAlgSeq)
    const issuer = parseDistinguishedName(tbs.children[idx++]);
    const validityNode = tbs.children[idx++];
    const notBefore = parseAsn1Time(validityNode.children[0]);
    const notAfter = parseAsn1Time(validityNode.children[1]);
    const subject = parseDistinguishedName(tbs.children[idx++]);
    const spkiNode = tbs.children[idx++];

    // Public key details
    const pkAlgSeq = spkiNode.children[0];
    const pkOid = decodeOid(pkAlgSeq.children[0].content);
    const pkParamOid = pkAlgSeq.children[1] && pkAlgSeq.children[1].tag === 0x06 ? decodeOid(pkAlgSeq.children[1].content) : null;
    let publicKeyAlgo = OIDS[pkOid] || pkOid;
    let keyBits = null;
    const pkBitStr = spkiNode.children[1].content.subarray(1); // skip unused-bits byte
    if (pkOid === '1.2.840.113549.1.1.1') {
      try {
        const rsaSeq = parseAsn1(pkBitStr);
        let mod = rsaSeq.children[0].content;
        if (mod[0] === 0) mod = mod.subarray(1);
        keyBits = mod.length * 8;
      } catch { /* ignore */ }
    } else if (pkParamOid) {
      publicKeyAlgo += ` (${OIDS[pkParamOid] || pkParamOid})`;
      if (pkParamOid === '1.2.840.10045.3.1.7') keyBits = 256;
      else if (pkParamOid === '1.3.132.0.34') keyBits = 384;
      else if (pkParamOid === '1.3.132.0.35') keyBits = 521;
    } else if (pkOid === '1.3.101.112') {
      keyBits = 256;
    }

    // Parse X.509 v3 Extensions ([3]) for SANs & BasicConstraints
    const sans = [];
    let isCA = false;
    for (let i = idx; i < tbs.children.length; i++) {
      const n = tbs.children[i];
      if (n.tagClass === 2 && n.tagNum === 3 && n.children[0]) {
        for (const ext of n.children[0].children) {
          const extOid = decodeOid(ext.children[0].content);
          const octNode = ext.children[ext.children.length - 1];
          if (extOid === '2.5.29.17') { // subjectAltName
            try {
              const sanSeq = parseAsn1(octNode.content);
              for (const gn of sanSeq.children) {
                if (gn.tagNum === 2) sans.push('DNS:' + td.decode(gn.content));
                else if (gn.tagNum === 7 && gn.content.length === 4) sans.push('IP:' + Array.from(gn.content).join('.'));
              }
            } catch { /* ignore */ }
          } else if (extOid === '2.5.29.19') { // basicConstraints
            try {
              const bcSeq = parseAsn1(octNode.content);
              if (bcSeq.children[0] && bcSeq.children[0].tag === 0x01 && bcSeq.children[0].content[0] !== 0) {
                isCA = true;
              }
            } catch { /* ignore */ }
          }
        }
      }
    }

    const sigOid = decodeOid(sigAlgSeq.children[0].content);
    const sha256 = await shaDigest('SHA-256', der);
    const sha1 = await shaDigest('SHA-1', der);
    const now = Date.now();
    const daysRemaining = Math.floor((notAfter.getTime() - now) / 86400000);

    return {
      version: `v${version}`,
      serialNumber: serialHex,
      signatureAlgorithm: OIDS[sigOid] || sigOid,
      issuer,
      subject,
      notBefore: notBefore.toISOString(),
      notAfter: notAfter.toISOString(),
      isExpired: now > notAfter.getTime(),
      isNotYetValid: now < notBefore.getTime(),
      daysRemaining,
      publicKeyAlgorithm: publicKeyAlgo,
      keyBits,
      isCA,
      sans,
      fingerprintSha256: bytesToHex(sha256, ':').toUpperCase(),
      fingerprintSha1: bytesToHex(sha1, ':').toUpperCase()
    };
  }

  // ---------- SSH Public Key Parser & Fingerprinter ----------
  async function inspectSSHKey(line) {
    const trimmed = (line || '').trim();
    const parts = trimmed.split(/\s+/);
    if (parts.length < 2) throw new Error('Invalid SSH public key format (expected: <type> <base64> [comment])');
    const keyType = parts[0];
    const blob = base64ToBytes(parts[1]);
    const comment = parts.slice(2).join(' ') || '(no comment)';

    // Parse SSH wire format: uint32 len + bytes
    let offset = 0;
    const readChunk = () => {
      if (offset + 4 > blob.length) throw new Error('Truncated SSH key blob');
      const len = new DataView(blob.buffer, blob.byteOffset + offset, 4).getUint32(0, false);
      offset += 4;
      if (offset + len > blob.length) throw new Error('Invalid SSH key field length');
      const slice = blob.subarray(offset, offset + len);
      offset += len;
      return slice;
    };

    const wireType = td.decode(readChunk());
    let keyBits = null;
    if (wireType === 'ssh-ed25519' || wireType === 'sk-ssh-ed25519@openssh.com') {
      const pk = readChunk();
      keyBits = pk.length * 8;
    } else if (wireType === 'ssh-rsa') {
      readChunk(); // exponent e
      let n = readChunk(); // modulus n
      if (n[0] === 0) n = n.subarray(1);
      keyBits = n.length * 8;
    } else if (wireType.startsWith('ecdsa-sha2-nistp')) {
      const curve = td.decode(readChunk());
      keyBits = curve === 'nistp256' ? 256 : curve === 'nistp384' ? 384 : curve === 'nistp521' ? 521 : null;
    }

    const sha256 = await shaDigest('SHA-256', blob);
    const sha256Fp = 'SHA256:' + bytesToBase64(sha256).replace(/=+$/, '');
    const md5Fp = 'MD5:' + bytesToHex(md5Bytes(blob), ':');

    return {
      keyType: wireType || keyType,
      keyBits,
      comment,
      blobBytes: blob.length,
      fingerprintSha256: sha256Fp,
      fingerprintMd5: md5Fp
    };
  }

  return {
    ALGOS,
    generateKeyPair,
    importKey,
    rsaEncrypt,
    rsaDecrypt,
    signMessage,
    verifyMessage,
    deriveSharedSecret,
    inspectCertificate,
    inspectSSHKey,
    toPem,
    pemToBytes
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = PKIEngine;
