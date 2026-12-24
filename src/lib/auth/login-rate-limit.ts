import { createHash } from 'crypto';
import { redis } from '@/lib/database';

export const MAX_FAILURES = 10;
export const WINDOW_SECONDS = 15 * 60;
const REDIS_TIMEOUT_MS = 500;
const MAX_LOCAL_ENTRIES = 10000;

const local = new Map<string, { failures: number; expiresAt: number }>();
const keyFor = (email: string) => `login-failures:${createHash('sha256').update(email.trim().toLowerCase()).digest('hex')}`;

/** O cliente Redis enfileira comandos sem prazo quando está fora do ar; aqui a indisponibilidade cai na contagem local. */
async function withRedis<T>(run: (client: NonNullable<typeof redis>) => Promise<T>, fallback: () => T): Promise<T> {
  if (!redis) return fallback();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('Redis sem resposta')), REDIS_TIMEOUT_MS);
    });
    return await Promise.race([run(redis), timeout]);
  } catch {
    return fallback();
  } finally {
    clearTimeout(timer);
  }
}

function localEntry(key: string) {
  const entry = local.get(key);
  if (entry && entry.expiresAt <= Date.now()) {
    local.delete(key);
    return undefined;
  }
  return entry;
}

/** Segundos até a próxima tentativa permitida, ou 0 se a conta não estiver bloqueada. */
export async function loginRetryAfter(email: string): Promise<number> {
  const key = keyFor(email);
  const entry = localEntry(key);
  const localWait = entry && entry.failures >= MAX_FAILURES ? Math.ceil((entry.expiresAt - Date.now()) / 1000) : 0;
  return withRedis(async (client) => {
    if (Number(await client.get(key)) < MAX_FAILURES) return localWait;
    return Math.max(1, localWait, await client.ttl(key));
  }, () => localWait);
}

export async function recordLoginFailure(email: string): Promise<void> {
  const key = keyFor(email);
  await withRedis(async (client) => {
    // SET NX e INCR na mesma transação: a chave nunca fica sem expiração.
    await client.multi().set(key, 0, 'EX', WINDOW_SECONDS, 'NX').incr(key).exec();
  }, () => {
    if (local.size >= MAX_LOCAL_ENTRIES) local.delete(local.keys().next().value as string);
    const entry = localEntry(key) ?? { failures: 0, expiresAt: Date.now() + WINDOW_SECONDS * 1000 };
    entry.failures += 1;
    local.set(key, entry);
  });
}

export async function clearLoginFailures(email: string): Promise<void> {
  const key = keyFor(email);
  local.delete(key);
  await withRedis(async (client) => {
    await client.del(key);
  }, () => undefined);
}
