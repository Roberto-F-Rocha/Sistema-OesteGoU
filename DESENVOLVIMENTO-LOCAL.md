# Ambiente local — OesteGoU

Configuração realizada na branch `chatgpt/finalizacao-developer`, em 17/10/2026.

Atualização em 18/10/2026: grade por data, acessibilidade, operação/calendário,
substituição, QR/embarque, matrícula, perfil, recuperação, transferência,
parcerias, manutenção, relatórios e auditoria foram implementados. São 28 modelos
e cinco migrações SQLite. Consulte
[IMPLEMENTACAO-FLUXOS-APROVADOS.md](IMPLEMENTACAO-FLUXOS-APROVADOS.md).
O schema PostgreSQL inicial integral está preservado em
`Back-end/prisma/archive/schema.postgresql.initial.prisma`; o schema atual e
migrações equivalentes foram preparados sem executar migração em banco PostgreSQL.

## Serviços

| Serviço | Diretório | Comando no Windows | Endereço |
| --- | --- | --- | --- |
| Frontend React 18 / TypeScript / Vite 5 | `Front-end` | `npm.cmd run dev -- --host localhost --port 8080 --strictPort` | http://localhost:8080 |
| API Express 5 / TypeScript / Prisma 6.19.3 | `Back-end` | `npm.cmd run dev` | http://localhost:3001/health |
| Prisma Studio | `Back-end` | `npm.cmd run db:studio` | http://127.0.0.1:5555 |

Os serviços foram iniciados em sessões independentes da ferramenta de execução.
Essas sessões **não são terminais integrados do VS Code**. As tarefas em
`.vscode/tasks.json` estão preparadas com os nomes `FRONTEND - OesteGoU`,
`BACKEND - OesteGoU` e `PRISMA STUDIO - OesteGoU`. Para uma sessão futura no editor,
use **Terminal > Executar Tarefa > OesteGoU - iniciar ambiente local**. Não inicie
uma segunda cópia enquanto as mesmas portas estiverem ocupadas; o frontend usa
`--strictPort` para falhar claramente em vez de mudar a porta silenciosamente.

Runtime verificado: Node.js 24.20.0 e npm 12.0.2. O CI existente usa Node 22.
O preparo e a verificação local usam `node:sqlite`, disponível em Node 22.13+
e Node 24. Use `npm.cmd` no PowerShell quando a política bloquear `npm.ps1`.
Os executáveis nativos do Vite/esbuild precisaram de execução fora do sandbox
da ferramenta; não foi necessário alterar a política de execução do Windows.

## Arquitetura e comunicação

- Entrada frontend: `Front-end/src/main.tsx`; composição e rotas em `src/App.tsx`.
  React Router protege os painéis `/admin/*`, `/aluno/*` e `/motorista/*` por perfil.
  Há páginas públicas de início, login e cadastro de aluno.
- Interface: Tailwind, Radix/shadcn, React Query, React Hook Form, Zod, Recharts,
  Framer Motion e componentes próprios de frota, documentos e notificações.
- `src/lib/api.ts` usa Axios com Bearer JWT e renovação via `/auth/refresh`.
  Tokens e sessão ficam em localStorage, conforme a implementação existente.
- `src/services/socket.ts` recebe eventos Socket.IO no mesmo host da API.
  Service worker e Web Push usam a chave VAPID pública correspondente ao backend.
- Entrada backend: `Back-end/src/server.ts`; rotas efetivas em `src/routes/index.ts`.
  Controllers, middlewares e serviços implementam autenticação, permissões por
  perfil/cidade, parcerias, frota, manutenção, universidades, pontos, horários,
  rotas, reservas, documentos, auditoria, analytics e notificações.
- API REST sem prefixo `/api`: `/auth/login`, `/auth/me`, `/auth/refresh`,
  `/admin/*`, `/driver/*`, `/routes/available`, `/reservations`, entre outras.
  `/health` apenas indica disponibilidade HTTP; não verifica o banco.
- JWT de acesso expira em 15 minutos; refresh expira em 7 dias e usa Session.
  Senhas usam bcrypt. Uploads usam Multer em memória com limite de 8 MiB e
  documentos binários persistidos no banco. Helmet, rate limit, sanitização,
  auditoria e moderação local estão presentes. Moderação externa é opcional.
- O cron existente consulta reservas a cada cinco minutos para lembretes.
  Não foram disparadas notificações push reais na validação.

## SQLite e configuração privada

O schema padrão `Back-end/prisma/schema.prisma` usa SQLite, com os mesmos
18 modelos, enums, índices e relacionamentos do schema PostgreSQL original.
`DATABASE_URL="file:./dev.db"` resolve efetivamente para
`Back-end/prisma/dev.db`, relativo ao schema. Nenhum `Back-end/dev.db` foi criado.

