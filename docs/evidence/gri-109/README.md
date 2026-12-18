# GRI-109 — Arena Rig no jogo

Da esquerda para a direita: referência do commit `80bbc3b6` (GRI-108 integrada), Masmorra, Trono Infernal. Os trípticos recortam o centro das telas reais, sem remontar as peças. Os JPGs originais incluem a interface toda. As capturas durante a luta usam tempo de parede, não um quadro sincronizado.

| Tabuleiro | Preparação | Combate | Vídeo: troca e luta | Retrato / paisagem |
|---|---|---|---|---|
| 5×5 | [comparação](0-idle.webp) | [comparação](0-fight.webp) | [WebM](0-infernal-throne.webm) | [Masmorra](0-dark-dungeon-390.jpg) / [horizontal](0-dark-dungeon-844.jpg) · [Trono](0-infernal-throne-390.jpg) / [horizontal](0-infernal-throne-844.jpg) |
| 7×7 | [comparação](1-idle.webp) | [comparação](1-fight.webp) | [WebM](1-infernal-throne.webm) | [Masmorra](1-dark-dungeon-390.jpg) / [horizontal](1-dark-dungeon-844.jpg) · [Trono](1-infernal-throne-390.jpg) / [horizontal](1-infernal-throne-844.jpg) |
| 9×8 | [comparação](2-idle.webp) | [comparação](2-fight.webp) | [WebM](2-infernal-throne.webm) | [Masmorra](2-dark-dungeon-390.jpg) / [horizontal](2-dark-dungeon-844.jpg) · [Trono](2-infernal-throne-390.jpg) / [horizontal](2-infernal-throne-844.jpg) |

[Detalhe das juntas, cantos, tochas e trono](detail.webp). Revisão na prévia: as paredes repetíveis da Masmorra perderam o excesso de luz das peças de canto. No Trono, a faixa superior reserva espaço à esquerda para o cronômetro em combate. A base central do trono fica acima das casas e do contador de preparação.

| Qualidade em Canvas | Masmorra | Trono |
|---|---|---|
| Econômico | [captura](2-dark-dungeon-low.jpg) | [captura](2-infernal-throne-low.jpg) |
| Normal | [captura](2-dark-dungeon-normal.jpg) | [captura](2-infernal-throne-normal.jpg) |
| Alto | [captura](2-dark-dungeon-high.jpg) | [captura](2-infernal-throne-high.jpg) |

## Medição

### Revisão 2 — comparação com relógio de combate controlado

O ensaio de desempenho usa a formação 12×9 no 7×7, em 1280×720, DPR 1 e qualidade Normal. Executamos um navegador por vez, sem vídeo, screenshots ou testes em paralelo. O servidor compartilhado não garante exclusividade. `load` registra a carga média de um minuto no início e no fim de cada ensaio.

| Renderizador | Cenário | FPS | Média / P95 / P99 (ms) | Luzes no shader (tochas) |
|---|---|---:|---|---|
| [Canvas](bench-canvas.json) | Referência | 47,68 | 21,0 / 50,0 / 116,7 | 0 (0) |
| Canvas | Masmorra | 48,00 | 20,8 / 50,0 / 100,1 | 0 (0) |
| Canvas | Trono | 52,94 | 18,9 / 16,8 / 66,7 | 0 (0) |
| [WebGL SwiftShader](bench-webgl.json) | Referência | 1,31 | 765,9 / 1399,9 / 2383,3 | 6–10 (4) |
| WebGL SwiftShader | Masmorra | 2,80 | 357,0 / 566,7 / 616,5 | 6–10 (4) |
| WebGL SwiftShader | Trono | 3,15 | 317,7 / 666,6 / 833,3 | 6–10 (4) |

As seis coletas reproduziram os mesmos 179 eventos e terminaram com 29 objetos de criatura e nenhum projétil. O tempo real variou de 4,535 a 183,806 segundos para os mesmos 4 segundos simulados. Em WebGL, as quatro tochas chegaram ao shader em todos os 720 quadros. Após 22 alternâncias de tema, seed e qualidade e restauração, ficaram 1 composição, 184 texturas, 240 objetos, 73 listeners de cena e 79 do EventBus, iguais ao início. O total de luzes caiu de 10 para 6, mantendo as mesmas quatro tochas. **Não atingimos 60 FPS**. A carga do host variou muito, sobretudo na referência WebGL. Os tempos não comprovam ganho de desempenho; SwiftShader executa WebGL em software.

