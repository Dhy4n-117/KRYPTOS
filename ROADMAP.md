# 🗺️ KRYPTOS Roadmap — Modern Cryptography Upgrade

KRYPTOS is growing from a classical cryptanalysis toolkit into a **modern, real-world cryptography and security engineering suite**.

**Ground rules for every phase:**
- 💸 **Free forever.** No paid APIs, no servers, no accounts.
- 🔒 **100% client-side.** Keys, files and plaintext never leave the browser.
- 🧩 **Zero dependencies.** Native browser APIs (Web Crypto, Canvas, Web Workers, Compression Streams) plus readable vanilla JS. No CDNs or `node_modules`.
- ✅ **Verified.** Crypto code ships with official test vectors (RFC / NIST) in `tests/`.

---

## ✅ Phase 1: Modern Symmetric & Authenticated Encryption
- [x] **AES-256-GCM** authenticated encryption (Web Crypto API)
- [x] **ChaCha20-Poly1305** (RFC 8439), pure JS, verified against official RFC test vectors
- [x] **PBKDF2-HMAC-SHA256** password-based key derivation with selectable work factor (up to 1M iterations)
- [x] Self-describing **KRYPTOS envelope** format. The header (algorithm, KDF, salt, nonce) is bound as AAD, so tampering is detected
- [x] **OpenSSL compatible**: encrypt & decrypt `openssl enc -aes-256-cbc -pbkdf2` payloads (`Salted__`), plus legacy MD5 KDF decryption
- [x] **Expert / Raw mode**: AES-GCM, AES-CBC, AES-CTR and ChaCha20-Poly1305 with explicit hex key, IV/nonce and AAD
- [x] **Local file encryption**: encrypt or decrypt any file (PDF, image, ZIP…) in the browser; the original filename is sealed inside the ciphertext
- [x] Secure CSPRNG passphrase / hex key generator and live passphrase strength meter
- [x] Auto-Detect recognises KRYPTOS envelopes and OpenSSL `Salted__` payloads
- [x] Automated RFC 8439 + OpenSSL CLI interoperability test suite (`tests/crypto.test.js`)

## ✅ Phase 2: Asymmetric Crypto, Signatures & PKI
- [x] RSA-OAEP encryption and RSA-PSS signatures (keygen, PEM/JWK import and export)
- [x] ECDSA (P-256/P-384) and Ed25519 sign/verify; ECDH / X25519 key agreement with HKDF-SHA256
- [x] X.509 certificate and PEM/DER (ASN.1) inspector: subject, issuer, SANs, validity, SHA-256/SHA-1 fingerprints
- [x] OpenSSH public key wire parser and SHA-256 / MD5 fingerprinting
- [x] Automated PKI + OpenSSL X.509 verification test suite (`tests/pki.test.js`)

## ✅ Phase 3: Web Security, Tokens & Developer Forensics
- [x] JWT debugger: decode, check expiry, verify HS/RS/ES signatures, and audit for `alg:none` & security findings
- [x] JWT weak HMAC secret auditor (async built-in wordlist)
- [x] HMAC (SHA-256/384/512), HKDF, SHA3-256 (FIPS-202), Keccak-256 (Ethereum), and BLAKE2b-512 (RFC 7693)
- [x] Modern encodings: Base58, Ascii85/Base85, Bech32 (BIP-173), Punycode (RFC 3492), and Gzip/Deflate (Compression Streams)
- [x] Automated Phase 3 verification suite (`tests/phase3.test.js`)

## ✅ Phase 4: Recipe Pipeline & Recursive "Magic" Decoder
- [x] CyberChef-style recipe builder chaining 45+ operations, with live intermediate previews & timing for each step
- [x] Recursive auto-unwrapper (`MagicEngine` BFS over 14 pattern-gated decoders) that peels multi-layer encodings
- [x] Shareable recipes via client-side `#recipe=` URL fragment (never sent to a server)
- [x] Automated Phase 4 verification suite (`tests/phase4.test.js`)

## ✅ Phase 5: Next-Gen Automated Cryptanalysis
- [x] Keyless Vigenère cracker (Index of Coincidence key sizing + Chi-Squared column solving)
- [x] Repeating-key XOR cracker (normalized Hamming-distance key sizing + byte frequency scoring)
- [x] Hill-climbing / simulated annealing monoalphabetic substitution and Playfair solvers with bigram/trigram/quadgram scoring
- [x] Web Worker multi-threading (`hash-worker.js`) and custom `.txt` wordlist upload for hash cracking and brute force
- [x] Automated Phase 5 verification suite (`tests/phase5.test.js`)

## ✅ Phase 6: Steganography & Binary Forensics
- [x] PNG LSB steganography: embed and extract (optionally AES-256-GCM encrypted) payloads via Canvas (Alpha untouched)
- [x] Visual Bit-Plane Visualizer (Bit 0 LSB through Bit 7 MSB across RGB / R / G / B channels)
- [x] Interactive paginated hex dump with 18+ magic-byte file signature & embedded polyglot detection
- [x] Sliding-window Shannon entropy heatmap to spot encrypted or compressed binary regions
- [x] Automated Phase 6 verification suite (`tests/phase6.test.js`)
