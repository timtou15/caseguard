<div align="center">

<img src="assets/favicon.svg" width="64" alt="Logo do CaseGuard">

# CaseGuard

**Console de operações de suporte e risco: SLAs em tempo real, motor de risco PLD/KYC explicável, triagem de sanções, aprovação com quatro olhos, calibração de QA e trilha de auditoria completa.**

[![CI](https://github.com/timtou15/caseguard/actions/workflows/ci.yml/badge.svg)](https://github.com/timtou15/caseguard/actions/workflows/ci.yml)
[![Deploy](https://github.com/timtou15/caseguard/actions/workflows/pages.yml/badge.svg)](https://github.com/timtou15/caseguard/actions/workflows/pages.yml)
![Dependências](https://img.shields.io/badge/depend%C3%AAncias-0-success)
![Licença](https://img.shields.io/badge/licen%C3%A7a-MIT-blue)

### [▶ Demo ao vivo](https://timtou15.github.io/caseguard/) · [Read in English](README.md)

<img src="docs/demo.pt-BR.gif" alt="Passeio pelo CaseGuard: escudo de risco, caso crítico, segundo aprovador, mudança de regra com impacto e trilha de auditoria" width="900">

</div>

---

## Por que este projeto

Times de Suporte, Trust & Safety e FinCrime trabalham do mesmo jeito: **uma fila de casos, um relógio (SLA), uma política, uma decisão e o registro do porquê**. O CaseGuard é um console funcional construído em volta desse ciclo e mostra como eu penso operações, não só telas:

- Qual caso deve ser tratado **primeiro**? (contagem regressiva de SLA por prioridade)
- **Por que** este cliente é arriscado? (cada ponto da nota de risco vem de uma regra legível)
- Quem pode **aprovar** um caso crítico? (princípio dos quatro olhos, garantido no código)
- Como saber se o time decide de forma **consistente**? (scorecard de QA e calibração)
- Um auditor consegue **reconstruir** o que aconteceu? (trilha de auditoria só de inclusão, exportação CSV)

> Todas as pessoas, empresas, transações e registros da lista restritiva são fictícios e gerados no navegador.

## Funcionalidades

| Área | O que dá para fazer |
|---|---|
| **Painel** | SLA de 1ª resposta e de resolução, FCR, CSAT, taxa de escalonamento e backlog, comparados com o período anterior e com a meta. Tendência de criados x resolvidos, casos abertos por risco, ranking do time e lista "precisa de atenção agora". |
| **Fila de casos** | Visões salvas (meus casos, sem responsável, SLA em risco, alto risco), busca, filtros, ordenação, SLA em tempo real, atribuição em massa e navegação por teclado (`J`/`K`/`Enter`, `/`). |
| **Tela do caso** | Linha do tempo da conversa, resposta com **macros** (campos preenchidos automaticamente; envio bloqueado se faltar algum), notas internas, solicitação de documentos, escalonamento para time especialista e resolução com resultado + política + justificativa. |
| **Motor de risco** | 10 regras explicáveis: sanções/PEP por similaridade, fracionamento, conta de passagem, jurisdição de alto risco, conta nova com volume alto, alto valor, KYC incompleto, renda incompatível, velocidade e valores redondos. As transações suspeitas ficam destacadas. |
| **Quatro olhos** | Um caso *crítico* não pode ser aprovado sem um segundo aprovador sênior, que fica registrado na auditoria. |
| **Laboratório de regras** | Ative regras, mude pesos e limites e veja a **simulação de impacto** (quantos casos mudam de nível). Inclui um testador de triagem de sanções (Jaro-Winkler). |
| **Qualidade (QA)** | Scorecard ponderado com reprovação automática por erro crítico, taxa de aprovação, nota média e **calibração** entre analista e revisor. |
| **Base de conhecimento** | Playbooks (alerta de sanções, fracionamento, documentos KYC, invasão de conta, notas para auditoria, matriz de escalonamento) e macros. |
| **Trilha de auditoria** | Toda ação com autor e horário, filtros, paginação e exportação CSV protegida contra injeção de fórmulas. |
| **Experiência** | Português / inglês, tema claro / escuro, paleta de comandos (`Ctrl/⌘ + K`), layout responsivo e marcação acessível. |

## Como rodar

Requer Node.js 22+ (só para o servidor local e os testes; o app em si é estático).

```bash
git clone https://github.com/timtou15/caseguard.git
cd caseguard
npm start          # http://localhost:5173
npm test           # testes unitários
npm run check      # i18n completo + verificação de sintaxe
```

Não precisa de `npm install`: o projeto não tem dependências.

## Qualidade

- **36 testes unitários**, 99% de cobertura de linhas do motor.
- **CI a cada push** (GitHub Actions, Node 22 e 24) e **deploy contínuo** no GitHub Pages.
- **Verificação de i18n:** os dois idiomas precisam ter exatamente as mesmas 470+ chaves.
- **Acessibilidade:** landmarks semânticos, link "pular para o conteúdo", controles com rótulo, foco visível e `prefers-reduced-motion`.

Mais detalhes em [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/RISK_RULES.md](docs/RISK_RULES.md) e [docs/adr](docs/adr).

## Autor

**Luiz Carlos Gomes Cabral**, engenheiro da computação com experiência em atendimento e suporte técnico, Trust & Safety (moderação de conteúdo para plataformas Meta) e operações. Bilíngue português / inglês.

[LinkedIn](https://www.linkedin.com/in/luiz-carlos-g-431472240) · [GitHub](https://github.com/timtou15)

## Licença

[MIT](LICENSE)
