import { prisma } from '@/lib/prisma';
import { createUserAction, toggleUserActiveAction } from '@/app/actions';
import { requireUser } from '@/lib/auth';

export default async function UsuariosPage() {
  await requireUser('ADMIN');

  const users = await prisma.user.findMany({ orderBy: { createdAt: 'asc' } });

  return (
    <div className="space-y-6">
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <h2 className="text-lg font-bold mb-3">Usuarios e perfis</h2>
        <form action={createUserAction} className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <input name="name" placeholder="Nome" className="border rounded-lg px-3 py-2 text-sm" required />
          <input name="email" type="email" placeholder="email@local" className="border rounded-lg px-3 py-2 text-sm" required />
          <select name="role" className="border rounded-lg px-3 py-2 text-sm" defaultValue="OPERADORA">
            <option value="OPERADORA">OPERADORA</option>
            <option value="SUPERVISORA">SUPERVISORA</option>
            <option value="GERENTE">GERENTE</option>
            <option value="ADMIN">ADMIN</option>
          </select>
          <input name="password" type="password" minLength={6} placeholder="Senha inicial" className="border rounded-lg px-3 py-2 text-sm" required />
          <button type="submit" className="bg-indigo-600 text-white rounded-lg px-4 py-2 text-sm font-semibold">
            Criar usuario
          </button>
        </form>
      </div>

      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <h3 className="font-semibold mb-2">Lista de usuarios</h3>
        <ul className="space-y-2 text-sm">
          {users.map((u) => (
            <li key={u.id} className="flex items-center justify-between border border-slate-200 rounded-lg p-2.5">
              <span>
                {u.name} • {u.email} • {u.role} • {u.active ? 'ATIVO' : 'INATIVO'}
              </span>
              <form action={toggleUserActiveAction.bind(null, u.id, u.active)}>
                <button className="text-indigo-700 font-semibold hover:underline" type="submit">
                  {u.active ? 'Desativar' : 'Ativar'}
                </button>
              </form>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
