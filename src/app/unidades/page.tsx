import Link from 'next/link';
import { cookies } from 'next/headers';
import { Building2, Plus, MapPin, Users, CalendarDays, Check } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { requireRouteRole } from '@/lib/auth';
import { createStoreAction, switchStoreAction } from '@/app/actions';
import { AlertBanner } from '@/components/feedback/Feedback';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FieldLabel, Input, Select } from '@/components/ui/FormControls';

export const dynamic = 'force-dynamic';

export default async function UnidadesPage({
  searchParams,
}: {
  searchParams?: { error?: string };
}) {
  await requireRouteRole('GERENTE');
  const activeStoreId = cookies().get('mogesca_store')?.value || 'default-store';

  const stores = await prisma.store.findMany({
    orderBy: { createdAt: 'asc' },
    include: {
      _count: {
        select: {
          employees: true,
          schedules: true,
        },
      },
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-foreground tracking-tight">
            Unidades e filiais
          </h1>
          <p className="text-sm text-text-secondary mt-0.5">
            Gerencie múltiplas lojas, filiais ou operações em diferentes cidades em um único painel.
          </p>
        </div>
        <Badge variant="primary">{stores.length} unidade(s) cadastrada(s)</Badge>
      </div>

      {searchParams?.error === 'limit' && (
        <AlertBanner
          variant="warning"
          title="Limite de unidades do plano atingido"
          description="Seu plano atual atingiu o número máximo de unidades ativas. Faça upgrade para adicionar mais lojas."
          action={
            <Link
              href="/assinatura"
              className="inline-flex items-center h-8 px-3 rounded-lg bg-primary text-primary-foreground text-xs font-semibold"
            >
              Fazer upgrade
            </Link>
          }
        />
      )}

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Adicionar nova unidade</CardTitle>
            <CardDescription>
              Cadastre uma nova loja ou filial (ex: Campinas Centro, Indaiatuba, Valinhos, Jundiaí).
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <form action={createStoreAction} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
            <div className="md:col-span-2">
              <FieldLabel htmlFor="store-name" required>
                Nome da unidade / cidade
              </FieldLabel>
              <Input
                id="store-name"
                name="name"
                required
                placeholder="Ex: Unidade Campinas — Shopping Dom Pedro"
              />
            </div>
            <div>
              <FieldLabel htmlFor="store-tz">Fuso horário</FieldLabel>
              <Select id="store-tz" name="timezone" defaultValue="America/Sao_Paulo">
                <option value="America/Sao_Paulo">Brasília (America/Sao_Paulo)</option>
                <option value="America/Manaus">Manaus (America/Manaus)</option>
                <option value="America/Fortaleza">Fortaleza (America/Fortaleza)</option>
              </Select>
            </div>
            <div>
              <Button type="submit" variant="primary" className="w-full">
                <Plus className="w-4 h-4" />
                <span>Cadastrar unidade</span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {stores.map((st) => (
          <Card key={st.id} className="hover:border-primary/40 transition-colors">
            <CardContent className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-xl bg-primary-light text-primary flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-foreground truncate">{st.name}</h3>
                    <p className="text-xs text-text-muted flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3 h-3" />
                      <span>{st.timezone}</span>
                    </p>
                  </div>
                </div>
                <Badge variant={st.active ? 'success' : 'neutral'}>
                  {st.active ? 'Ativa' : 'Inativa'}
                </Badge>
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-border text-xs tabular-nums">
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-1.5 text-text-secondary">
                    <Users className="w-3.5 h-3.5 text-text-muted" />
                    <span>{st._count.employees}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-text-secondary">
                    <CalendarDays className="w-3.5 h-3.5 text-text-muted" />
                    <span>{st._count.schedules}</span>
                  </div>
                </div>

                {st.id === activeStoreId ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary">
                    <Check className="w-3.5 h-3.5" />
                    <span>Em uso</span>
                  </span>
                ) : (
                  <form action={switchStoreAction.bind(null, st.id)}>
                    <Button type="submit" variant="outline" size="sm">
                      Selecionar
                    </Button>
                  </form>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
