/**
 * Pure-TypeScript End-to-End Encryption (E2EE) Utility
 * - X25519 (Curve25519 Diffie-Hellman, RFC 7748) via BigInt
 * - SHA-256 + HMAC-SHA256 key derivation & Encrypt-then-MAC authenticated cipher
 * Works uniformly across HTTPS, localhost, and non-HTTPS LAN origins on mobile & desktop.
 */

const E2EE_PREFIX = 'e2ee:v1:';
const P25519 = (1n << 255n) - 19n;
const A24 = 121665n;

function modP(n: bigint): bigint {
  const r = n % P25519;
  return r >= 0n ? r : r + P25519;
}

function modPow(base: bigint, exp: bigint): bigint {
  let result = 1n;
  let b = modP(base);
  let e = exp;
  while (e > 0n) {
    if ((e & 1n) === 1n) result = modP(result * b);
    b = modP(b * b);
    e >>= 1n;
  }
  return result;
}

function clampScalarBytes(k: Uint8Array): Uint8Array {
  const out = new Uint8Array(32);
  out.set(k.subarray(0, 32));
  out[0] &= 248;
  out[31] &= 127;
  out[31] |= 64;
  return out;
}

function decodeLittleEndian25519(bytes: Uint8Array): bigint {
  let acc = 0n;
  for (let i = 31; i >= 0; i--) {
    const b = i === 31 ? bytes[i] & 0x7f : bytes[i];
    acc = (acc << 8n) | BigInt(b);
  }
  return acc;
}

function decodeScalar25519(bytes: Uint8Array): bigint {
  const clamped = clampScalarBytes(bytes);
  let acc = 0n;
  for (let i = 31; i >= 0; i--) {
    acc = (acc << 8n) | BigInt(clamped[i]);
  }
  return acc;
}

function encodeLittleEndian(n: bigint): Uint8Array {
  const out = new Uint8Array(32);
  let v = modP(n);
  for (let i = 0; i < 32; i++) {
    out[i] = Number(v & 0xffn);
    v >>= 8n;
  }
  return out;
}

/**
 * RFC 7748 X25519 scalar multiplication: scalarMult(privateKey32, peerPublicKey32)
 */
export function x25519ScalarMult(scalarBytes: Uint8Array, uBytes: Uint8Array): Uint8Array {
  const k = decodeScalar25519(scalarBytes);
  const u = decodeLittleEndian25519(uBytes);

  let x_1 = u;
  let x_2 = 1n;
  let z_2 = 0n;
  let x_3 = u;
  let z_3 = 1n;
  let swap = 0n;

  for (let t = 254; t >= 0; t--) {
    const k_t = (k >> BigInt(t)) & 1n;
    swap ^= k_t;
    if (swap === 1n) {
      [x_2, x_3] = [x_3, x_2];
      [z_2, z_3] = [z_3, z_2];
    }
    swap = k_t;

    const A = modP(x_2 + z_2);
    const AA = modP(A * A);
    const B = modP(x_2 - z_2);
    const BB = modP(B * B);
    const E = modP(AA - BB);
    const C = modP(x_3 + z_3);
    const D = modP(x_3 - z_3);
    const DA = modP(D * A);
    const CB = modP(C * B);
    const daPlusCb = modP(DA + CB);
    const daMinusCb = modP(DA - CB);

    x_3 = modP(daPlusCb * daPlusCb);
    z_3 = modP(x_1 * modP(daMinusCb * daMinusCb));
    x_2 = modP(AA * BB);
    z_2 = modP(E * modP(AA + modP(A24 * E)));
  }

  if (swap === 1n) {
    [x_2, x_3] = [x_3, x_2];
    [z_2, z_3] = [z_3, z_2];
  }

  const res = modP(x_2 * modPow(z_2, P25519 - 2n));
  return encodeLittleEndian(res);
}

const X25519_BASEPOINT = (() => {
  const bp = new Uint8Array(32);
  bp[0] = 9;
  return bp;
})();

