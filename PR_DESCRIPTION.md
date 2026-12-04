## Título
feat: auth com RBAC, validação legal de escalas, relatórios avançados e E2E completo

## Motivação
Este PR conclui a evolução principal do sistema com foco em:
1. Segurança por perfil de acesso.
2. Conformidade legal e operacional da escala.
3. Observabilidade e auditoria de publicação.
4. Exportações executivas e rotina de backup.
5. Confiabilidade por testes automatizados de ponta a ponta.

## Mudanças Implementadas

### 1) Autenticação e Autorização
1. Login com sessão persistida e cookie assinado.
2. Perfis com níveis de acesso: OPERADORA, SUPERVISORA, GERENTE, ADMIN.
3. Controle de acesso por rota/menu/ação.
4. Proteção de rotas sensíveis via middleware.

### 2) Escalas, Compliance e Governança
1. Edição avançada de escalas com visões diária/semanal/mensal.
2. Comparação visual entre versões.
3. Publicação bloqueada quando existir violação obrigatória.
4. Persistência de violações e eventos de auditoria.
5. Snapshot da versão para rastreabilidade.

### 3) Motor de Otimização (Python OR-Tools)
1. Constraints adicionais legais e operacionais no CP-SAT.
2. Cobertura por janelas configuráveis (incluindo 30 minutos).
3. Parâmetros legais configuráveis sem hardcode.
4. Testes Python cobrindo cenários críticos do solver.

### 4) Relatórios e Operação
1. Exportações mensais em CSV, XLSX e PDF.
2. Endpoints protegidos por autenticação.
3. Backup manual e automático por política.
4. Verificação de integridade e restauração.

### 5) Testes e Qualidade
1. Testes TypeScript para regras críticas e validações.
2. E2E completo para fluxos principais.
3. Fixture determinística para reduzir flakiness.
4. Execução E2E compatível com Debian 11 usando Chrome de sistema.

### 6) Higiene de Repositório e Documentação
1. Atualização de documentação para o estado real do projeto.
2. Limpeza de dependências não utilizadas.
3. Atualização de ignores para artefatos locais e de teste.

## Como Testar

### Pré-requisitos
1. Node.js 20+.
2. Python 3.9+.
3. Dependências instaladas.

### Comandos
1. npm install
2. npm run build
3. npm test
4. npm run test:python
5. npm run test:e2e:setup
6. npm run test:e2e

## Resultado das Validações
1. Build: OK.
2. Testes TypeScript: OK.
3. Testes Python: OK.
4. Testes E2E: OK.

## Observações de Revisão
1. No cenário de bloqueio de publicação, a mensagem de erro no servidor é esperada e faz parte do teste de regra obrigatória.
2. No Debian 11, o E2E roda com Chrome de sistema por limitação de browsers gerenciados pelo Playwright.

## Commits Incluídos
1. b170a0e feat(auth): add session login and route-level RBAC
2. 34536b8 feat(schedule): add legal validation and CP-SAT coverage constraints
3. 0290a09 feat(reports): add CSV/XLSX/PDF exports and backup automation
4. 35c8599 test(e2e): cover full flows with deterministic fixtures
5. 92d4500 chore(repo): align docs and ignore local artifacts

## Checklist de Merge
- [x] Build e type-check sem erro
- [x] Testes TS passando
- [x] Testes Python passando
- [x] Testes E2E passando
- [x] Documentação atualizada
- [x] Sem alterações locais pendentes
