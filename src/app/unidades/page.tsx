import Link from 'next/link';
import { Building2, Plus, MapPin, Users, CalendarDays, Check, Trash2, Pencil } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { requireRouteRole, getCurrentUser } from '@/lib/auth';
import { getActiveStoreId } from '@/lib/store-context';
import {
  createStoreAction,
  switchStoreAction,
  updateStoreAction,
  deleteStoreAction,
} from '@/app/actions';
import { AlertBanner } from '@/components/feedback/Feedback';
import { Card, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FieldLabel, Input, Select } from '@/components/ui/FormControls';
import { FormModalTrigger } from '@/components/ui/Modal';

export const dynamic = 'force-dynamic';

export default async function UnidadesPage({
  searchParams,
}: {
  searchParams?: { error?: string };
}) {
  await requireRouteRole('GERENTE');
  const [user, activeStoreId] = await Promise.all([getCurrentUser(), getActiveStoreId()]);

  const stores = await prisma.store.findMany({
    where:
      user?.role === 'ADMIN'
        ? undefined
        : { organizationId: user?.organizationId || '__none__' },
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
        <div className="flex items-center gap-2">
          <Badge variant="primary">{stores.length} unidade(s) cadastrada(s)</Badge>
          <FormModalTrigger
            triggerLabel="Nova unidade"
            triggerIcon={<Plus className="w-4 h-4" />}
            title="Adicionar nova unidade"
            description="Cadastre sua empresa/grupo e sua loja ou filial."
          >
            <form action={createStoreAction} className="space-y-4">
              {!user?.organizationId && (
                <div>
                  <FieldLabel htmlFor="store-company">Nome da empresa / grupo</FieldLabel>
                  <Input
                    id="store-company"
                    name="companyName"
                    placeholder="Ex: Sorveteria Central Ltda"
                  />
                </div>
              )}
              <div>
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
              <Button type="submit" variant="primary" className="w-full">
                <Plus className="w-4 h-4" />
                <span>Cadastrar unidade</span>
              </Button>
            </form>
          </FormModalTrigger>
        </div>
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

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/60 text-xs">
                <FormModalTrigger
                  triggerLabel="Editar"
                  triggerVariant="outline"
                  triggerSize="sm"
                  triggerIcon={<Pencil className="w-3 h-3" />}
                  title={`Editar unidade: ${st.name}`}
                  description="Atualize o nome ou fuso horário desta unidade."
                >
                  <form action={updateStoreAction} className="space-y-4">
                    <input type="hidden" name="id" value={st.id} />
                    <div>
                      <FieldLabel htmlFor={`edit-st-name-${st.id}`} required>Nome da unidade</FieldLabel>
                      <Input id={`edit-st-name-${st.id}`} name="name" defaultValue={st.name} required />
                    </div>
                    <div>
                      <FieldLabel htmlFor={`edit-st-tz-${st.id}`}>Fuso horário</FieldLabel>
                      <Select id={`edit-st-tz-${st.id}`} name="timezone" defaultValue={st.timezone}>
                        <option value="America/Sao_Paulo">Brasília (America/Sao_Paulo)</option>
                        <option value="America/Manaus">Manaus (America/Manaus)</option>
                        <option value="America/Fortaleza">Fortaleza (America/Fortaleza)</option>
                      </Select>
                    </div>
                    <Button type="submit" variant="primary" className="w-full">
                      Salvar alterações
                    </Button>
                  </form>
                </FormModalTrigger>
                <form action={deleteStoreAction.bind(null, st.id)}>
                  <button
                    type="submit"
                    title="Excluir unidade"
                    className="inline-flex items-center gap-1 text-danger hover:underline font-medium shrink-0 py-0.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Excluir</span>
                  </button>
                </form>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
