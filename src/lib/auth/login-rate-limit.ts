import { createHash } from 'crypto';
import { redis } from '@/lib/database';

const MAX_ATTEMPTS = 10;
const WINDOW_SECONDS = 15 * 60;
const REDIS_TIMEOUT_MS = 500;
const MAX_LOCAL_ENTRIES = 10000;

const local = new Map<string, { attempts: number; expiresAt: number }>();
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

function countLocal(key: string): number {
  const now = Date.now();
  let entry = local.get(key);
  if (!entry || entry.expiresAt <= now) {
    if (local.size >= MAX_LOCAL_ENTRIES) local.delete(local.keys().next().value as string);
    entry = { attempts: 0, expiresAt: now + WINDOW_SECONDS * 1000 };
    local.set(key, entry);
  }
  entry.attempts += 1;
  return entry.attempts > MAX_ATTEMPTS ? Math.ceil((entry.expiresAt - now) / 1000) : 0;
}

/**
 * Conta a tentativa antes de verificar a senha, para que requisições paralelas não escapem do limite.
 * Devolve os segundos de espera, ou 0 se a tentativa for permitida.
 */
export async function registerLoginAttempt(email: string): Promise<number> {
  const key = keyFor(email);
  return withRedis(async (client) => {
    // SET NX e INCR na mesma transação: a chave nunca fica sem expiração.
    const results = await client.multi().set(key, 0, 'EX', WINDOW_SECONDS, 'NX').incr(key).ttl(key).exec();
    const attempts = Number(results?.[1]?.[1]);
    if (!Number.isFinite(attempts)) throw new Error('Contagem indisponível');
    return attempts > MAX_ATTEMPTS ? Math.max(1, Number(results?.[2]?.[1])) : 0;
  }, () => countLocal(key));
}

/** Zera a contagem após um login ou uma redefinição de senha. */
export async function clearLoginAttempts(email: string): Promise<void> {
  const key = keyFor(email);
  local.delete(key);
  await withRedis(async (client) => {
    await client.del(key);
  }, () => undefined);
}
