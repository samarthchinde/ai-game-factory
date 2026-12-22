import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(crypto.scrypt);

const ARGON2_MEMORY_KIB = 65_536;
const ARGON2_PASSES = 3;
const ARGON2_PARALLELISM = 1;
const ARGON2_TAG_LEN = 32;

function hasNativeArgon2(): boolean {
  return typeof (crypto as unknown as { argon2?: unknown }).argon2 === 'function';
}

function argon2Async(
  algorithm: 'argon2id',
  params: {
    message: string;
    nonce: Buffer;
    parallelism: number;
    tagLength: number;
    memory: number;
    passes: number;
  },
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const fn = (
      crypto as unknown as {
        argon2: (
          alg: 'argon2id',
          opts: typeof params,
          cb: (err: Error | null, key: Buffer) => void,
        ) => void;
      }
    ).argon2;
    fn(algorithm, params, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  if (hasNativeArgon2()) {
    const key = await argon2Async('argon2id', {
      message: password,
      nonce: salt,
      parallelism: ARGON2_PARALLELISM,
      tagLength: ARGON2_TAG_LEN,
      memory: ARGON2_MEMORY_KIB,
      passes: ARGON2_PASSES,
    });
    return `$argon2id$v=19$m=${ARGON2_MEMORY_KIB},t=${ARGON2_PASSES},p=${ARGON2_PARALLELISM}$${salt.toString('base64')}$${key.toString('base64')}`;
  }

  const key = (await scryptAsync(password, salt, 32)) as Buffer;
  return `$scrypt$N=16384,r=8,p=1$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const parts = encoded.split('$');
  if (parts.length < 5) return false;

  if (parts[1] === 'argon2id' && hasNativeArgon2()) {
    // $argon2id$v=19$m=65536,t=3,p=1$<salt>$<hash>
    if (parts.length !== 6) return false;
    const paramStr = parts[3] ?? '';
    const saltB64 = parts[4] ?? '';
    const hashB64 = parts[5] ?? '';
    const params = Object.fromEntries(
      paramStr.split(',').map((kv) => {
        const [k, v] = kv.split('=');
        return [k, Number(v)];
      }),
    );
    const memory = Number.isFinite(params.m) ? params.m : ARGON2_MEMORY_KIB;
    const passes = Number.isFinite(params.t) ? params.t : ARGON2_PASSES;
    const parallelism = Number.isFinite(params.p) ? params.p : ARGON2_PARALLELISM;
    const salt = Buffer.from(saltB64, 'base64');
    const expected = Buffer.from(hashB64, 'base64');
    if (salt.length === 0 || expected.length === 0) return false;

    const derived = await argon2Async('argon2id', {
      message: password,
      nonce: salt,
      parallelism,
      tagLength: expected.length,
      memory,
      passes,
    });
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  }

  if (parts[1] === 'scrypt') {
    // $scrypt$N=16384,r=8,p=1$<salt>$<hash>
    if (parts.length !== 5) return false;
    const salt = Buffer.from(parts[3] ?? '', 'base64');
    const expected = Buffer.from(parts[4] ?? '', 'base64');
    if (salt.length === 0 || expected.length === 0) return false;
    const derived = (await scryptAsync(password, salt, expected.length)) as Buffer;
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  }

  return false;
}

