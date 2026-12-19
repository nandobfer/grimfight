# GRI-153 — Catedral Congelada

Em **Debug → Arena**, durante a preparação, escolha **Catedral Congelada**, informe `42` em **Seed visual** e aplique. Para 7×7 e 9×8 use **Montar confronto ampliado**. A seleção é temporária. Para recuperar a partida, use **Sair do teste e restaurar partida**.

## Prévia real

Os trípticos mostram Masmorra, Trono Infernal e Catedral Congelada, nessa ordem. São recortes centrais de telas de 1280×720. Os JPGs preservam a interface inteira. [Detalhe da fachada e dos encaixes no clássico](detail.webp).

| Tamanho | Canvas | WebGL | Movimento em Canvas |
|---|---|---|---|
| Clássico 5×5 | [Preparação](0-idle.webp) · [Combate](0-fight.webp) | [Preparação](0-webgl-frozen-cathedral-idle.jpg) · [Combate](0-webgl-frozen-cathedral-fight.jpg) | [Troca e luta](0-canvas-frozen-cathedral.webm) |
| Ampliado 7×7 | [Preparação](1-idle.webp) · [Combate](1-fight.webp) | [Preparação](1-webgl-frozen-cathedral-idle.jpg) · [Combate](1-webgl-frozen-cathedral-fight.jpg) | [Troca e luta](1-canvas-frozen-cathedral.webm) |
| Retangular 9×8 | [Preparação](2-idle.webp) · [Combate](2-fight.webp) | [Preparação](2-webgl-frozen-cathedral-idle.jpg) · [Combate](2-webgl-frozen-cathedral-fight.jpg) | [Troca e luta](2-canvas-frozen-cathedral.webm) |

No clássico o roteiro adiciona Ymir à partida descartável. Nos demais mapas ele já integra a demonstração. Para fotografar o contraste em Canvas e WebGL, o roteiro aciona `castAbility()` de Ymir durante a luta e pausa a cena na expansão da nova. Em WebGL, aguarda o relógio de combate, avança o tempo dos tweens por quadro renderizado e exige que o novo sprite de gelo esteja ativo, visível e com largura de pelo menos metade da arena. As telas têm tempos de combate diferentes. Os vídeos, testes de equivalência e medições seguem a batalha automática sem esse acionamento.

Na primeira revisão do clássico, os arcos repetidos nas laterais e na base apareciam deitados ou invertidos. A versão final reserva os arcos para a fachada e os contrafortes, com relevos de pedra e neve nos demais trechos. A rosácea permanece centralizada e o relógio fica à esquerda em combate. As quatro tochas aquecem os cantos em WebGL. A faixa lateral de cristais permanece visível mesmo com a neve desligada.

### Telas estreitas e seleção

Cada par de links mostra preparação e combate. Chromium headless, DPR 1, Canvas com toque emulado. Antes de cada arraste, o teste recoloca a unidade na origem e mantém a loja aberta. Usa mouse no desktop e toque emulado (`touchStart`, `touchMove`, `touchEnd`) em 390×844 e 844×390. A imagem mostra a seleção antes de soltar; depois, o teste confirma que o ponteiro foi liberado e que a unidade ocupa a última coluna da última fileira.

| Tamanho | 360×800 | 390×844 | 844×390 | Arraste até a última fileira |
|---|---|---|---|---|
| 5×5 | [Prep.](0-canvas-frozen-cathedral-idle-360.jpg) · [Luta](0-canvas-frozen-cathedral-fight-360.jpg) | [Prep.](0-canvas-frozen-cathedral-idle-390.jpg) · [Luta](0-canvas-frozen-cathedral-fight-390.jpg) | [Prep.](0-canvas-frozen-cathedral-idle-844.jpg) · [Luta](0-canvas-frozen-cathedral-fight-844.jpg) | [Desktop](0-drag-1280.jpg) · [Retrato](0-drag-390.jpg) · [Paisagem](0-drag-844.jpg) |
| 7×7 | [Prep.](1-canvas-frozen-cathedral-idle-360.jpg) · [Luta](1-canvas-frozen-cathedral-fight-360.jpg) | [Prep.](1-canvas-frozen-cathedral-idle-390.jpg) · [Luta](1-canvas-frozen-cathedral-fight-390.jpg) | [Prep.](1-canvas-frozen-cathedral-idle-844.jpg) · [Luta](1-canvas-frozen-cathedral-fight-844.jpg) | [Desktop](1-drag-1280.jpg) · [Retrato](1-drag-390.jpg) · [Paisagem](1-drag-844.jpg) |
| 9×8 | [Prep.](2-canvas-frozen-cathedral-idle-360.jpg) · [Luta](2-canvas-frozen-cathedral-fight-360.jpg) | [Prep.](2-canvas-frozen-cathedral-idle-390.jpg) · [Luta](2-canvas-frozen-cathedral-fight-390.jpg) | [Prep.](2-canvas-frozen-cathedral-idle-844.jpg) · [Luta](2-canvas-frozen-cathedral-fight-844.jpg) | [Desktop](2-drag-1280.jpg) · [Retrato](2-drag-390.jpg) · [Paisagem](2-drag-844.jpg) |

