# GRI-157 · Vazio Abissal

## Revisão 1

- **Céu:** a sombra do relógio se dissipa antes das juntas. Compare os segmentos superiores com a atmosfera oculta, seed 42: [5×5](canvas-0-static.jpg), [7×7](canvas-1-static.jpg) e [9×8](canvas-2-static.jpg).
- **Taverna:** o canto sudoeste e o primeiro segmento sul mostram partes da mesma ponte. [Clássico em 360×800](canvas-0-idle-360.jpg) e [durante o arraste](video-2-tavern.jpg). O arco e os dois apoios ficam à direita da fachada. O alvo interativo permanece na taverna.
- **Iluminação:** [Canvas](lighting-abyssal-void-canvas.jpg) e [WebGL](lighting-abyssal-void-webgl.jpg). O teste verifica a seleção, as texturas dos três controles, os deslocamentos das placas e a correspondência com o pipeline do fundo em cada tema. `ARENA_THEME` filtra as capturas salvas. A Catedral continua na matriz de testes.
- `pnpm atlas:arenas --check`, 259 testes do Arena Rig e [casos de navegador afetados](browser-review.txt). Os doze arquivos dos seis temas anteriores conservaram os hashes. Os resultados completos, métricas e vídeos de toque da primeira entrega permanecem como histórico.

Para reproduzir as conferências específicas, com o ambiente descrito abaixo:

```sh
D=docs/evidence/gri-157
REVIEW=1 sh "$D/chromium.sh" "$D/capture.cjs" canvas
REVIEW=1 sh "$D/chromium.sh" "$D/capture.cjs" webgl
sh "$D/chromium.sh" --test --test-name-pattern='interactive lighting|abyssal-void' __tests__/game-arena/Arena.browser.test.cjs
```

## Comparação

Base: `a4061626`. Em **Debug → Arena**, escolha **Vazio Abissal**, informe `42` em **Seed visual** e aplique na preparação. Para reproduzir a comparação, alterne para Masmorra e Trono Infernal mantendo o tamanho, a formação e a seed.

![Masmorra, Trono Infernal e Vazio Abissal na mesma formação](comparison.webp)

Na [sala sem atmosfera](canvas-2-static.jpg), as estrelas e os fragmentos continuam visíveis. Compare [Econômico](canvas-2-low.jpg), [Normal](canvas-2-normal.jpg) e [Alto](canvas-2-high.jpg). A primeira revisão motivou faces mais largas na borda e a abertura da fenda. Na segunda, a placa direita cobria metade do fecho fechado: o teste das duas faces da ametista falhou no atlas anterior e passou com a placa esquerda desenhada por último.

![Fachada, abismo, piso, cofre, entrada da taverna e banca em detalhe](details.png)

## Capturas no jogo

Chromium headless no Linux, imagem Playwright `v1.65.1-noble`, DPR 1. Os arquivos `canvas-{índice}-{idle|fight}-{largura}.jpg` cobrem 1280×720, 360×800, 390×844 e 844×390 com toque emulado. `webgl` usa SwiftShader em 1280×720. Os índices seguem os presets da cena.

| Tamanho | Desktop | Retrato | Paisagem | WebGL |
|---|---|---|---|---|
| 0 · 5×5 | [Preparação](canvas-0-idle-1280.jpg) | [360](canvas-0-idle-360.jpg) | [Combate](canvas-0-fight-844.jpg) | [Combate](webgl-0-fight-1280.jpg) |
| 1 · 7×7 | [Preparação](canvas-1-idle-1280.jpg) | [390](canvas-1-idle-390.jpg) | [Combate](canvas-1-fight-844.jpg) | [Combate](webgl-1-fight-1280.jpg) |
| 2 · 9×8 | [Preparação](canvas-2-idle-1280.jpg) | [390](canvas-2-idle-390.jpg) | [Combate](canvas-2-fight-844.jpg) | [Invocação](webgl-2-summon.jpg) |

O painel aberto do inventário pode encobrir parte do contador de preparação e do tabuleiro, como nas demais arenas. Feche-o tocando no cofre. A posição do painel depende do controlador compartilhado.

## Interações em 9×8

| Entrada | Troca de tema, compra, reserva, venda e baú | Auditoria |
|---|---|---|
| Mouse | [Desktop](video-2.webm) | [Saldos e depósitos](video-actions.json) |
| Toque emulado | [Retrato](touch-2.webm) | [Saldos e depósitos](touch-actions.json) |
| Toque emulado | [Paisagem](touch-wide-2.webm) | [Saldos e depósitos](touch-wide-actions.json) |

A compra reduz o ouro de 50 para 49. Enviar uma unidade equipada à taverna aumenta a reserva de 2 para 3 e deposita um item com a bolsa fechada. A venda retorna o ouro a 50 e deposita outro item com a bolsa aberta. O contador passa de 4 a 5 e a 6. Cada auditoria confere a identidade do equipamento, uma emissão e uma cópia por depósito. A gravação também troca a sala durante dois voos e desacelera a abertura do cofre.

