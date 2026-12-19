# GRI-173 · Loja, taverna e baú no Arena Rig

Na prévia, abra `</>` → **Arena**, escolha **Tema** e clique em **Aplicar arena**. Os quatro conjuntos coexistem na mesma versão do jogo. A seleção dura a sessão. As capturas `session-*` mostram o mesmo confronto ampliado, com seed visual 42, sem reiniciar a cena entre as quatro escolhas.

| Tema | Antes, 5×5 | Depois, 5×5 | Mesma partida, 9×8 |
|---|---|---|---|
| Masmorra | [Antes](before-0-dark-dungeon-idle-1280.jpg) | [Depois](canvas-0-dark-dungeon-idle-1280.jpg) | [Ver](session-dark-dungeon.jpg) |
| Trono Infernal | [Antes](before-0-infernal-throne-idle-1280.jpg) | [Depois](canvas-0-infernal-throne-idle-1280.jpg) | [Ver](session-infernal-throne.jpg) |
| Catedral Congelada | [Antes](before-0-frozen-cathedral-idle-1280.jpg) | [Depois](canvas-0-frozen-cathedral-idle-1280.jpg) | [Ver](session-frozen-cathedral.jpg) |
| Floresta Esquecida | [Antes](before-0-forgotten-forest-idle-1280.jpg) | [Depois](canvas-0-forgotten-forest-idle-1280.jpg) | [Ver](session-forgotten-forest.jpg) |

![Loja, taverna e baú na ordem da tabela, em resolução de atlas](pieces.png)

## Interações

- [Troca de tema no menu de debug](themes.webm), com reprodução acelerada em 1,5×. [Arraste e recebimentos](deposits.webm), em velocidade real. Os trechos vêm de uma gravação contínua de `interactions.cjs` em Chromium. O navegador usa renderização por software e pode perder fluidez sob carga.
- [Guardar](drop-tavern.jpg) levou a reserva de 2 para 3 e o inventário de 4 para 5. [Vender](drop-shopkeeper.jpg) aumentou o ouro de 50 para 51 e o inventário de 5 para 6. Dois depósitos distintos e nenhum evento de abertura dos estabelecimentos. [Medições](actions.json).
- [Abrir por toque](open.jpg) e [trocar de tema com dois voos](deliveries.jpg): o roteiro inicia duas cópias visuais de itens já guardados, troca de arena durante o voo, abre o painel e verifica a tampa e a contagem até o combate. Também simula a ausência de um quadro de tampa e verifica que a composição e os controles anteriores continuam ativos.
- Em 20 trocas, a medição de `Arena.browser.test.cjs` antes/depois foi idêntica: 1 composição, 0 luzes, 12 timers, 0 tweens, 237 objetos na lista de exibição, 71 ouvintes na cena e 80 no EventBus. A comparação de combate controlado incluiu colisores, eventos, itens, ouro, vidas, estado e próximo sorteio do RNG.

## Revisão 1

- `touch deposits` emula o arraste por toque em 390×844. Verifica a reserva a 1× e a venda a 4× com equipamentos, conferindo o evento único por unidade, os IDs dos depósitos, ouro, reserva e inventário. Verifica também que nenhum painel é acionado e que um quadro renderizado mostra a tampa aberta antes da chegada.
- `interactive lighting and theme anchors` desloca as placas em sentidos opostos e confere a posição da moeda. Compara a iluminação das partes móveis com a base na Catedral Congelada: [WebGL](lighting-webgl.jpg) e [Canvas](lighting-canvas.jpg). As duas capturas são posteriores à correção de iluminação; a matriz abaixo registra a entrega inicial.
- `InventoryBagInitialization` troca a posição de chegada durante dois voos simultâneos e confere onde cada cópia pousa.

## Cobertura e reprodução

O arraste até a última casa foi registrado com a loja aberta em [desktop](2-drag-1280.jpg), [retrato](2-drag-390.jpg) e [paisagem](2-drag-844.jpg). O caso `9×8: select and swap occupied edge cells` verifica também o sentido inverso, comparando as posições das unidades nas duas casas ocupadas após redimensionar. A câmera reserva a altura do painel medida no navegador.

Os nomes seguem `renderizador-preset-tema-estado-largura.jpg`. Presets `0`, `1` e `2` correspondem a 5×5, 7×7 e 9×8. `idle` e `fight` indicam preparação e combate. `before` registra a referência Canvas de `4a0f4216`. Canvas: 1280×720, 360×800, 390×844 e 844×390; WebGL: 1280×720. `high` e `low` registram Alto e Econômico no tabuleiro maior; a matriz principal usa Normal. O toque é emulado no Chromium. Não houve ensaio em celular físico.

Execute na raiz, com `playwright-core` e os binários correspondentes de Chromium e FFmpeg disponíveis. Use `NODE_PATH` se o Playwright estiver fora do projeto. Na coleta foi usada a imagem `mcr.microsoft.com/playwright:v1.65.1-noble`, com a prévia Vite do worktree acessível pela rede do host.

```sh
pnpm dev-nolog --port 7613 --strictPort
# Em outro terminal:
export PREVIEW_URL=http://localhost:7613
pnpm exec node docs/evidence/gri-173/capture.cjs canvas
pnpm exec node docs/evidence/gri-173/capture.cjs webgl
pnpm exec node docs/evidence/gri-173/interactions.cjs
pnpm exec node docs/evidence/gri-173/board.cjs
ARENA_SHOTS=docs/evidence/gri-173 pnpm exec node --test __tests__/game-arena/Arena.browser.test.cjs
pnpm atlas:arenas --check
pnpm test game-arena game-items game-systems game-scene game-run PlayerTeamBenchFlows CharacterCountFlows CreatureBarsBelowBag
```

Para reproduzir o antes, aponte `PREVIEW_URL` para a base e use `capture.cjs before`. `interactions.cjs` grava o vídeo integral em `interactions.webm`. Os pontos de corte dependem do tempo de carregamento da prévia.

## Atlas

O [inventário do exportador](../gri-109/inventory.json) contém dimensões e bytes PNG, JSON e RGBA. A conferência por nome comparou as linhas RGBA do recorte anterior e do novo após reempacotar. Todos os 333 recortes anteriores permaneceram idênticos: 61 da Masmorra, 80 do Trono Infernal e 96 em cada um dos demais. Isso inclui cantos, materiais, `dust` e `crack`; neve e folhas mantiveram seus desenhos próprios. A geração das peças de canto, o tratamento de luz e `riverGlow` ficaram intactos. Cada tema recebeu 33 recortes: três bases, doze poses por estabelecimento e seis fases da tampa.
