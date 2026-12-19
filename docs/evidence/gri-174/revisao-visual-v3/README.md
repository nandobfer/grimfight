# GRI-174 · Pátio compacto

## Abertura e redimensionamento

[Gravação da partida nova e retomada](abertura.webm) · [Amostras por quadro](abertura.json) · [Referência v2](v2.json) · [Medição v3](v3.json)

Chromium, Canvas, toque emulado, 360 × 800. O teste de abertura acompanhou as cinco figuras em repouso, nomes, preços, identidade das ofertas e ouro por 30 segundos na partida nova e por mais 30 após recarregar e continuar o save. A consulta ao fim de cada intervalo não requer recolher a loja.

No teste de comparação, um deslocamento CSS alternado de meio pixel no canvas provocou oito notificações de escala em cerca de quatro segundos, sem mudança das dimensões lógicas. Em `1e3012c7` cada notificação substituiu o grupo e iniciou nova caminhada. Na v3 as oito preservaram o grupo e o sprite em repouso. A rotação e a troca de resolução também mantiveram a identidade do recruta. A posição do canvas foi manipulada para reproduzir o gatilho; a causa do deslocamento no Chrome do Android físico ainda depende da avaliação da prévia.

## Dimensões em pixels lógicos

Mesmo conjunto de recrutas nas duas versões. A coluna figura mede a projeção do quadro lógico de 64 pixels, incluindo a margem transparente. A profundidade lateral vai do início do piso ao fim da extensão. A altura adicional é o espaço vertical reservado pelo enquadramento. Os relatórios registram as doze resoluções e a comparação automática das três medidas.

| Tela | Altura adicional v2 → v3 | Profundidade lateral v2 → v3 | Figura v2 → v3 | Capturas |
|---|---:|---:|---:|---|
| 360 × 800 | 348 → 174 | — | 70,68 → 35,34 | [v2](v2-360-800.png) · [v3](v3-360-800.png) |
| 360 × 670 | 291,45 → 145,725 | — | 59,52 → 29,76 | [v2](v2-360-670.png) · [v3](v3-360-670.png) |
| 800 × 360 | 48 → 24 | 242 → 121 | 50,84 → 25,42 | [v2](v2-800-360.png) · [v3](v3-800-360.png) |
| 640 × 360 | 48 → 24 | 242 → 121 | 50,84 → 25,42 | [v2](v2-640-360.png) · [v3](v3-640-360.png) |
| 640 × 200 | 48 → 24 | 174 → 87 | 8,68 → 4,34 | [v2](v2-640-200.png) · [v3](v3-640-200.png) |
| 1280 × 720 | 86 → 43 | 340 → 170 | 108,5616 → 54,2808 | [v2](v2-1280-720.png) · [v3](v3-1280-720.png) |

### Rodada 1 — correções da v3

A tabela acima registra a entrega anterior à revisão. Em paisagem lateral abaixo de 360 px de altura, a escala das figuras e a profundidade das laterais agora priorizam a leitura. A reserva vertical adicional segue em 24 px. Em 640 × 200, o quadro passou de 4,34 para 36 px, a profundidade lateral de 87 para 147 px e o alvo de toque de 31 para 51 px de altura. Conferi as silhuetas no tamanho de jogo e o avanço do quadro de repouso dos cinco recrutas em Chromium:

- 640 × 200: [primeiro quadro observado](paisagem-200.png) e [repouso](paisagem-200-idle.png), em duas fileiras.
- 640 × 140: [primeiro quadro observado](paisagem-140.png) e [repouso](paisagem-140-idle.png), em uma fileira. O sino passa para a lateral e Lutar tem 44 px de largura. O teste iniciou combate por toque com loja aberta e por clique com loja recolhida.

O roteiro `../touch.cjs` cruza a borda de B para C em 6 px de deslocamento e exige que A continue selecionada antes de testar consulta e arraste por ID. `RunSceneFlows` retoma seis ofertas válidas duas vezes, confere as cinco primeiras em ordem com o lugar vendido e uma única escrita de reparo.