O benchmark pausa a cena no `create` e executa 47 passos controlados de preparação: 24 iniciais e 23 para as trocas e a restauração ou o tempo equivalente. O callback do Phaser e o `Date.now()` lido pelos tweens avançam juntos, em passos de 1/60 s, com física a 60 Hz e geradores reiniciados antes da luta. Após 30 quadros de aquecimento, o monitor recebe 240 quadros consecutivos por cenário. `combat.simulatedMs` deve ser 4.000 ms. Os intervalos reais vêm do loop (`rawDelta`), e `elapsed` mede o tempo real com `performance.now()`. `renderCpu` mede a submissão na CPU, não a conclusão na GPU.

Antes de gravar o relatório, o roteiro exige igualdade da formação, da trilha ordenada `combat.events` desde o início da luta e das contagens finais de criaturas e projéteis. Cada evento registra passo, índice da unidade, método, índice do alvo atual e primeiro argumento numérico quando houver. Os índices seguem a formação inicial, aliados antes dos inimigos; −1 indica alvo fora dessa lista. As medições anteriores com tweens em tempo real foram substituídas.

No WebGL, `histogram` conta os quadros por valor de `uLightCount` enviado ao Light2D. `fixedHistogram` identifica, por referência, quantas dessas luzes são tochas após o descarte por câmera e limite de luzes. No Canvas não há shader, embora as tochas existam na cena. `swaps` acompanha as trocas em preparação, incluindo uma renderização após cada aplicação e o retorno ao tema, seed e qualidade iniciais. A comparação exige os mesmos objetos de luz das quatro tochas e nenhuma luz extra ao final; luzes temporárias podem expirar.

Reprodução na pasta das evidências, com os servidores descritos abaixo: `pnpm exec node capture.cjs --compare-base --bench --webgl` e depois `pnpm exec node capture.cjs --compare-base --bench`.

### Primeira coleta — capturas e medições curtas

[Inventário de atlas](inventory.json) · [Métricas de combate e snapshots completos](metrics.md). Cada JSON inclui preparação e luta: tempos, contagens de texturas, luzes, partículas, tweens, timers, objetos, listeners e bytes RGBA estimados. `ms` mede a chamada de seleção, incluindo o retorno imediato quando o tema já estava ativo. `unavailable` não significa zero.

Em Chromium headless no Linux, Canvas por software, DPR 1, 1280×720, qualidade Normal, 1×. As fotos em 390×844 e 844×390 usam redimensionamento do viewport com toque. O confronto ampliado é a demonstração do menu Arena. O monitor mede o trabalho da CPU, sem inferir o tempo de GPU. Servidor compartilhado, amostra curta, gravação realizada em passagem separada.

**60 FPS não validados.** Na passagem sem gravação, a carga média de um minuto do host chegou a 70,47. A referência ficou entre 3,8 e 4,3 FPS; os temas novos, entre 1,4 e 14,5 FPS. Foram só 7–32 quadros por janela, com pausas de segundos mesmo na referência. Essas amostras não permitem atribuir uma diferença de fluidez ao rig. Repetir em máquina sem concorrência, incluindo WebGL com GPU. O custo de memória de texturas foi mais estável: entre 8,5 e 9,3 MiB adicionais, com ambos os atlas residentes e uma composição ativa.

O teste de [22 trocas consecutivas](swaps.json) parte de 7×7 com zonas, 12 aliados e 9 inimigos. Alterna tema, seed e qualidade, retorna ao Trono original, reaplica a seleção e tenta reduzir o mapa além da capacidade. Em todas as trocas sobrou uma única textura `room:`. Antes → depois: 4 → 4 luzes, 240 → 240 objetos, 71 → 71 listeners da cena, 79 → 79 do EventBus. Duração síncrona da troca: mediana de 8,65 ms, máximo de 194,1 ms sob carga. A duração da chamada não inclui o próximo desenho. O mesmo teste muda para 9×8, compra, equipa, guarda, invoca, vende e restaura o progresso modificado por uma segunda aba.

O cenário de isolamento pausa no evento `create` antes do primeiro passo ocioso e usa o jogo real com `headlessStep` em passos de 1/60 s. O teste compara formação, equipamento, dimensões e offsets físicos, eventos de ataque, alvos, dano, cura, duração, resultado, inventário e próxima extração aleatória. O cronômetro da luta e as animações de ataque continuam passando pelos sistemas do jogo. O teste também exige que a referência do fundo permaneça a mesma até a resolução.

## Reprodução

Sirva o jogo com `pnpm dev-nolog --port 7509` e a referência em 7510. Com Chromium e `playwright-core` disponíveis, a partir desta pasta execute `pnpm exec node capture.cjs --compare-base`, `pnpm exec node capture.cjs --video` e `pnpm exec node compare.cjs`. Sem `--compare-base`, só captura os dois temas novos. Para os testes, na raiz execute `PREVIEW_URL=http://127.0.0.1:7509 pnpm exec node --test __tests__/game-arena/Arena.browser.test.cjs`. A prévia interativa fica em **Debug → Arena**.
