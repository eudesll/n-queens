# N-Queens Lab

Visualização interativa, passo a passo, da resolução do problema das N-Rainhas com múltiplos algoritmos. O padrão é o tabuleiro clássico de xadrez (8×8), com backtracking; para N grande, o algoritmo min-conflicts resolve até N = 150. Roda inteiramente no navegador e é publicado no GitHub Pages.

## Algoritmos

| Algoritmo | Ideia | Faixa recomendada |
| --- | --- | --- |
| Backtracking (bitmask) | Tenta colunas linha por linha e desfaz quando há conflito; poda O(1) com máscaras de bits | N ≤ 30 |
| Forward checking + MRV | Reduz o domínio de colunas das linhas restantes a cada posicionamento e escolhe a linha mais restrita | N ≤ 24 |
| Min-conflicts | Busca local: move uma rainha conflitante para a coluna de menor custo, com reinícios aleatórios | N ≤ 150 |
| Força bruta | Gera permutações de colunas e valida só no fim — ilustra o crescimento de N! | N ≤ 9 |

## Como funciona

- Cada solver em `src/core/solvers/` é um gerador puro de **passos imutáveis** (`place`, `remove`, `conflict`, `candidates`, `move`, `restart`, `solution`, `done`), sem depender de DOM.
- `src/engine/solver.worker.ts` executa o solver em um Web Worker e transmite lotes de passos para a página, mantendo a interface responsiva mesmo com N grande.
- `src/engine/player.ts` mantém um log reversível com checkpoints periódicos, permitindo avançar, voltar e arrastar a timeline.
- `src/render/canvasRenderer.ts` desenha em Canvas com `devicePixelRatio`, raios de ataque, candidatos, destaques de conflito e interpolação suave dos movimentos (`requestAnimationFrame`).
- `vite.config.ts` usa `base: './'`, então o build funciona em `https://<usuario>.github.io/n-queens/` sem ajustes de caminho.

## Desenvolvimento

```bash
npm install
npm run dev       # servidor local
npm test          # testes dos solvers e da reversibilidade dos passos
npm run build     # typecheck + build em dist/
npm run preview   # preview do build
```

A publicação no GitHub Pages é feita automaticamente pelo workflow `.github/workflows/deploy.yml`: a cada push em `main`/`master` ele roda os testes, gera `dist/` e publica o resultado na branch `gh-pages` (fonte do Pages em **Settings → Pages → Source: gh-pages branch**). O site fica disponível em `https://<usuario>.github.io/n-queens/`.

## Atalhos

`Espaço` reproduz/pausa · `←` / `→` passo anterior/próximo · `R` volta ao início.

## Créditos

A geometria da peça da rainha (rainha Staunton) é adaptada de [Chess qlt45.svg](https://commons.wikimedia.org/wiki/File:Chess_qlt45.svg), de Cburnett, sob licença [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
