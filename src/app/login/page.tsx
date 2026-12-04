import { loginAction } from '@/app/actions';

export default function LoginPage({
  searchParams,
}: {
  searchParams: { error?: string; redirectTo?: string };
}) {
  return (
    <div className="min-h-[70vh] flex items-center justify-center">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-sm p-6 space-y-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Entrar no sistema</h1>
          <p className="text-sm text-slate-600 mt-1">
            Acesso por perfil de usuario com trilha de auditoria.
          </p>
        </div>

        {searchParams.error === '1' && (
          <div className="bg-rose-50 border border-rose-300 rounded-lg p-3 text-sm text-rose-700">
            Email ou senha invalidos.
          </div>
        )}

        <form action={loginAction} className="space-y-3">
          <input type="hidden" name="redirectTo" value={searchParams.redirectTo || '/dashboard'} />
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
            <input
              name="email"
              type="email"
              placeholder="admin@local"
              required
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Senha</label>
            <input
              name="password"
              type="password"
              placeholder="******"
              required
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full bg-indigo-600 text-white rounded-lg px-4 py-2 text-sm font-semibold hover:bg-indigo-700"
          >
            Entrar
          </button>
        </form>
      </div>
    </div>
  );
}
