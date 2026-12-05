import Link from 'next/link';
import { CheckCircle2, XCircle, ArrowLeft } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { MogescaLogo } from '@/components/ui/MogescaLogo';
import { Button } from '@/components/ui/Button';

export const dynamic = 'force-dynamic';

export default async function ConfirmarEmailPage({
  searchParams,
}: {
  searchParams: { token?: string };
}) {
  const token = String(searchParams.token || '').trim();
  let status: 'success' | 'expired' | 'invalid' = 'invalid';

  if (token) {
    const user = await prisma.user.findUnique({
      where: { verificationToken: token },
    });

    if (user) {
      if (user.verificationExpires && user.verificationExpires < new Date()) {
        status = 'expired';
      } else {
        await prisma.user.update({
          where: { id: user.id },
          data: {
            emailVerified: new Date(),
            verificationToken: null,
            verificationExpires: null,
          },
        });
        status = 'success';
      }
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-[440px] space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-foreground"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Início</span>
          </Link>
          <Link href="/" className="inline-flex items-center">
            <MogescaLogo size="sm" />
          </Link>
        </div>

        <div className="bg-surface border border-border rounded-2xl shadow-card p-6 sm:p-8 text-center space-y-4">
          {status === 'success' ? (
            <>
              <div className="w-12 h-12 rounded-2xl bg-success/15 text-success flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h1 className="font-display text-xl font-bold text-foreground">
                E-mail confirmado com sucesso!
              </h1>
              <p className="text-xs text-text-secondary leading-relaxed">
                Sua conta já está ativada. Faça login para acessar o painel da sua empresa e montar suas escalas.
              </p>
              <Link href="/login?verified=1" className="block pt-2">
                <Button variant="primary" className="w-full">
                  Ir para o login
                </Button>
              </Link>
            </>
          ) : (
            <>
              <div className="w-12 h-12 rounded-2xl bg-danger/15 text-danger flex items-center justify-center mx-auto">
                <XCircle className="w-6 h-6" />
              </div>
              <h1 className="font-display text-xl font-bold text-foreground">
                {status === 'expired' ? 'Link de confirmação expirado' : 'Link de confirmação inválido'}
              </h1>
              <p className="text-xs text-text-secondary leading-relaxed">
                {status === 'expired'
                  ? 'Este link expirou. Acesse a tela de login e solicite um novo link de confirmação.'
                  : 'Não foi possível validar este link. Ele pode já ter sido utilizado ou estar incorreto.'}
              </p>
              <Link href="/login" className="block pt-2">
                <Button variant="secondary" className="w-full">
                  Voltar para o login
                </Button>
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
