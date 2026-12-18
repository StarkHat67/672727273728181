# F1 APEX — Simulador de Carreira

Simulador completo de carreira de automobilismo no navegador (**Kart → F4 → F3 → F2 → F1**), desenvolvido em React, TypeScript, Vite e Tailwind CSS com interface em português (pt-BR).

## Funcionalidades principais

- **Criação de piloto e Modo Ironman**: escolha nome, número, nacionalidade, pintura do capacete, personalidade e dificuldade (`Casual`, `Piloto`, `Lenda`).
- **Fim de semana completo**: treinos livres, classificação eliminatória (`Q1 → Q2 → Q3`), seleção de composto inicial, largada com 5 luzes, corrida volta a volta com clima dinâmico, Safety Car, VSC, bandeira vermelha, regra dos dois compostos secos (`F4–F1`), duelos, rádio da equipe e mini-game de pit stop.
- **Gestão de carreira**: evolução de habilidades com XP, centro de P&D (peças compartilhadas ou exclusivas), instalações da sede, contratos plurianuais com metas e cláusulas de saída, eventos narrativos e Modo Dono de Equipe após título na F1.
- **Persistência local**: todos os saves e configurações são armazenados localmente no `localStorage` do navegador, com exportação e importação em `.json` (exceto no Modo Ironman).

## Como executar localmente

Não é necessária nenhuma variável de ambiente ou chave de API.

```bash
npm install
npm run dev
```

Para gerar a build de produção e checar tipos:

```bash
npm run lint
npm run build
```

Para rodar as suítes de verificação do motor:

```bash
npx tsx scripts/balance-sim.ts
npx tsx scripts/qa-extra.ts
```

## Aviso legal

Este é um projeto de fã sem fins lucrativos e sem qualquer afiliação, patrocínio ou endosso oficial da Fórmula 1, FIA, equipes ou pilotos reais. Para eventual uso comercial, os nomes de equipes, pilotos e marcas reais devem ser substituídos por nomes fictícios.
