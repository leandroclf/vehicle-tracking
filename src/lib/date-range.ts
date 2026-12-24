import { z } from 'zod';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** Data final de um período. Sem hora, inclui o dia inteiro em UTC. */
export const periodEnd = z.preprocess(
  (value) => (typeof value === 'string' && DATE_ONLY.test(value) ? `${value}T23:59:59.999Z` : value),
  z.coerce.date()
);
