import type { PoolClient } from 'pg';
import { getConnection } from '@/lib/database';

/** Executa o trabalho em uma transação: COMMIT ao concluir, ROLLBACK em qualquer erro. */
export async function withTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getConnection();
  let failure: Error | undefined;
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    failure = error instanceof Error ? error : new Error(String(error));
    await client.query('ROLLBACK').then(() => {
      failure = undefined; // conexão íntegra: pode voltar ao pool
    }, () => undefined);
    throw error;
  } finally {
    client.release(failure);
  }
}
