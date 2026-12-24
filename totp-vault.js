// ===== KRYPTOS — TOTP/HOTP (RFC 6238/4226), Password Lab & Encrypted Vault =====
// 100% client-side, zero dependencies.
const AuthVaultLab = (() => {
  'use strict';

  const getCrypto = () => {
    if (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.subtle) return globalThis.crypto;
    if (typeof require === 'function') return require('crypto').webcrypto;
    throw new Error('Web Crypto API is not available.');
  };

  const getModern = () => (typeof ModernCrypto !== 'undefined' ? ModernCrypto : (typeof require === 'function' ? require('./modern-crypto.js') : null));

  // ---------- Base32 (RFC 4648) ----------
  const B32_ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

  function base32Encode(bytes) {
    let bits = '', out = '';
    for (let i = 0; i < bytes.length; i++) bits += bytes[i].toString(2).padStart(8, '0');
    for (let i = 0; i < bits.length; i += 5) {
      out += B32_ALPHA[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)];
    }
    return out;
  }

  function base32Decode(str) {
    const clean = (str || '').toUpperCase().replace(/[\s=-]+/g, '');
    if (!clean) throw new Error('Base32 secret cannot be empty');
    let bits = '';
    for (let i = 0; i < clean.length; i++) {
      const idx = B32_ALPHA.indexOf(clean[i]);
      if (idx === -1) throw new Error(`Invalid Base32 character: "${clean[i]}"`);
      bits += idx.toString(2).padStart(5, '0');
    }
    const len = Math.floor(bits.length / 8);
    const out = new Uint8Array(len);
    for (let i = 0; i < len; i++) out[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
    return out;
  }

  function generateBase32Secret(numBytes = 20) {
    const buf = new Uint8Array(numBytes);
    getCrypto().getRandomValues(buf);
    return base32Encode(buf);
  }

  // ---------- HOTP (RFC 4226) & TOTP (RFC 6238) ----------
  function normalizeHash(algo) {
    const a = String(algo || 'SHA-1').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (a === 'SHA1') return 'SHA-1';
    if (a === 'SHA256') return 'SHA-256';
    if (a === 'SHA512') return 'SHA-512';
    throw new Error(`Unsupported TOTP hash algorithm: ${algo}`);
  }

  async function generateHOTP(secretInput, counter, digits = 6, algo = 'SHA-1') {
    const keyBytes = secretInput instanceof Uint8Array ? secretInput : base32Decode(secretInput);
    const hash = normalizeHash(algo);
    const cBuf = new Uint8Array(8);
    let c = BigInt(counter);
    for (let i = 7; i >= 0; i--) {
      cBuf[i] = Number(c & 0xffn);
      c >>= 8n;
    }
    const subtle = getCrypto().subtle;
    const key = await subtle.importKey('raw', keyBytes, { name: 'HMAC', hash }, false, ['sign']);
    const mac = new Uint8Array(await subtle.sign('HMAC', key, cBuf));
    const offset = mac[mac.length - 1] & 0x0f;
    const binCode =
      ((mac[offset] & 0x7f) << 24) |
      ((mac[offset + 1] & 0xff) << 16) |
      ((mac[offset + 2] & 0xff) << 8) |
      (mac[offset + 3] & 0xff);
    const mod = 10 ** digits;
    return String(binCode % mod).padStart(digits, '0');
  }

  async function generateTOTP(secretInput, options = {}) {
    const period = options.period || 30;
    const digits = options.digits || 6;
    const algo = normalizeHash(options.algorithm || 'SHA-1');
    const timestampSec = options.timestampSec != null ? options.timestampSec : Math.floor(Date.now() / 1000);
    const counter = Math.floor(timestampSec / period);
    const remainingSeconds = period - (timestampSec % period);
    const code = await generateHOTP(secretInput, counter, digits, algo);
    return { code, remainingSeconds, period, counter, algorithm: algo, digits };
  }

  function parseOtpAuthUri(uri) {
    const u = new URL((uri || '').trim());
    if (u.protocol !== 'otpauth:') throw new Error('URI must start with otpauth://');
    const type = u.hostname.toLowerCase();
    const label = decodeURIComponent(u.pathname.replace(/^\//, ''));
    const secret = u.searchParams.get('secret') || '';
    if (!secret) throw new Error('otpauth URI is missing secret parameter');
    const issuer = u.searchParams.get('issuer') || (label.includes(':') ? label.split(':')[0] : '');
    const algorithm = normalizeHash(u.searchParams.get('algorithm') || 'SHA-1');
    const digits = parseInt(u.searchParams.get('digits') || '6', 10);
    const period = parseInt(u.searchParams.get('period') || '30', 10);
    return { type, label, issuer, secret, algorithm, digits, period };
  }

  function buildOtpAuthUri({ label = 'KRYPTOS:user', issuer = 'KRYPTOS', secret, algorithm = 'SHA-1', digits = 6, period = 30 }) {
    const cleanAlg = normalizeHash(algorithm).replace('-', '');
    const params = new URLSearchParams({
      secret: secret.replace(/\s+/g, '').toUpperCase(),
      issuer,
      algorithm: cleanAlg,
      digits: String(digits),
      period: String(period)
    });
    return `otpauth://totp/${encodeURIComponent(label)}?${params.toString()}`;
  }

  // ---------- Unbiased CSPRNG Password & Diceware Passphrase Generator ----------
  function randomInt(max) {
    // Rejection sampling eliminates modulo bias completely
    const limit = Math.floor(0x100000000 / max) * max;
    const buf = new Uint32Array(1);
    while (true) {
      getCrypto().getRandomValues(buf);
      if (buf[0] < limit) return buf[0] % max;
    }
  }

  function generatePassword(opts = {}) {
    const length = Math.max(8, Math.min(128, parseInt(opts.length, 10) || 20));
    const excludeAmb = Boolean(opts.excludeAmbiguous);
    let upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    let lower = 'abcdefghijklmnopqrstuvwxyz';
    let digits = '0123456789';
    const symbols = '!@#$%^&*()-_=+[]{}|;:,.<>?';
    if (excludeAmb) {
      upper = upper.replace(/[IO]/g, '');
      lower = lower.replace(/[lo]/g, '');
      digits = digits.replace(/[01]/g, '');
    }
    const pools = [];
    if (opts.upper !== false) pools.push(upper);
    if (opts.lower !== false) pools.push(lower);
    if (opts.digits !== false) pools.push(digits);
    if (opts.symbols !== false) pools.push(symbols);
    if (!pools.length) throw new Error('Select at least one character set');

    const fullPool = pools.join('');
    const chars = [];
    // Guarantee at least one character from each selected pool
    for (const p of pools) chars.push(p[randomInt(p.length)]);
    while (chars.length < length) chars.push(fullPool[randomInt(fullPool.length)]);
    // Fisher-Yates shuffle with unbiased CSPRNG
    for (let i = chars.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    const password = chars.join('');
    const entropyBits = Math.round(length * Math.log2(fullPool.length));
    return { password, entropyBits, poolSize: fullPool.length };
  }

  const WORDLIST = [
    'acorn','albatross','amber','anchor','anvil','apricot','arcade','arctic','arrow','atlas',
    'aurora','autumn','avalanche','badger','bamboo','banjo','banyan','basalt','beacon','bison',
    'blizzard','boulder','bramble','breeze','brigade','bronze','canyon','cascade','cedar','chalice',
    'cipher','citadel','cobalt','comet','compass','condor','copper','coral','cosmos','crimson',
    'crystal','cyclone','dagger','delta','dolphin','dragon','drift','eclipse','emerald','falcon',
    'fathom','fern','fjord','flint','forest','fortress','fossil','galileo','garnet','geyser',
    'glacier','granite','griffin','harbor','harvest','hazard','helium','horizon','hunter','hydra',
    'indigo','ironclad','island','ivory','jackal','jaguar','jasper','jigsaw','juniper','kelvin',
    'kestrel','keystone','krypton','labyrinth','lagoon','lantern','laurel','leopard','lotus','lunar',
    'magnet','mammoth','mantis','marble','meadow','mercury','meteor','mirage','monarch','monolith',
    'monsoon','mosaic','mustang','nebula','nectar','nexus','nickel','nomad','obsidian','ocelot',
    'octopus','olive','onyx','opal','oracle','orchid','osprey','otter','panther','paradox',
    'pebble','pelican','pendulum','phantom','phoenix','pioneer','planet','plasma','plaza','polar',
    'prairie','prism','pulsar','pyramid','quartz','quasar','quiver','radiant','raptor','raven',
    'redwood','relic','ripple','river','saffron','sapphire','saturn','scarlet','scepter','sentinel',
    'sequoia','shadow','sierra','silver','solstice','sparrow','specter','sphinx','spiral','spruce',
    'starlight','summit','sundial','tempest','thistle','thunder','timber','titanium','topaz','torrent',
    'trident','tundra','turret','twilight','umbra','vanguard','vector','velvet','vermilion','vertex',
    'viking','violet','vortex','walrus','warden','whisper','wildfire','willow','wombat','xenon',
    'yarrow','zephyr','zenith','zircon'
  ];

  function generateDicewarePassphrase(opts = {}) {
    const wordsCount = Math.max(3, Math.min(12, parseInt(opts.words, 10) || 6));
    const sep = opts.separator !== undefined ? opts.separator : '-';
    const capitalize = opts.capitalize !== false;
    const includeNumber = opts.includeNumber !== false;
    const picked = [];
    for (let i = 0; i < wordsCount; i++) {
      let w = WORDLIST[randomInt(WORDLIST.length)];
      if (capitalize) w = w[0].toUpperCase() + w.slice(1);
      picked.push(w);
    }
    let phrase = picked.join(sep);
    let extraBits = 0;
    if (includeNumber) {
      phrase += sep + String(randomInt(1000)).padStart(3, '0');
      extraBits = Math.log2(1000);
    }
    const entropyBits = Math.round(wordsCount * Math.log2(WORDLIST.length) + extraBits);
    return { passphrase: phrase, entropyBits, wordCount: wordsCount };
  }

  // ---------- Local AES-256-GCM Encrypted Credential Vault ----------
  async function sealVault(entries, masterPassphrase) {
    const modern = getModern();
    const json = JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), entries });
    const res = await modern.encryptText(json, masterPassphrase, { algo: 'aes-256-gcm', iterations: 310000, aad: 'kryptos-vault-v1' });
    return res.output;
  }

  async function openVault(envelope, masterPassphrase) {
    const modern = getModern();
    const res = await modern.decryptText(envelope, masterPassphrase, { aad: 'kryptos-vault-v1' });
    const parsed = JSON.parse(res.output);
    if (!Array.isArray(parsed.entries)) throw new Error('Invalid vault format');
    return parsed.entries;
  }

  return {
    base32Encode,
    base32Decode,
    generateBase32Secret,
    generateHOTP,
    generateTOTP,
    parseOtpAuthUri,
    buildOtpAuthUri,
    generatePassword,
    generateDicewarePassphrase,
    sealVault,
    openVault
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = AuthVaultLab;
