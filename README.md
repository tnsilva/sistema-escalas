# Mogesca — Motor Gerador de Escalas

Plataforma SaaS multi-unidade para planejamento, validação e gestão inteligente de escalas de trabalho com:

- Next.js (App Router) + TypeScript
- SQLite + Prisma
- Motor de otimizacao em Python (OR-Tools CP-SAT)
- CRUD operacional de equipe, disponibilidade, jornadas, cobertura, regras
- Geracao, edicao, validacao e publicacao de escalas
- Historico, relatorios e backup/restauracao
- Autenticacao e autorizacao por perfil (OPERADORA, SUPERVISORA, GERENTE, ADMIN)

## Arquitetura

### Frontend

- Rotas em src/app por dominio de negocio.
- Formularios server-side com Server Actions.
- Componentes reutilizaveis em src/components.

### Backend

- Regras de negocio no servidor.
- Prisma ORM para persistencia em SQLite.
- Integracao com motor Python via spawnSync e payload JSON sempre atualizado do banco.

### Otimizacao

- Arquivo: optimizer/scheduler.py
- Modelo CP-SAT com restricoes hard e objetivos de equilibrio.
- Respeita indisponibilidade semanal, ausencias por data, cobertura e regras de supervisao.

## Estrutura principal

- prisma/schema.prisma
- prisma/seed.ts
- src/app/actions.ts
- src/services/schedule-engine.ts
- src/services/backup-service.ts
- optimizer/scheduler.py

## Requisitos

- Node.js 20+
- npm
- Python 3.9+ (ou versao compativel com OR-Tools)

## Instalacao

1. Instalar dependencias Node.js:

	 npm install

2. Instalar dependencias Python (opcionalmente em venv):

	 python3 -m venv .venv
	 source .venv/bin/activate
	 pip install -r optimizer/requirements.txt

3. Configurar ambiente em .env:

	 DATABASE_URL="file:../data/sorveteria.db"
	 PYTHON_BIN=".venv/bin/python"

4. Inicializar banco:

	 mkdir -p data
	 npx prisma generate
	 npx prisma db push
	 npm run db:seed

## Execucao local

- Desenvolvimento:

	npm run dev

- Producao local:

	npm run build
	npm run start

## Acesso pela rede local

O servidor sobe com host 0.0.0.0 na porta 3000.

- No computador host:
	http://localhost:3000

- Em outros dispositivos da mesma rede:
	http://SEU_IP_LOCAL:3000

No Linux, descubra o IP com:

ip -4 addr show

No Windows, use:

ipconfig

Se houver firewall, liberar porta TCP 3000 para rede privada.

## Rotas principais

- /login
- /dashboard
- /colaboradores
- /disponibilidade
- /jornadas
- /funcionamento
- /cobertura
- /regras
- /escalas
- /escalas/gerar
- /relatorios
- /historico
- /configuracoes
- /usuarios

## Motor de otimizacao

A geracao usa dados atuais do SQLite em toda solicitacao:

- equipe ativa
- disponibilidade e ausencias
- regras operacionais ativas
- cobertura configurada
- configuracoes da loja

Fluxo:

1. Backend monta payload em src/services/schedule-engine.ts.
2. Python processa em optimizer/scheduler.py.
3. Resultado volta por stdout em JSON.
4. Escala e versao inicial sao persistidas no banco.

## Publicacao com bloqueio de violacoes

Publicacao executa validacao independente da geracao matematica.

- Se houver violacao obrigatoria, bloqueia publicacao.
- Registra violacoes em ScheduleViolation.
- Registra evento em AuditLog.

## Relatorios e exportacao

- Exportacao CSV mensal:
	GET /api/reports/monthly

- Exportacao Excel (XLSX):
	GET /api/reports/monthly.xlsx

- Exportacao PDF:
	GET /api/reports/monthly.pdf

- Exportacao CSV detalhada da grade:
	botao na tela /escalas

## Backup e recuperacao

Tela: /configuracoes

Funcionalidades:

- backup manual
- download do arquivo .db
- verificacao de integridade (checksum)
- restauracao por upload com copia de seguranca previa

Observacao:

- Restauracao deve ser feita sem multiplas instancias gravando no mesmo DB.

## Testes

- Unitarios TypeScript:

	npm test

- E2E (Playwright):

	npm run test:e2e:setup
	npm run test:e2e

- Python (Pytest):

	npm run test:python

- Build e type-check:

	npm run build

## E2E no Debian 11

Neste ambiente, o download de browsers gerenciados pelo Playwright pode falhar.

Configuracao adotada no projeto:

- Execucao E2E com Chrome de sistema (channel: chrome)
- Servidor de teste isolado em http://127.0.0.1:3210

Se o Chrome nao existir no host, instale um navegador suportado localmente antes de rodar o E2E.

## Comandos uteis

- npx prisma studio
- npx prisma generate
- npx prisma db push
- npm run db:seed

## Problemas conhecidos

- O diagnostico de algumas extensoes Prisma pode alertar sobre datasource url dependendo da versao da extensao.
- A CLI Prisma do projeto valida e executa normalmente o fluxo generate/push/seed.
