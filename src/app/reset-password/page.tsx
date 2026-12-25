'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { Input } from '@/components/ui/Input';
import { clearOfflineData } from '@/lib/offline-sync';

export default function ResetPasswordPage() {
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const token = new URLSearchParams(window.location.hash.slice(1)).get('token');
    setResetToken(token ?? '');
    // Tira o token da barra de endereço e do histórico
    if (token) window.history.replaceState(null, '', window.location.pathname);
  }, []);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (password !== confirmation) {
      setError('As senhas não conferem');
      return;
    }
    setError(null);
    setIsLoading(true);
    try {
      const response = await fetch('/api/auth/reset-password', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resetToken, newPassword: password }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error || 'Erro ao redefinir senha');
      localStorage.removeItem('auth_token');
      await clearOfflineData();
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao redefinir senha');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 dark:bg-gray-900">
      <Container className="max-w-md">
        <Card className="border-t-4 border-t-[#00315c] dark:bg-gray-800">
          <h1 className="text-2xl font-bold text-center mb-6 text-[#00315c] dark:text-blue-400">Nova senha</h1>
          {error && <Alert variant="danger" className="mb-4">{error}</Alert>}
          {resetToken === '' && <Alert variant="danger" className="mb-4">Link de redefinição incompleto. Peça um novo ao administrador.</Alert>}
          {done && <Alert variant="success" className="mb-4">Senha redefinida. Entre com a nova senha.</Alert>}
          {resetToken && !done && (
            <form onSubmit={handleSubmit}>
              <label htmlFor="new-password" className="block mb-2 text-sm font-medium text-gray-700 dark:text-gray-300">Nova senha</label>
              <Input id="new-password" type="password" autoComplete="new-password" minLength={8} maxLength={72} required
                value={password} onChange={(event) => setPassword(event.target.value)} />
              <label htmlFor="confirm-password" className="block mt-4 mb-2 text-sm font-medium text-gray-700 dark:text-gray-300">Confirme a nova senha</label>
              <Input id="confirm-password" type="password" autoComplete="new-password" minLength={8} maxLength={72} required
                value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
              <div className="mt-6">
                <Button type="submit" variant="primary" fullWidth isLoading={isLoading}>
                  {isLoading ? 'Salvando...' : 'Redefinir senha'}
                </Button>
              </div>
            </form>
          )}
          <div className="mt-6 text-center">
            <Link href="/login" className="text-[#007db8] dark:text-blue-400 hover:underline">Ir para o login</Link>
          </div>
        </Card>
      </Container>
    </div>
  );
}
