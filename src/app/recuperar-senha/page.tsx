import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, Mail } from 'lucide-react';
import { MogescaLogo } from '@/components/ui/MogescaLogo';
import { AlertBanner } from '@/components/feedback/Feedback';
import { Button } from '@/components/ui/Button';
import { FieldLabel, Input } from '@/components/ui/FormControls';

export const metadata: Metadata = {
  title: 'Recuperar Acesso',
  description: 'Recupere o acesso à sua conta no Mogesca.',
  robots: { index: false, follow: true },
  alternates: { canonical: '/recuperar-senha' },
};

export default function RecuperarSenhaPage({
  searchParams,
}: {
  searchParams: { sent?: string; email?: string };
}) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-[420px] space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-foreground"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Voltar ao login</span>
          </Link>
          <Link href="/" className="inline-flex items-center">
            <MogescaLogo size="sm" />
          </Link>
        </div>

        <div className="bg-surface border border-border rounded-2xl shadow-card p-6 sm:p-8 space-y-5">
          <div>
            <h1 className="font-display text-xl font-bold text-foreground">Recuperar acesso</h1>
            <p className="text-xs text-text-secondary mt-1">
              Informe o e-mail cadastrado. Em ambientes locais ou corporativos, o administrador pode
              redefinir a senha em Usuários.
            </p>
          </div>

          {searchParams.sent === '1' ? (
            <AlertBanner
              variant="success"
              title="Solicitação registrada"
              description={`Se ${searchParams.email || 'este e-mail'} estiver ativo, procure o administrador da sua rede ou verifique sua caixa de entrada.`}
            />
          ) : (
            <form method="GET" action="/recuperar-senha" className="space-y-4">
              <input type="hidden" name="sent" value="1" />
              <div>
                <FieldLabel htmlFor="rec-email" required>
                  E-mail cadastrado
                </FieldLabel>
                <div className="relative">
                  <Mail className="w-4 h-4 text-text-muted absolute left-3 top-2.5 pointer-events-none" />
                  <Input
                    id="rec-email"
                    name="email"
                    type="email"
                    required
                    placeholder="voce@empresa.com.br"
                    className="pl-9"
                  />
                </div>
              </div>
              <Button type="submit" variant="primary" size="lg" className="w-full">
                Solicitar recuperação
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
