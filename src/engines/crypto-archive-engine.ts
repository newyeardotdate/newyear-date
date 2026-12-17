import { unzipSync, zipSync } from 'fflate';

const VAULT_MAGIC = new Uint8Array([0x46, 0x4f, 0x52, 0x47, 0x45, 0x56, 0x31, 0x00]); // FORGEV1\0
const PBKDF2_ITERATIONS = 600_000;

async function deriveVaultKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as Uint8Array<ArrayBuffer>,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/**
 * Encrypts any binary buffer into a portable self-verifying .forgevault container
 * using PBKDF2 (600,000 iterations) + AES-256-GCM (Blueprint Point 63).
 */
export async function encryptFileVault(
  buffer: ArrayBuffer,
  password: string,
): Promise<Uint8Array> {
  if (!password) throw new Error('Enter a passphrase to encrypt.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveVaultKey(password, salt);
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, buffer),
  );

  const out = new Uint8Array(VAULT_MAGIC.length + salt.length + iv.length + ciphertext.length);
  out.set(VAULT_MAGIC, 0);
  out.set(salt, VAULT_MAGIC.length);
  out.set(iv, VAULT_MAGIC.length + salt.length);
  out.set(ciphertext, VAULT_MAGIC.length + salt.length + iv.length);
  return out;
}

export async function decryptFileVault(
  buffer: ArrayBuffer,
  password: string,
): Promise<Uint8Array> {
  if (!password) throw new Error('Enter the passphrase to unlock.');
  const bytes = new Uint8Array(buffer);
  if (bytes.length < VAULT_MAGIC.length + 28) {
    throw new Error('File is too small to be a valid FORGE vault.');
  }
  for (let i = 0; i < VAULT_MAGIC.length; i++) {
    if (bytes[i] !== VAULT_MAGIC[i]) {
      throw new Error('Invalid vault header (expected .forgevault binary).');
    }
  }
  const salt = bytes.slice(VAULT_MAGIC.length, VAULT_MAGIC.length + 16);
  const iv = bytes.slice(VAULT_MAGIC.length + 16, VAULT_MAGIC.length + 28);
  const ciphertext = bytes.slice(VAULT_MAGIC.length + 28);
  const key = await deriveVaultKey(password, salt);
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
    return new Uint8Array(plain);
  } catch {
    throw new Error('Wrong passphrase or corrupted vault file.');
  }
}

export async function hashFileChecksums(buffer: ArrayBuffer): Promise<Record<string, string>> {
  const algos = ['SHA-256', 'SHA-384', 'SHA-512', 'SHA-1'] as const;
  const entries = await Promise.all(
    algos.map(async (algo) => {
      const digest = await crypto.subtle.digest(algo, buffer);
      const hex = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      return [algo, hex] as const;
    }),
  );
  return Object.fromEntries(entries);
}

export function createZipArchive(files: { name: string; data: Uint8Array }[]): Uint8Array {
  const input: Record<string, Uint8Array> = {};
  for (const f of files) {
    input[f.name] = f.data;
  }
  return zipSync(input, { level: 6 });
}

export function listZipArchive(buffer: ArrayBuffer): { name: string; size: number }[] {
  const entries = unzipSync(new Uint8Array(buffer));
  return Object.entries(entries).map(([name, data]) => ({
    name,
    size: data.byteLength,
  }));
}