`bounds.cjs` mede após o desenho os retângulos de nome, preço e moeda das cinco ofertas e a moeda do sino. Verifica também o destino no centro de cada alvo comercial nas treze resoluções dos tabuleiros 5 × 5, 7 × 7 e 9 × 8. Passaram as 39 combinações em [Canvas](bounds-canvas.json) e as 39 em [WebGL](bounds-webgl.json). As capturas `canvas-*` e `webgl-*` percorrem os oito temas, com a reserva cheia e paginação.

### Rodada 2 — acesso ao quinto recruta

Em 640 × 140, o botão recolhido do gráfico terminava em y = 94 e interceptava o toque em (600; 88,6). [Após o ajuste](paisagem-140-grafico.png), o botão termina em y = 70 e a área da oferta começa em y = 83. No Chromium com toque emulado, `Arena.browser.test.cjs` consulta a quinta oferta pela cabeça, fecha a ficha e arrasta pelo mesmo ponto até a reserva. Confere o ID, o débito e a abertura do gráfico pelo botão.

## Operações

- [Compras, reserva, ficha, combate e retomada](operacoes.webm) · [Toque e seleção individual](toque.json) · [Fusões](fusoes.json).
- [Venda com mouse](venda-mouse.webm) e [com toque](venda-toque.webm). Os relatórios de [mouse](venda-mouse.json) e [toque](venda-toque.json) comparam formação, ofertas, ouro, reserva e itens antes e depois de cada soltura. A venda usa uma unidade equipada com colete. A recusa de remoção e a presença de um inventário bloqueador são simuladas no teste. Ao continuar com a formação vazia o jogo concede uma nova unidade inicial: o teste compara os IDs para garantir que nenhum vendido retornou.
- [Contagem de recursos](estabilidade.json) antes e depois de 20 alternâncias da taverna: mesmos objetos, sprites, texturas, animações, corpos, tweens, timers, listeners e interativos.

## Verificação

Os 208 testes focados passaram. Na regressão completa com `pnpm test --maxWorkers=3 --testTimeout=60000`, passaram 5.717 casos e 56 foram ignorados. Os 11 cenários selecionados de `Arena.browser.test.cjs` passaram em execuções separadas, incluindo troca de tema, troca de casas nas bordas, entrada interrompida por notificações equivalentes, depósitos, controles em paisagem e vendas.

`pnpm build-nolog` passou. O TypeScript padrão registrou 29 diagnósticos TS6133 fora da alteração. `pnpm exec tsc --noEmit --noUnusedLocals false --noUnusedParameters false` passou. O analisador do editor reportou que não encontrava `./PreparationHud`; a resolução direta do TypeScript pelo `tsconfig.json` encontrou o módulo no próprio worktree.

## Reprodução

Com `pnpm dev-nolog --port 7614 --strictPort`, Chromium e `playwright-core` acessível pelo `NODE_PATH`, executar desta pasta com `PREVIEW_URL=http://localhost:7614`. O roteiro `compact.cjs` compara com o arquivo de referência `v2.json`; a captura v2 foi feita antes das alterações no jogo. Os vídeos registram a execução no servidor compartilhado, com tempo de carregamento variável.

```sh
pnpm exec node opening.cjs
COMPACT=v3 pnpm exec node ../capture.cjs
pnpm exec node bounds.cjs
WEBGL=1 pnpm exec node bounds.cjs
TOUCH=1 pnpm exec node ../capture.cjs
MERGES=1 pnpm exec node ../capture.cjs
CONTINUE_RUN=1 RECORD=1 pnpm exec node ../capture.cjs
MATRIX=1 pnpm exec node ../capture.cjs
WEBGL=1 MATRIX=1 pnpm exec node ../capture.cjs
COURT_REPORT=. pnpm exec node --test --test-name-pattern='courtyard' ../../../../__tests__/game-arena/Arena.browser.test.cjs
```
