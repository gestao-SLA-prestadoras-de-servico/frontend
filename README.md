# FlowSLA - Frontend

Bem-vindo ao repositório de frontend do **FlowSLA** - um sistema para automatizar o controle de prazos, evidências e histórico de atendimento relacionados a SLAs (Service Level Agreements), voltado especialmente para empresas prestadoras de serviços técnicos de pequeno e médio porte.

## Qual é o propósito desse repositório?

Este repositório é responsável pelo frontend do **FlowSLA**, incluindo a implementação da interface da aplicação, páginas, componentes, fluxos de navegação e demais recursos relacionados à experiência do usuário, além das documentações específicas do frontend.

## Stack

| Ferramenta                                    | Versão |
| --------------------------------------------- | ------ |
| [Angular](https://angular.dev/)               | 21.2.0 |
| [TypeScript](https://www.typescriptlang.org/) | 5.9.2  |
| [TailwindCSS](https://tailwindcss.com/)       | 4.1.12 |
| [RxJS](https://rxjs.dev/)                     | 7.8.0  |
| [Vitest](https://vitest.dev/)                 | 4.0.8  |
| [Playwright](https://playwright.dev/)         | 1.63.0 |
| [ESLint](https://eslint.org/)                 | 10.3.0 |

## Como executar o projeto

> [!IMPORTANT]
>
> Requisitos:
>
> - Node.js - v20+
> - npm - v11+

Antes de tudo, instale as dependências com:

```bash
npm install
```

### Execução do modo de desenvolvimento:

```bash
npm run dev
```

Para explorar o shell FLOWSLA com dados fictícios, abra `/app/gestor`, `/app/tecnico` ou `/app/cliente`. O seletor de perfil muda a navegação local. Escopo e roteiro: [FRONTEND 04 — Layout dos três perfis](docs/FRONTEND_04_LAYOUT.md).

### Execução do modo de produção (build):

Primeiro construa a aplicação:

```bash
npm run build
```

Agora rode com:

```bash
npm run serve:ssr:frontend
```

### Scripts disponíveis

| Script                  | Descrição                                                        |
| ----------------------- | ---------------------------------------------------------------- |
| `npm run dev`           | Inicia o servidor de desenvolvimento em `http://localhost:4200`. |
| `npm run build`         | Gera o build de produção.                                        |
| `npm test`              | Executa os testes unitários em modo watch.                       |
| `npm run test:ci`       | Executa os testes unitários uma vez (CI).                        |
| `npm run test:coverage` | Executa os testes com relatório de cobertura.                    |
| `npm run mutacao`       | Executa os testes de mutação (Stryker); ver `docs/TESTES_DE_MUTACAO.md`. |
| `npm run lint`          | Executa o ESLint.                                                |
| `npm run typecheck`     | Valida os tipos da aplicação e dos testes com `tsc --noEmit`.    |
| `npm run format`        | Formata o projeto com Prettier.                                  |
| `npm run e2e`           | Executa os testes da interface pública em Chromium.              |
| `npm run e2e:integrated` | Executa as jornadas com o backend, Keycloak e MS reais.          |

### Como executar os testes

#### Para executar testes unitários, rode

```bash
npm run test
```

Para execução única (CI) ou com cobertura:

```bash
npm run test:ci
npm run test:coverage
```

#### Para executar testes E2E

A suíte da interface pública inclui HTML sem JavaScript, teclado, foco, tamanhos de tela e movimento reduzido. O comando faz o build SSR e serve a aplicação na porta 4200.

```bash
npx playwright install --with-deps chromium
npm run e2e
```

Para as jornadas integradas, coloque `frontend`, `backend` e `ms-notifications` no mesmo diretório. Use Docker com Compose 2.24.4 ou superior e deixe livres as portas 4200, 8080, 8081, 8082 e 8025. O executor cria um projeto Compose descartável, sobe os serviços com credenciais sintéticas, executa Playwright e recolhe os logs em `e2e-artifacts/`. O HTML e os traces de falhas ficam em `playwright-report/` e `test-results/`.

```bash
npm run e2e:integrated
npx playwright install --with-deps firefox webkit
E2E_BASE=main npm run e2e:integrated
```

#### CI integrado

Os três repositórios públicos usam o token padrão do GitHub Actions. Se algum repositório passar a exigir acesso privado, instale um GitHub App com permissão de leitura de conteúdo nos três repositórios. Configure `E2E_APP_ID` como variável e `E2E_APP_PRIVATE_KEY` como segredo de Actions para os três. Com o App configurado, PRs de forks passam por uma branch interna revisada para acessar a credencial. O workflow publica a combinação de commits no resumo da execução.

PRs para `develop` usam o merge do PR e resolvem os dois SHAs irmãos em `develop` uma vez. PRs para `main` usam os SHAs configurados em `E2E_RELEASE_FRONTEND_SHA`, `E2E_RELEASE_BACKEND_SHA` e `E2E_RELEASE_MS_SHA` para os repositórios irmãos. Sempre que esses SHAs mudarem, execute novamente o workflow **E2E integrado** para cada PR de release aberto. O disparo manual aceita o número do PR interno e busca o merge vigente. Confira no resumo se os três SHAs correspondem à combinação aprovada antes de liberar o merge.

Valide primeiro o piloto do frontend em `develop` e disponibilize o executor nessa branch para os PRs do backend e do MS. Depois de validar as combinações das duas bases, torne obrigatório o check **Jornadas integradas** nos três repositórios.

## Estrutura de pastas

```bash
.
├── angular.json
├── e2e # Testes End-to-End (E2E)
│   ├── helpers/
│   ├── integrated/
│   │   ├── fixtures.ts
│   │   └── journeys.spec.ts
│   ├── landing-redesign.spec.ts
│   ├── landing.spec.ts
│   ├── scroll-motion.spec.ts
│   └── tsconfig.json
├── eslint.config.js # Configuração das regras do ESLint
├── package.json
├── package-lock.json
├── playwright.config.ts # Configuração do Playwright
├── public
│   └── favicon.ico
├── README.md
├── scripts/
│   └── e2e/ # Executor e configuração do ambiente integrado
├── src # Código-fonte da aplicação
│   ├── app
│   │   ├── core # Serviços, guards e interceptors globais
│   │   ├── features
│   │   │   └── landing
│   │   │       ├── components # Componentes da landing
│   │   │       ├── landing.html
│   │   │       ├── landing.spec.ts
│   │   │       └── landing.ts
│   │   ├── shared
│   │   │   └── ui # Diretivas visuais reutilizáveis
│   │   ├── app.config.server.ts
│   │   ├── app.config.ts
│   │   ├── app.html
│   │   ├── app.routes.server.ts
│   │   ├── app.routes.ts
│   │   ├── app.spec.ts
│   │   └── app.ts
│   ├── testing # Helpers compartilhados de teste
│   │   └── helpers.ts
│   ├── index.html
│   ├── main.server.ts # Ponto de entrada da aplicação no servidor
│   ├── main.ts # Ponto de entrada da aplicação no navegador
│   ├── server.ts # Configuração do servidor para SSR
│   └── styles.css # Estilos globais da aplicação
├── tsconfig.app.json
├── tsconfig.json
└── tsconfig.spec.json


```

<!-- ADICIONAR TABELA EXPLICATIVA DA DOCUMENTAÇÃO DO FRONTEND -->

## Repositórios relacionados

| Repositório                                                             | Função             |
| ----------------------------------------------------------------------- | ------------------ |
| [docs](https://github.com/gestao-SLA-prestadoras-de-servico/docs)       | Documentação geral |
| [backend](https://github.com/gestao-SLA-prestadoras-de-servico/backend) | Backend do projeto |

## Autores

|                                                                                                                         |                                                                                                                                |                                                                                                                                     |
| :---------------------------------------------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------------------------------------------: | :---------------------------------------------------------------------------------------------------------------------------------: |
|                <img src="https://github.com/genzo-dev.png" alt="Gabriel Enzo (genzo-dev)" width="160"/>                 |                        <img src="https://github.com/LuisF3L1P3dev.png" alt="Luis Felipe" width="160"/>                         |                                <img src="https://github.com/rangelro.png" alt="Rangel" width="160"/>                                |
|                                              **Gabriel Enzo (genzo-dev)**                                               |                                                        **Luis Felipe**                                                         |                                                             **Rangel**                                                              |
|                                           <sub>Fullstack web developer</sub>                                            |                                               <sub>Fullstack web developer</sub>                                               |                                                 <sub>Fullstack web developer</sub>                                                  |
| <a href="https://www.linkedin.com/in/genzo-dev/">💼 LinkedIn</a> · <a href="https://github.com/genzo-dev">🐙 GitHub</a> | <a href="https://www.linkedin.com/in/luisfelipe15/">💼 LinkedIn</a> · <a href="https://github.com/LuisF3L1P3dev">🐙 GitHub</a> | <a href="https://www.linkedin.com/in/rangel-rocha-779139228/">💼 LinkedIn</a> · <a href="https://github.com/rangelro">🐙 GitHub</a> |
