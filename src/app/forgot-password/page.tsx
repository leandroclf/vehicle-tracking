'use client';

import Link from 'next/link';
import { Container } from '@/components/ui/Container';
import { Card } from '@/components/ui/Card';

export default function ForgotPasswordPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 dark:bg-gray-900">
      <Container className="max-w-md">
        <Card className="border-t-4 border-t-[#00315c] dark:bg-gray-800">
          <div className="text-center mb-6">
            <h1 className="text-2xl font-bold text-[#00315c] dark:text-blue-400">LF Soluções</h1>
            <p className="text-gray-700 dark:text-gray-300 mt-2">Recuperação de Senha</p>
          </div>
          <p className="text-gray-700 dark:text-gray-300">
            Peça ao administrador da sua conta um link de redefinição de senha. O link vale por 30 minutos e só pode ser usado uma vez.
          </p>
          <div className="mt-6 text-center">
            <Link href="/login" className="text-[#007db8] dark:text-blue-400 hover:underline">
              Voltar para o login
            </Link>
          </div>
        </Card>
      </Container>
    </div>
  );
}