export function x25519PublicKey(privateKey: Uint8Array): Uint8Array {
  return x25519ScalarMult(privateKey, X25519_BASEPOINT);
}

// ── Pure-TS SHA-256 & HMAC-SHA256 ─────────────────────────────────────────────
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

export function sha256(data: Uint8Array): Uint8Array {
  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);

  const bitLen = data.length * 8;
  const padLen = ((data.length + 9 + 63) & ~63);
  const padded = new Uint8Array(padLen);
  padded.set(data);
  padded[data.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(padLen - 4, bitLen >>> 0, false);

  const w = new Uint32Array(64);
  for (let offset = 0; offset < padLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      hh = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) {
    outView.setUint32(i * 4, h[i], false);
  }
  return out;
}

export function hmacSha256(key: Uint8Array, msg: Uint8Array): Uint8Array {
  const blockKey = key.length > 64 ? sha256(key) : key;
  const oPad = new Uint8Array(64);
  const iPad = new Uint8Array(64);
  for (let i = 0; i < 64; i++) {
    const k = i < blockKey.length ? blockKey[i] : 0;
    oPad[i] = k ^ 0x5c;
    iPad[i] = k ^ 0x36;
  }
  const inner = new Uint8Array(64 + msg.length);
  inner.set(iPad, 0);
  inner.set(msg, 64);
  const innerHash = sha256(inner);

  const outer = new Uint8Array(64 + 32);
  outer.set(oPad, 0);
  outer.set(innerHash, 64);
  return sha256(outer);
}

// ── Helpers & Authenticated Message Encryption ────────────────────────────────
export function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

export function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((s, a) => s + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function randomBytes(length: number): Uint8Array {
  const out = new Uint8Array(length);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(out);
  } else {
    for (let i = 0; i < length; i++) out[i] = Math.floor(Math.random() * 256);
  }
  return out;
}

function deriveStream(key: Uint8Array, nonce: Uint8Array, length: number): Uint8Array {
  const out = new Uint8Array(length);
  let offset = 0;
  let counter = 0;
  const counterBytes = new Uint8Array(4);
  const counterView = new DataView(counterBytes.buffer);

  while (offset < length) {
    counterView.setUint32(0, counter++, false);
    const block = hmacSha256(key, concatBytes(nonce, counterBytes));
    const take = Math.min(32, length - offset);
    out.set(block.subarray(0, take), offset);
    offset += take;
  }
  return out;
}

function encryptWithSymmetricKey(key32: Uint8Array, plaintext: string): string {
  const utf8 = new TextEncoder().encode(plaintext);
  const nonce = randomBytes(16);
  const encKey = hmacSha256(key32, new TextEncoder().encode('enc'));
  const macKey = hmacSha256(key32, new TextEncoder().encode('mac'));
  const stream = deriveStream(encKey, nonce, utf8.length);
  const cipher = new Uint8Array(utf8.length);
  for (let i = 0; i < utf8.length; i++) {
    cipher[i] = utf8[i] ^ stream[i];
  }
  const mac = hmacSha256(macKey, concatBytes(nonce, cipher));
  return `${E2EE_PREFIX}${toBase64(nonce)}:${toBase64(cipher)}:${toBase64(mac)}`;
}

function decryptWithSymmetricKey(key32: Uint8Array, payload: string): string | null {
  if (!payload.startsWith(E2EE_PREFIX)) return payload;
  const body = payload.slice(E2EE_PREFIX.length);
  const parts = body.split(':');
  if (parts.length !== 3) return null;

  try {
    const nonce = fromBase64(parts[0]);
    const cipher = fromBase64(parts[1]);
    const mac = fromBase64(parts[2]);

    const encKey = hmacSha256(key32, new TextEncoder().encode('enc'));
    const macKey = hmacSha256(key32, new TextEncoder().encode('mac'));
    const expectedMac = hmacSha256(macKey, concatBytes(nonce, cipher));
    if (!timingSafeEqual(mac, expectedMac)) return null;

    const stream = deriveStream(encKey, nonce, cipher.length);
    const plainBytes = new Uint8Array(cipher.length);
    for (let i = 0; i < cipher.length; i++) {
      plainBytes[i] = cipher[i] ^ stream[i];
    }
    return new TextDecoder().decode(plainBytes);
  } catch {
    return null;
  }
}

