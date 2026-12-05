export const ROLE_LEVEL = {
  OPERADORA: 1,
  SUPERVISORA: 2,
  GERENTE: 3,
  ADMIN: 4,
} as const;

export type UserRole = keyof typeof ROLE_LEVEL;

export type RouteGate = {
  prefix: string;
  minRole: UserRole;
};

export const ROUTE_GATES: RouteGate[] = [
  { prefix: '/dashboard', minRole: 'OPERADORA' },
  { prefix: '/minha-escala', minRole: 'OPERADORA' },
  { prefix: '/trocas', minRole: 'OPERADORA' },
  { prefix: '/assistente', minRole: 'SUPERVISORA' },
  { prefix: '/cenarios', minRole: 'SUPERVISORA' },
  { prefix: '/equilibrio', minRole: 'SUPERVISORA' },
  { prefix: '/historico', minRole: 'OPERADORA' },
  { prefix: '/relatorios', minRole: 'OPERADORA' },
  { prefix: '/disponibilidade', minRole: 'SUPERVISORA' },
  { prefix: '/colaboradores', minRole: 'SUPERVISORA' },
  { prefix: '/funcionarias', minRole: 'SUPERVISORA' },
  { prefix: '/escalas', minRole: 'SUPERVISORA' },
  { prefix: '/cobertura', minRole: 'GERENTE' },
  { prefix: '/jornadas', minRole: 'GERENTE' },
  { prefix: '/funcionamento', minRole: 'GERENTE' },
  { prefix: '/regras', minRole: 'GERENTE' },
  { prefix: '/configuracoes', minRole: 'GERENTE' },
  { prefix: '/assinatura', minRole: 'GERENTE' },
  { prefix: '/unidades', minRole: 'GERENTE' },
  { prefix: '/backoffice', minRole: 'ADMIN' },
  { prefix: '/usuarios', minRole: 'ADMIN' },
  { prefix: '/api/jobs/backup', minRole: 'GERENTE' },
];

export const NAV_ITEMS: Array<{ href: string; label: string; minRole: UserRole }> = [
  { href: '/dashboard', label: 'Dashboard', minRole: 'OPERADORA' },
  { href: '/colaboradores', label: 'Colaboradores', minRole: 'SUPERVISORA' },
  { href: '/disponibilidade', label: 'Disponibilidade', minRole: 'SUPERVISORA' },
  { href: '/jornadas', label: 'Jornadas', minRole: 'GERENTE' },
  { href: '/funcionamento', label: 'Funcionamento', minRole: 'GERENTE' },
  { href: '/cobertura', label: 'Cobertura', minRole: 'GERENTE' },
  { href: '/regras', label: 'Regras e Operacao', minRole: 'GERENTE' },
  { href: '/escalas', label: 'Gerar e Editar Escalas', minRole: 'SUPERVISORA' },
  { href: '/relatorios', label: 'Relatorios', minRole: 'OPERADORA' },
  { href: '/historico', label: 'Historico', minRole: 'OPERADORA' },
  { href: '/configuracoes', label: 'Configuracoes', minRole: 'GERENTE' },
  { href: '/usuarios', label: 'Usuarios', minRole: 'ADMIN' },
];

export function hasRoleAccess(role: string, minRole: UserRole) {
  return (ROLE_LEVEL[role as UserRole] || 0) >= ROLE_LEVEL[minRole];
}