## Integridade e desempenho

- `pnpm atlas:arenas --check` passou. Vitest: 257 casos do Arena Rig e 1.022 de regressão. [Chromium: 52 casos aprovados](browser.txt), incluindo os seis confrontos controlados (três tamanhos em dois renderizadores). Os sete temas reproduziram formação, equipamento, eventos, alvos, dano, resultado, inventário e próxima extração do RNG. A troca em combate foi bloqueada. A suíte começou antes do ajuste visual do fecho; as capturas, vídeos e testes de pixels foram refeitos após a correção.
- Os WebM foram compactados em VP9 a 18 FPS. A captura de mouse pausa a cena no quadro intermediário para que a codificação da imagem não perca a abertura parcial.
- [Hashes SHA-256](sha256.json) e [inventário](../gri-109/inventory.json). Os doze PNG/JSON dos temas anteriores conservaram os hashes da base. A página nova mede 1832×1786, com margem de 2 px entre recortes, PNG de 1.013.735 bytes e JSON de 44.188 bytes. Custo RGBA: 62,63 + 12,48 = 75,11 MiB.
- Os cantos do Vazio usam céu e pedra próprios, sem halo embutido. A Masmorra mantém o tratamento dos cantos iluminados. Compare o canto da loja nas duas extremidades da imagem inicial. O exportador manteve a atribuição de peças por tema e os padrões de poeira e fissura.
- `Arena.browser.test.cjs` intercepta URLs sem versão com um atlas obsoleto. PNG e JSON das sete arenas chegaram com a mesma versão de build em Canvas e WebGL. A seleção pelo menu abriu uma partida com os três controles e iniciou combate sem tela preta ou erro de peça ausente.
- [Canvas](canvas-metrics.json) e [WebGL](webgl-metrics.json): 24 trocas de tema, seed e qualidade, retorno ao Normal e comparação das contagens. As durações individuais estão em `times` (ms); `reapply` mede a reaplicação da mesma configuração. Coleta sem gravação na página medida, com 10 quadros de aquecimento e 120 intervalos de `requestAnimationFrame` por perfil. O host compartilhado também executou testes em paralelo. O desempenho de dispositivos físicos e de GPU dedicada permanece sem medição.

Nos dois renderizadores as contagens voltaram ao ponto de partida: uma composição `room:`, 215 texturas e 459 animações. Canvas manteve 227 objetos, 49 sprites, 71 listeners da cena, 68 do EventBus e nenhum timer, tween ou luz. WebGL manteve 239 objetos, 61 sprites, 73 listeners da cena, 80 do EventBus, 12 timers, dois tweens e duas luzes. As três trocas para o Vazio levaram entre 8,2 e 124 ms em Canvas e entre 192,5 e 226,2 ms em SwiftShader.

| Renderizador | Perfil | FPS | Média (ms) | P95 (ms) | P99 (ms) |
|---|---|---:|---:|---:|---:|
| Canvas | Econômico | 26,7 | 37,5 | 83,3 | 100,0 |
| Canvas | Normal | 27,8 | 36,0 | 83,3 | 83,4 |
| Canvas | Alto | 27,7 | 36,1 | 83,3 | 100,1 |
| SwiftShader | Econômico | 5,4 | 184,7 | 399,9 | 600,0 |
| SwiftShader | Normal | 3,6 | 279,0 | 616,7 | 999,9 |
| SwiftShader | Alto | 5,7 | 176,7 | 383,4 | 433,3 |

Essa coleta ficou abaixo da meta de 60 FPS. Para avaliar fluidez no dispositivo de destino, repita a medição com aceleração por hardware e o host ocioso.

## Reprodução a partir da raiz

```sh
pnpm atlas:arenas --check
pnpm test game-arena
pnpm test game-items game-systems game-scene game-run PlayerTeamBenchFlows CharacterCountFlows CreatureBarsBelowBag
pnpm dev-nolog --host 127.0.0.1 --port 7657 --strictPort
```

Em outro terminal, defina `PW_DIR` para o diretório externo que contém `node_modules/playwright-core` 1.65.1. A prévia precisa servir os módulos do Vite. O script usa Docker com rede do host.

```sh
D=docs/evidence/gri-157
sh "$D/chromium.sh" --test __tests__/game-arena/Arena.browser.test.cjs
sh "$D/chromium.sh" "$D/capture.cjs" canvas
sh "$D/chromium.sh" "$D/capture.cjs" webgl
sh "$D/chromium.sh" "$D/capture.cjs" video 2
sh "$D/chromium.sh" "$D/capture.cjs" touch 2
sh "$D/chromium.sh" "$D/capture.cjs" touch-wide 2
pnpm exec node "$D/details.cjs"
```
