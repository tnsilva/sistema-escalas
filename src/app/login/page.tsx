import type { Metadata } from 'next';
import Link from 'next/link';
import { Lock, Mail, CheckCircle2, ArrowLeft } from 'lucide-react';
import { MogescaLogo } from '@/components/ui/MogescaLogo';
import { loginAction, resendVerificationAction } from '@/app/actions';
import { AlertBanner } from '@/components/feedback/Feedback';
import { Button } from '@/components/ui/Button';
import { FieldLabel, Input } from '@/components/ui/FormControls';

export const metadata: Metadata = {
  title: 'Entrar no Painel',
  description:
    'Acesse o painel do Mogesca para gerenciar escalas de trabalho, turnos, intervalos e cobertura da sua equipe.',
  alternates: { canonical: '/login' },
};

export default function LoginPage({
  searchParams,
}: {
  searchParams: { error?: string; redirectTo?: string; email?: string; verified?: string };
}) {
  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-background">
      {/* Left Brand Column */}
      <div className="hidden lg:flex lg:col-span-5 flex-col justify-between p-10 bg-secondary text-secondary-foreground border-r border-border">
        <Link href="/" className="inline-flex items-center text-white">
          <MogescaLogo size="md" darkText />
        </Link>

        <div className="space-y-6 max-w-md">
          <h1 className="font-display text-3xl font-bold leading-tight text-white">
            Planejamento de escalas com precisão operacional.
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Gerencie turnos, cobertura por faixa horária, regras trabalhistas e múltiplas
            unidades em um só lugar.
          </p>
          <ul className="space-y-3 text-xs text-slate-200">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Validação automática antes de publicar</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Exportação instantânea em CSV, Excel e PDF</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Controle por perfil e histórico completo de versões</span>
            </li>
          </ul>
        </div>

        <p className="text-xs text-slate-400">
          Mogesca • Motor Gerador de Escalas — Segurança por perfil e auditoria contínua
        </p>
      </div>

      {/* Right Auth Form */}
      <div className="lg:col-span-7 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-[420px] space-y-6">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-foreground"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Voltar para a página inicial</span>
          </Link>

          <div className="bg-surface border border-border rounded-2xl shadow-card p-6 sm:p-8 space-y-5">
            <div>
              <h2 className="font-display text-xl font-bold text-foreground">Entrar no sistema</h2>
              <p className="text-xs text-text-secondary mt-1">
                Acesse o painel da sua empresa ou rede de lojas.
              </p>
            </div>

            {searchParams.verified === '1' && (
              <AlertBanner
                variant="success"
                title="E-mail confirmado"
                description="Sua conta foi ativada. Entre com seu e-mail e senha."
              />
            )}

            {searchParams.error === 'unverified' && (
              <div className="space-y-2">
                <AlertBanner
                  variant="warning"
                  title="Confirme seu e-mail antes de entrar"
                  description="Sua conta foi criada, mas o e-mail ainda não foi confirmado."
                />
                {searchParams.email && (
                  <form action={resendVerificationAction}>
                    <input type="hidden" name="email" value={searchParams.email} />
                    <Button type="submit" variant="outline" size="sm" className="w-full">
                      Reenviar link de confirmação
                    </Button>
                  </form>
                )}
              </div>
            )}

            {searchParams.error === '1' && (
              <AlertBanner
                variant="danger"
                title="Credenciais inválidas"
                description="Verifique o e-mail e a senha informados e tente novamente."
              />
            )}

            {searchParams.error === 'ratelimit' && (
              <AlertBanner
                variant="danger"
                title="Muitas tentativas de login"
                description="Por segurança, aguarde alguns minutos antes de tentar entrar novamente."
              />
            )}

            <form action={loginAction} className="space-y-4">
              <input
                type="hidden"
                name="redirectTo"
                value={searchParams.redirectTo || '/dashboard'}
              />

              <div>
                <FieldLabel htmlFor="login-email" required>
                  E-mail
                </FieldLabel>
                <div className="relative">
                  <Mail className="w-4 h-4 text-text-muted absolute left-3 top-2.5 pointer-events-none" />
                  <Input
                    id="login-email"
                    name="email"
                    type="email"
                    placeholder="admin@local"
                    required
                    autoComplete="email"
                    className="pl-9"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="login-password" className="text-xs font-medium text-text-secondary">
                    Senha <span className="text-danger">*</span>
                  </label>
                  <Link
                    href="/recuperar-senha"
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Esqueci minha senha
                  </Link>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-text-muted absolute left-3 top-2.5 pointer-events-none" />
                  <Input
                    id="login-password"
                    name="password"
                    type="password"
                    placeholder="******"
                    required
                    autoComplete="current-password"
                    className="pl-9"
                  />
                </div>
              </div>

              <Button type="submit" variant="primary" size="lg" className="w-full">
                Entrar
              </Button>
            </form>

            <div className="pt-4 border-t border-border text-center text-xs text-text-secondary">
              Ainda não tem conta?{' '}
              <Link href="/cadastro" className="font-semibold text-primary hover:underline">
                Criar conta gratuita
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
