import { UserPlus } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { createUserAction, toggleUserActiveAction } from '@/app/actions';
import { requireUser } from '@/lib/auth';
import { Card, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FieldLabel, Input, Select } from '@/components/ui/FormControls';
import { EmployeeAvatar } from '@/components/ui/EmployeeAvatar';
import { FormModalTrigger } from '@/components/ui/Modal';

export default async function UsuariosPage() {
  await requireUser('ADMIN');

  const users = await prisma.user.findMany({ orderBy: { createdAt: 'asc' } });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-semibold text-foreground tracking-tight">
            Usuarios e perfis
          </h1>
          <p className="text-sm text-text-secondary mt-0.5">
            Controle de acesso por perfil (Operadora, Supervisora, Gerente e Admin).
          </p>
        </div>
        <FormModalTrigger
          triggerLabel="Novo usuário"
          triggerIcon={<UserPlus className="w-4 h-4" />}
          title="Novo usuário"
          description="Crie contas com nível de acesso específico para a operação."
        >
          <form action={createUserAction} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel htmlFor="u-name" required>Nome</FieldLabel>
              <Input id="u-name" name="name" placeholder="Nome" required />
            </div>
            <div>
              <FieldLabel htmlFor="u-email" required>E-mail</FieldLabel>
              <Input id="u-email" name="email" type="email" placeholder="email@local" required />
            </div>
            <div>
              <FieldLabel htmlFor="u-role">Perfil</FieldLabel>
              <Select id="u-role" name="role" defaultValue="OPERADORA">
                <option value="OPERADORA">OPERADORA</option>
                <option value="SUPERVISORA">SUPERVISORA</option>
                <option value="GERENTE">GERENTE</option>
                <option value="ADMIN">ADMIN</option>
              </Select>
            </div>
            <div>
              <FieldLabel htmlFor="u-pass" required>Senha inicial</FieldLabel>
              <Input id="u-pass" name="password" type="password" minLength={6} placeholder="Mín. 6 caracteres" required />
            </div>
            <div className="sm:col-span-2 pt-2">
              <Button type="submit" variant="primary" className="w-full">
                <UserPlus className="w-4 h-4" />
                <span>Criar usuário</span>
              </Button>
            </div>
          </form>
        </FormModalTrigger>
      </div>

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Lista de usuários</CardTitle>
          <Badge variant="neutral">{users.length}</Badge>
        </CardHeader>
        <div className="divide-y divide-border">
          {users.map((u) => (
            <div
              key={u.id}
              className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-surface-secondary/40"
            >
              <div className="flex items-center gap-3">
                <EmployeeAvatar name={u.name} size="sm" />
                <div>
                  <p className="text-sm font-medium text-foreground">{u.name}</p>
                  <p className="text-xs text-text-secondary">{u.email}</p>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <Badge variant="primary">{u.role}</Badge>
                <Badge variant={u.active ? 'success' : 'neutral'}>
                  {u.active ? 'ATIVO' : 'INATIVO'}
                </Badge>
                <form action={toggleUserActiveAction.bind(null, u.id, u.active)}>
                  <Button type="submit" variant="outline" size="sm">
                    {u.active ? 'Desativar' : 'Ativar'}
                  </Button>
                </form>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
