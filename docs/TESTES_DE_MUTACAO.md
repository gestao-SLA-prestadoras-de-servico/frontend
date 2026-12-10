# Testes de [test - 06] Testes de mutação (frontend)

**Data.** 09/12/2026  
**Branch.** `test/mutacao-stryker-ci`

## O que é e o que foi configurado

O Stryker altera o código de produção (operadores aritméticos, lógicos e de igualdade, condicionais, textos, blocos) e roda os testes a cada alteração, chamada de mutante. Mutante que derruba algum teste está **morto**; o que passa despercebido **sobreviveu**. O **escore** é a proporção de mutantes mortos.

- **Ferramenta:** Stryker Mutator 10 (`@stryker-mutator/core` e `@stryker-mutator/vitest-runner`), com `coverageAnalysis: perTest`.
- **Por que um Vitest separado:** o `ng test` usa o builder `@angular/build:unit-test`, que o Stryker não integra oficialmente. Por isso a mutação usa `vitest.mutacao.config.ts`, com os specs que **não** usam `TestBed`, e um setup que carrega `@angular/compiler`.
- **Alvos (`stryker.config.json`):** `core/api/paginacao.ts`; em `features/workspace/gestor/data`: `manager-dashboard`, `manager-report`, `manager-report-period`, `company-form`, `company-store`, `contract-store` e `sla-policy-data`; `technician/technician-data.ts` e `client/data/client-data.ts`.
- **Specs usados:** `paginacao`, `cadastros`, `manager-dashboard`, `manager-report`, `manager-report-period`, `technician-data` e `client-data` (34 testes).
- **Limiar:** `thresholds.break = 50`; abaixo disso o comando termina com erro.
- **Relatório:** HTML e JSON em `reports/mutation/` (ignorado pelo git).

## Como rodar

| Onde | Comando |
| --- | --- |
| Local | `npm ci` e depois `npm run mutacao` |
| CI | workflow `Testes de mutação` (`.github/workflows/mutacao.yml`), **somente manual**. Publica o artifact `relatorio-mutacao-stryker` e a tabela no resumo da execução |

## Resultado do baseline

Execução em Linux com Node 22.23 (a CI usa Node 24), sem alterar nenhum teste. Duração: 2 min 35 s.

| Arquivo | Escore |
| --- | ---: |
| `core/api/paginacao.ts` | 100% |
| `manager-report.ts` | 92% |
| `manager-report-period.ts` | 76% |
| `manager-dashboard.ts` | 71% |
| `contract-store.ts` | 70% |
| `technician-data.ts` | 48% |
| `client-data.ts` | 45% |
| `company-store.ts` | 44% |
| `sla-policy-data.ts` | 44% |
| `company-form.ts` | 31% |
| **Total** | **53% (52,87)** |

Totais: 592 mutantes avaliados, 313 mortos, 186 sobreviventes, 93 sem cobertura e 1 mutante com erro, que o Stryker ignora no escore. Dos mutantes cobertos, 63% foram mortos.

**Pendências que o baseline mostra:**

- O escore está subestimado em `sla-policy-data.ts` e `company-store.ts`, cujos specs com `TestBed` (por exemplo `sla-policy-data.spec.ts`) ficaram fora desta fase.
- `company-form.ts` (31%) e `technician-data.ts` (48%): sobrevivem mutações em constantes, como a lista de estados de evidência e o limite de 10 MB.
- `core/guards/papel.guard.ts`, que controla o acesso por papel, não tem spec e por isso não entrou na mutação.

## O que foi testado

| O que foi testado | Como | Esperado | Obtido | Status |
| --- | --- | --- | --- | --- |
| Vitest enxuto | `npx vitest run --config vitest.mutacao.config.ts` | Os 7 specs sem `TestBed` passam | 7 arquivos e 34 testes passaram; sem o setup do compilador, 2 specs falhavam com erro de JIT | Passou |
| Baseline | `npm run mutacao` | Relatório com escore por arquivo | 592 mutantes, escore de 52,87%, tabela acima | Passou |
| Limiar reprova a execução | Cópia da configuração com `break: 60` | Falhar, pois o escore é 52,87% | `Final mutation score 52.87 under breaking threshold 60`, saída com código 1 | Passou |
| Lint e tipos | `npm run lint` e `npm run typecheck` com os arquivos novos | Sem erros | Passaram | Passou |
| Sintaxe do workflow | Leitura do YAML | Gatilho apenas `workflow_dispatch` | Conferido | Passou |
| Execução do workflow no GitHub Actions | Não executado | Rodar no runner | O botão só aparece na aba Actions depois que o arquivo estiver na `main` | Não verificado |
| Testes com `TestBed` | Fora desta fase | Rodar via builder do Angular | Não verificado | Não verificado |