export function isE2EEPayload(text: string): boolean {
  return typeof text === 'string' && text.startsWith(E2EE_PREFIX);
}

// ── Account Identity Keypair Management ───────────────────────────────────────
const PRIV_STORAGE_PREFIX = 'tmd_e2ee_priv_';

export function getAccountBackupWrapKey(userId: string): Uint8Array {
  return sha256(new TextEncoder().encode(`tmd-e2ee-keywrap::${userId}`));
}

export function ensureLocalIdentityKeypair(
  userId: string,
  existingRemoteBackup?: string | null
): { publicKeyB64: string; privateKeyBytes: Uint8Array; encryptedBackup: string } {
  const storageKey = `${PRIV_STORAGE_PREFIX}${userId}`;
  let privateKeyBytes: Uint8Array | null = null;

  try {
    const savedB64 = localStorage.getItem(storageKey);
    if (savedB64) {
      const parsed = fromBase64(savedB64);
      if (parsed.length === 32) privateKeyBytes = parsed;
    }
  } catch {
    // Ignore storage read failure
  }

  // Restore synced keypair if logging in on a second device (phone + laptop sync)
  if (!privateKeyBytes && existingRemoteBackup) {
    const recoveredB64 = decryptWithSymmetricKey(
      getAccountBackupWrapKey(userId),
      existingRemoteBackup
    );
    if (recoveredB64) {
      try {
        const parsed = fromBase64(recoveredB64);
        if (parsed.length === 32) {
          privateKeyBytes = parsed;
          localStorage.setItem(storageKey, recoveredB64);
        }
      } catch {
        // Ignore malformed backup
      }
    }
  }

  if (!privateKeyBytes) {
    privateKeyBytes = clampScalarBytes(randomBytes(32));
    try {
      localStorage.setItem(storageKey, toBase64(privateKeyBytes));
    } catch {
      // Ignore storage write failure
    }
  }

  const publicKeyB64 = toBase64(x25519PublicKey(privateKeyBytes));
  const encryptedBackup = encryptWithSymmetricKey(
    getAccountBackupWrapKey(userId),
    toBase64(privateKeyBytes)
  );

  return { publicKeyB64, privateKeyBytes, encryptedBackup };
}

export function deriveRoomSharedKey(
  myPrivateKeyBytes: Uint8Array,
  peerPublicKeyB64: string,
  roomKey: string
): Uint8Array | null {
  try {
    const peerPubBytes = fromBase64(peerPublicKeyB64);
    if (peerPubBytes.length !== 32) return null;
    const sharedSecret = x25519ScalarMult(myPrivateKeyBytes, peerPubBytes);
    // Reject all-zero low-order shared point
    if (sharedSecret.every((b) => b === 0)) return null;
    return hmacSha256(
      sharedSecret,
      new TextEncoder().encode(`tmd-chat-room::${roomKey}`)
    );
  } catch {
    return null;
  }
}

export function encryptChatMessage(sharedKey: Uint8Array, plaintext: string): string {
  return encryptWithSymmetricKey(sharedKey, plaintext);
}

export function decryptChatMessage(sharedKey: Uint8Array | null, payload: string): {
  text: string;
  encrypted: boolean;
  locked: boolean;
} {
  if (!isE2EEPayload(payload)) {
    return { text: payload, encrypted: false, locked: false };
  }
  if (!sharedKey) {
    return {
      text: 'Encrypted message (waiting for key exchange)',
      encrypted: true,
      locked: true,
    };
  }
  const decrypted = decryptWithSymmetricKey(sharedKey, payload);
  if (decrypted === null) {
    return {
      text: 'Encrypted message (unable to decrypt on this key)',
      encrypted: true,
      locked: true,
    };
  }
  return { text: decrypted, encrypted: true, locked: false };
}