Em retrato no 9×8, as instruções de venda e armazenamento junto aos NPCs ficam parcialmente fora da tela durante o arraste. A seleção e a última casa permanecem acessíveis. O enquadramento e os textos dos NPCs são compartilhados entre temas e ficaram inalterados. A validação em celular físico e GPU dedicada permanece pendente.

### Qualidade no 9×8

| Renderizador | Econômico | Normal | Alto |
|---|---|---|---|
| Canvas | [Imagem](2-canvas-frozen-cathedral-low.jpg) | [Imagem](2-canvas-frozen-cathedral-idle.jpg) | [Imagem](2-canvas-frozen-cathedral-high.jpg) |
| WebGL | [Imagem](2-webgl-frozen-cathedral-low.jpg) | [Imagem](2-webgl-frozen-cathedral-idle.jpg) | [Imagem](2-webgl-frozen-cathedral-high.jpg) |

## Medição

O ensaio reutiliza `benchmark` de GRI-109. Um navegador por vez, sem gravação, Linux compartilhado, Chromium headless, 1280×720, DPR 1, Normal, 7×7, 12 aliados e 9 inimigos. O relógio do Phaser e o dos tweens avançam juntos. Após 30 quadros de aquecimento, o monitor coleta 240 quadros do motor em 4 s simulados. `elapsed` mede tempo de parede; `renderCpu` mede submissão na CPU. `ms` mede a aplicação síncrona, incluindo o retorno imediato da Masmorra já ativa. Os JSONs incluem a carga do host, a sequência de eventos e as contagens de recursos.

| Renderizador | Tema | FPS | Média / P95 / P99 (ms) | Aplicação (ms) |
|---|---|---:|---|---:|
| [Canvas](bench-canvas.json) | Masmorra | 40,45 | 24,7 / 66,7 / 150,0 | 0,1 |
| Canvas | Trono Infernal | 38,40 | 26,0 / 83,3 / 149,9 | 1,9 |
| Canvas | Catedral Congelada | 48,00 | 20,8 / 33,4 / 116,6 | 2,3 |
| [WebGL SwiftShader](bench-webgl.json) | Masmorra | 1,53 | 653,3 / 1299,9 / 2466,6 | 0,3 |
| WebGL SwiftShader | Trono Infernal | 3,39 | 294,8 / 433,4 / 583,4 | 96,1 |
| WebGL SwiftShader | Catedral Congelada | 1,48 | 676,6 / 1399,9 / 1950,0 | 41,0 |

O WebGL usou ANGLE/Vulkan com SwiftShader em CPU. A janela da Catedral durou 162,39 s reais em WebGL e 5,02 s em Canvas. A carga do servidor variou entre as amostras; estes dados são insuficientes para classificar a velocidade dos temas ou afirmar estabilidade a 60 FPS. O shader recebeu de 6 a 10 luzes nos três temas, incluindo as quatro tochas em todos os 240 quadros. No WebGL a restauração após 22 trocas manteve os 73 ouvintes da cena e os 80 do EventBus. As luzes transitórias podem expirar durante as trocas.

No Canvas, os três confrontos tiveram os mesmos 178 eventos, 13 timers e 46 tweens ao fim da janela. Na Catedral, 22 trocas de tema, qualidade e seed seguidas da restauração mantiveram uma composição, 192 texturas, 241 objetos, 17 sprites atmosféricos ativos, 71 ouvintes da cena e 80 do EventBus. As quatro tochas continuam registradas mesmo em Canvas. O [inventário](../gri-109/inventory.json) registra 924×1657 px, 668.676 bytes de PNG e 5,84 MiB RGBA adicionais residentes para o novo tema.

## Reprodução

Com Chromium, FFmpeg do Playwright e `playwright-core` disponíveis, na raiz:

```sh
pnpm atlas:arenas --check
pnpm test game-arena
pnpm dev-nolog --port 7513 --strictPort
```

Em outro terminal, também na raiz:

```sh
ARENA_SHOTS=docs/evidence/gri-153 PREVIEW_URL=http://localhost:7513 pnpm exec node --test __tests__/game-arena/Arena.browser.test.cjs
```

Na pasta `docs/evidence/gri-153`, executar separadamente:

```sh
pnpm exec node capture.cjs
pnpm exec node capture.cjs --webgl
pnpm exec node capture.cjs --video
pnpm exec node capture.cjs --bench
pnpm exec node capture.cjs --bench --webgl
```
