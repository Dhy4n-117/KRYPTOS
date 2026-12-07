# ðŸ—ºï¸ KRYPTOS Roadmap â€” Modern Cryptography Upgrade

KRYPTOS is growing from a classical cryptanalysis toolkit into a **modern, real-world cryptography and security engineering suite**.

**Ground rules for every phase:**
- ðŸ’¸ **Free forever.** No paid APIs, no servers, no accounts.
- ðŸ”’ **100% client-side.** Keys, files and plaintext never leave the browser.
- ðŸ§© **Zero dependencies.** Native browser APIs (Web Crypto, Canvas, Web Workers, Compression Streams) plus readable vanilla JS. No CDNs or `node_modules`.
- âœ… **Verified.** Crypto code ships with official test vectors (RFC / NIST) in `tests/`.

---

## âœ… Phase 1: Modern Symmetric & Authenticated Encryption
- [ ] **AES-256-GCM** authenticated encryption (Web Crypto API)
- [ ] **ChaCha20-Poly1305** (RFC 8439), pure JS, checked against the RFC test vectors
- [ ] **PBKDF2-HMAC-SHA256** password-based key derivation with selectable work factor (up to 1M iterations)
- [ ] Self-describing **KRYPTOS envelope** format. The header (algorithm, KDF, salt, nonce) is bound as AAD, so tampering is detected
- [ ] **OpenSSL compatible**: decrypt and encrypt `openssl enc -aes-256-cbc -pbkdf2` payloads (`Salted__`), plus the legacy MD5 KDF for decryption
- [ ] **Expert / Raw mode**: AES-GCM, AES-CBC, AES-CTR and ChaCha20-Poly1305 with your own hex key, IV/nonce and AAD
- [ ] **Local file encryption**: encrypt or decrypt any file (PDF, image, ZIPâ€¦) in the browser; the original filename is stored inside the ciphertext
- [ ] Secure passphrase / key generator and a passphrase strength meter
- [ ] Auto-Detect recognises KRYPTOS envelopes and OpenSSL `Salted__` payloads

## â³ Phase 2: Asymmetric Crypto, Signatures & PKI
- [ ] RSA-OAEP encryption and RSA-PSS signatures (keygen, PEM/JWK import and export)
- [ ] ECDSA (P-256/P-384) and Ed25519 sign/verify; ECDH / X25519 key agreement
- [ ] X.509 certificate and PEM/DER (ASN.1) inspector: subject, issuer, validity, fingerprints
- [ ] SSH public key fingerprinting

## â³ Phase 3: Web Security, Tokens & Developer Forensics
- [ ] JWT debugger: decode, check expiry, verify HS/RS/ES signatures, and audit for `alg:none`
- [ ] JWT weak HMAC secret cracker (wordlist)
- [ ] HMAC (SHA-256/384/512), HKDF, SHA-3 / Keccak and BLAKE2b
- [ ] Modern encodings: Base58, Base85/Ascii85, Bech32, Punycode, Gzip/Deflate (Compression Streams)

## â³ Phase 4: Recipe Pipeline & Recursive "Magic" Decoder
- [ ] CyberChef-style recipe builder that chains operations, with live previews of each step
- [ ] Recursive auto-unwrapper (BFS over decoders) that peels multi-layer encodings
- [ ] Shareable recipes via URL fragment (never sent to a server)

## â³ Phase 5: Next-Gen Automated Cryptanalysis
- [ ] Keyless VigenÃ¨re cracker (IC key length + chi-squared column solving)
- [ ] Repeating-key XOR cracker (Hamming-distance key sizing)
- [ ] Hill-climbing / simulated annealing substitution and Playfair solver with quadgram scoring
- [ ] Web Worker multi-threading and custom wordlist upload for hash cracking and brute force

## â³ Phase 6: Steganography & Binary Forensics
- [ ] PNG LSB steganography: embed and extract (optionally AES-encrypted) payloads via Canvas
- [ ] Bit-plane visualiser
- [ ] Interactive hex dump with magic-byte file signature detection
- [ ] Sliding-window Shannon entropy heatmap to spot encrypted or compressed regions
