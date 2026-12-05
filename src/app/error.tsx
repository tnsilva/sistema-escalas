'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[Mogesca UI Error]', error);
  }, [error]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-4">
      <Card className="max-w-md w-full">
        <CardContent className="p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-warning/15 text-warning flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-semibold text-foreground">
              Não foi possível concluir esta ação
            </h2>
            <p className="text-sm text-text-secondary">
              Ocorreu uma instabilidade temporária ao processar sua solicitação. Tente novamente em
              instantes ou volte para o painel principal.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            <Button onClick={reset} variant="primary" size="sm">
              <RefreshCw className="w-4 h-4" />
              Tentar novamente
            </Button>
            <Link href="/dashboard">
              <Button variant="secondary" size="sm">
                <Home className="w-4 h-4" />
                Ir para o Painel
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
