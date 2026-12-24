jest.mock('@/lib/database', () => ({ redis: null }));

import { clearLoginAttempts, registerLoginAttempt } from '../login-rate-limit';

describe('limite de tentativas de login', () => {
  it('conta tentativas simultâneas antes da verificação da senha', async () => {
    const waits = await Promise.all(Array.from({ length: 30 }, () => registerLoginAttempt('a@example.test')));
    expect(waits.filter((wait) => wait === 0)).toHaveLength(10);
    expect(await registerLoginAttempt(' A@example.test ')).toBeGreaterThan(0);
  });

  it('libera a conta quando a contagem é zerada', async () => {
    await clearLoginAttempts('a@example.test');
    expect(await registerLoginAttempt('a@example.test')).toBe(0);
  });
});