`Back-end/prisma.config.ts` carrega dotenv explicitamente e aponta para
`prisma/migrations-sqlite`. A migração `20261017000100_init` foi gerada do schema
SQLite e aplicada com `migrate deploy`. O histórico PostgreSQL não foi aplicado.
O CLI pode imprimir o rótulo genérico `prisma/migrations`; o diretório efetivamente
selecionado pela configuração é `prisma/migrations-sqlite`.

Prisma e Prisma Client foram atualizados juntos de 5.22 para **6.19.3**, com
lockfile atualizado. A série 6 suporta Json e enums no SQLite desde 6.2.0:
https://www.prisma.io/docs/orm/v6/reference/database-features

`Back-end/.env` contém apenas configuração local e os segredos privados gerados:
dois segredos JWT independentes de 64 bytes aleatórios cada e um par VAPID válido
gerado por web-push. `Front-end/.env.local` contém URLs locais e somente a chave
VAPID pública. Os arquivos `.env` e bancos SQLite, WAL, SHM e journals estão
ignorados pelo Git. `.env.example` documenta os nomes sem segredos.

`npm.cmd run setup:local` gera somente valores ausentes, preserva as chaves
existentes e recusa substituir uma DATABASE_URL diferente da local. Também
inicializa o arquivo SQLite **somente se ele não existir**: o mecanismo de migração
no Windows apresentou erro genérico ao tentar abrir um arquivo ainda ausente.
Não existem credenciais de serviços externos configuradas ou inventadas.
`CONTENT_MODERATION_URL` e `CONTENT_MODERATION_API_KEY` permanecem opcionais;
sem elas, o comportamento de moderação local existente é preservado.

## Reprodução em uma nova instalação

No diretório `Back-end`:

```powershell
npm.cmd ci
npm.cmd run setup:local
npm.cmd run db:validate
npm.cmd run db:generate
npm.cmd run db:migrate
npm.cmd run build
npm.cmd run check:local
```

No diretório `Front-end`, execute `npm.cmd ci`. Inicie os três serviços usando
os comandos da tabela ou as tarefas do editor. `npm.cmd run db:studio` equivale
a `npx prisma studio --hostname 127.0.0.1 --port 5555 --browser none`.

Os comandos efetivamente usados também incluíram:

```powershell
# Back-end: gerar a migração SQLite antes de aplicá-la
npx.cmd --no-install prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script --output prisma/migrations-sqlite/20261017000100_init/migration.sql
npm.cmd run seed:rn
npx.cmd --no-install prisma migrate status
npx.cmd --no-install prisma migrate diff --from-url file:./prisma/dev.db --to-schema-datamodel prisma/schema.prisma --exit-code

# Front-end
npm.cmd run build
npm.cmd run test
npm.cmd run lint
npm.cmd run check:types
```

## Seeds autorizados e dados

Foram executados **somente** os três seeds do RN, após confirmação do usuário:
cidades, instituições e campi. Resultado no banco: **169 registros de City**,
**74 registros de University** (23 instituições e 51 campi/polos). O seed inicial
não criou usuários; posteriormente foi criado um administrador de teste com
autorização expressa do usuário.
Os scripts usam consultas, upsert, inserção e atualização de seus próprios dados.
Nenhum dado PostgreSQL foi acessado, transferido ou substituído.

O seed de cidades anuncia 167, mas a lista existente processa 169 entradas;
essa inconsistência da fonte deve ser revisada antes de usar como cadastro oficial.
Não foi alterada a lista de municípios nesta configuração de ambiente.

**Não execute `npm run seed`**: o seed demo preservado começa com
`TRUNCATE ... RESTART IDENTITY CASCADE`, é destrutivo e específico de PostgreSQL.
`prisma/clear.sql` também não foi executado. `scripts/createAdmin.ts` agora encaminha
para o provisionamento local seguro `scripts/createInitialAdmin.cjs`, disponível
em `npm.cmd run admin:init -- ID_DA_CIDADE email@exemplo.com "Nome do responsável"`.
O comando foi executado após autorização para criar um administrador de teste:
`admin.teste@oestegou.invalid`, de Riacho da Cruz/RN.
As credenciais ficam em `.initial-admin.local.json`, ignorado pelo Git, e a senha
deve ser alterada no primeiro acesso. Outros administradores são criados no painel.
Use a conta de teste na opção Administrador do login e consulte sua senha somente
no arquivo privado local. Será exigida troca de senha no primeiro acesso. As
demais contas dos testes automatizados existem somente no banco separado.

