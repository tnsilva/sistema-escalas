import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, Building2, Mail, Lock, User, CheckCircle2 } from 'lucide-react';
import { MogescaLogo } from '@/components/ui/MogescaLogo';
import { registerAction } from '@/app/actions';
import { AlertBanner } from '@/components/feedback/Feedback';
import { Button } from '@/components/ui/Button';
import { FieldLabel, Input } from '@/components/ui/FormControls';

export const metadata: Metadata = {
  title: 'Criar Conta Grátis — Teste 14 Dias',
  description:
    'Crie sua conta empresarial no Mogesca e comece a gerar escalas 5×2 e 6×1 automaticamente com 14 dias grátis.',
  alternates: { canonical: '/cadastro' },
};

export default function CadastroPage({
  searchParams,
}: {
  searchParams: { error?: string; pending?: string; email?: string; verifyUrl?: string };
}) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-[460px] space-y-6">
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

        <div className="bg-surface border border-border rounded-2xl shadow-card p-6 sm:p-8 space-y-5">
          <div>
            <h1 className="font-display text-2xl font-bold text-foreground">
              Criar conta empresarial
            </h1>
            <p className="text-xs text-text-secondary mt-1">
              Configure sua primeira unidade em menos de 1 minuto e comece a gerar escalas.
            </p>
          </div>

          {searchParams.pending === '1' ? (
            <div className="space-y-4 text-center py-2">
              <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-foreground">
                  Confirme seu e-mail para ativar a conta
                </h2>
                <p className="text-xs text-text-secondary leading-relaxed">
                  Enviamos um link de confirmação para{' '}
                  <strong className="text-foreground">{searchParams.email}</strong>.
                  Confirme seu e-mail para liberar o login.
                </p>
              </div>
              {searchParams.verifyUrl && (
                <div className="p-3 rounded-xl border border-primary/25 bg-primary/5 space-y-2">
                  <p className="text-[11px] text-text-secondary">
                    Ambiente local sem SMTP configurado — confirme diretamente pelo botão abaixo:
                  </p>
                  <Link href={searchParams.verifyUrl} className="block">
                    <Button variant="primary" size="sm" className="w-full">
                      Confirmar meu e-mail agora
                    </Button>
                  </Link>
                </div>
              )}
              <Link href="/login" className="block text-xs text-primary font-semibold hover:underline pt-1">
                Já confirmei, ir para o login
              </Link>
            </div>
          ) : (
            <>
              {searchParams.error === 'exists' && (
                <AlertBanner
                  variant="warning"
                  title="E-mail já cadastrado"
                  description="Já existe uma conta com este e-mail. Faça login para acessar o painel."
                />
              )}

              {searchParams.error === 'invalid' && (
                <AlertBanner
                  variant="danger"
                  title="Verifique os dados"
                  description="Preencha todos os campos obrigatórios (senha com pelo menos 6 caracteres)."
                />
              )}

              <form action={registerAction} className="space-y-4">
            <div>
              <FieldLabel htmlFor="reg-company" required>
                Nome da empresa ou grupo
              </FieldLabel>
              <div className="relative">
                <Building2 className="w-4 h-4 text-text-muted absolute left-3 top-2.5 pointer-events-none" />
                <Input
                  id="reg-company"
                  name="companyName"
                  required
                  placeholder="Ex: Grupo Campinas Varejo"
                  className="pl-9"
                />
              </div>
            </div>

            <div>
              <FieldLabel htmlFor="reg-name" required>
                Seu nome completo
              </FieldLabel>
              <div className="relative">
                <User className="w-4 h-4 text-text-muted absolute left-3 top-2.5 pointer-events-none" />
                <Input
                  id="reg-name"
                  name="name"
                  required
                  placeholder="Ex: Mariana Oliveira"
                  className="pl-9"
                />
              </div>
            </div>

            <div>
              <FieldLabel htmlFor="reg-email" required>
                E-mail corporativo
              </FieldLabel>
              <div className="relative">
                <Mail className="w-4 h-4 text-text-muted absolute left-3 top-2.5 pointer-events-none" />
                <Input
                  id="reg-email"
                  name="email"
                  type="email"
                  required
                  placeholder="voce@empresa.com.br"
                  className="pl-9"
                />
              </div>
            </div>

            <div>
              <FieldLabel htmlFor="reg-password" required>
                Senha (mínimo 6 caracteres)
              </FieldLabel>
              <div className="relative">
                <Lock className="w-4 h-4 text-text-muted absolute left-3 top-2.5 pointer-events-none" />
                <Input
                  id="reg-password"
                  name="password"
                  type="password"
                  minLength={6}
                  required
                  placeholder="******"
                  className="pl-9"
                />
              </div>
            </div>

            <Button type="submit" variant="primary" size="lg" className="w-full">
              Criar conta e confirmar e-mail
            </Button>
          </form>
            </>
          )}

          <div className="pt-4 border-t border-border text-center text-xs text-text-secondary">
            Já possui conta?{' '}
            <Link href="/login" className="font-semibold text-primary hover:underline">
              Entrar agora
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