## Compatibilidade e verificações

- Cliente Prisma gerado e schema validado; build TypeScript do backend passou.
- `mode: "insensitive"` é específico do conector PostgreSQL e foi substituído
  nas buscas de duplicatas e analytics. Comparações em JavaScript mantêm a
  distinção de acentos e ignoram maiúsculas/minúsculas em português. O filtro de
  analytics ocorre antes do limite de 20 resultados, preservando sua seleção.
  Isso carrega as notificações da rede de cidades em memória; avaliar paginação
  se o volume crescer significativamente.
- Os buffers de dois documentos no cadastro foram convertidos para Uint8Array
  para acompanhar a tipagem Bytes do Prisma 6, preservando o conteúdo.
- `check:local` cria um banco SQLite separado no diretório temporário do sistema,
  aplica a mesma migração e inicia uma API isolada em porta livre. Verifica CRUD,
  chaves estrangeiras, relações, Json aninhado, enums, Bytes e nomes acentuados.
  Valida login, Bearer JWT assinado, perfis, renovação, logout, rejeição de sessão
  revogada, CORS/preflight, acesso negado e endpoints administrativos/aluno/motorista.
  Não escreve fixtures ou usuários de teste em dev.db. Encerra apenas sua API
  temporária. O arquivo temporário é preservado; nenhum arquivo é excluído.
- Banco real: `PRAGMA integrity_check = ok`, `foreign_key_check` sem violações,
  histórico aplicado e `migrate diff` sem diferenças em relação ao schema.
- Frontend: build e os cinco testes passaram (data, prazo e exemplo),
  lint terminou com zero erros e avisos no código existente. Build ainda avisa sobre
  bundle grande e base Browserslist antiga; não impedem desenvolvimento.
- Frontend, `/health` da API e Prisma Studio responderam HTTP 200. URLs locais e
  chave VAPID pública foram conferidas. CORS foi validado para localhost:8080.
  Não havia navegador conectado disponível à ferramenta: a interface visual do
  Studio e os fluxos completos em navegador não puderam ser inspecionados.
  Os testes de API não equivalem à validação manual de todas as funcionalidades.

SQLite não impõe os valores de enums como um enum nativo PostgreSQL. Use valores
válidos dos enums no Studio; os tipos e validações do Prisma continuam presentes.
Consulte https://www.prisma.io/docs/orm/v6/overview/databases/sqlite .

## Retorno ao PostgreSQL

`prisma/archive/schema.postgresql.initial.prisma` preserva o schema original;
`prisma/schema.postgresql.prisma` acompanha os modelos atuais. A migração original
e o migration_lock PostgreSQL permanecem intactos; migrações novas equivalentes
foram somente preparadas no histórico PostgreSQL separado.
`prisma.postgresql.config.ts` seleciona explicitamente esses dois caminhos.

Para um retorno futuro, configure conscientemente DATABASE_URL para o banco
PostgreSQL pretendido, gere o cliente com
`npx prisma generate --config prisma.postgresql.config.ts` e confira o estado
com `npx prisma migrate status --config prisma.postgresql.config.ts` antes de
decidir por qualquer migração. Gere novamente o cliente padrão ao voltar ao SQLite.
Mudanças futuras de modelos devem atualizar os dois schemas e os históricos
de migração correspondentes, mantendo os provedores separados.
Nenhum desses comandos PostgreSQL foi executado nesta tarefa.

## Pendências

- Abrir as tarefas no VS Code para usar os terminais integrados, em vez das
  sessões independentes atualmente usadas pela ferramenta.
- Configurar SMTP quando houver provedor; por escolha do usuário, a recuperação
  administrativa permanece disponível enquanto isso.
- Revisar a lista RN e testar manualmente os fluxos visuais e as notificações push.
- Conferir a câmera no aparelho usado pelo motorista. Os fluxos principais foram
  validados no Edge real com dados temporários; QR foi mostrado e decodificado.

Atualização funcional: acessibilidade/PCD com prioridade permanente, lotação por
turno, mudança somente da volta, responsáveis, foto/CNH de motorista e troca de
senha no primeiro acesso estão implementados. Salas Socket.IO exigem token
e autorização. Cinco migrações SQLite aplicadas; veja
[ACESSIBILIDADE-E-LOTACAO.md](ACESSIBILIDADE-E-LOTACAO.md) e
[VIAGENS-POR-DATA.md](VIAGENS-POR-DATA.md).

Não foram feitos commits, push, reset de banco ou migrações em servidores remotos.

## Notificações

Consulte [NOTIFICACOES.md](NOTIFICACOES.md) para ativar push e buzina no navegador e verificar a cobertura dos eventos e dos testes.

