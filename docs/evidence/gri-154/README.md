# GRI-154 — Floresta Esquecida

Na preparação, abra **Debug → Arena**, selecione **Floresta Esquecida**, informe **42** em **Seed visual** e clique em **Aplicar arena**. Para o 7×7 e o 9×8, use **Montar confronto ampliado**. Troque a seed para 73 e volte a 42. Inicie a luta com Espaço. **Sair do teste e restaurar partida** recupera a preparação original.

## Revisão visual — F1 e F2

Com a seed 42, confira a [borda sul no Clássico](detail.webp) e a união dos troncos no Retangular em Econômico ([Canvas](2-canvas-forgotten-forest-low.jpg) e [WebGL](2-webgl-forgotten-forest-low.jpg)). As duas raízes chegam horizontais às juntas e aos cantos, com as curvas restritas ao interior dos segmentos. O arco de madeira passa acima das pedras, com a copa nas laterais e o adorno abaixo da união.

A comparação com `14718baf` detectou mudanças apenas em `s0…3`, `sw`, `se` e `forestArch`. As dez extremidades internas passaram de dez perfis distintos para um único perfil RGBA no núcleo das raízes. Na faixa central superior do portal, 78 das 129 colunas de pixels falhavam no critério de madeira exposta de `ForgottenForest.test.ts`; agora as 129 passam. As imagens estáticas foram atualizadas. Os vídeos e benchmarks documentam a primeira entrega, anterior à correção da arte estática.

## Tabuleiro real

Comparativos em Canvas, da esquerda para a direita: Masmorra, Trono Infernal e Floresta Esquecida. Os recortes vêm das telas de 1280×720 com a loja aberta. Os confrontos são automáticos e as fotos não estão sincronizadas no mesmo quadro. No clássico, o roteiro inclui Ymir na formação descartável. Os vídeos mostram a troca, o movimento das folhas e dos vaga-lumes e o começo da batalha.

| Tamanho | Preparação / combate em Canvas | Preparação / combate em WebGL | Movimento em Canvas |
|---|---|---|---|
| 5×5 | [Preparação](0-idle.webp) · [Combate](0-fight.webp) | [Preparação](0-webgl-forgotten-forest-idle.jpg) · [Combate](0-webgl-forgotten-forest-fight.jpg) | [WebM](0-canvas-forgotten-forest.webm) |
| 7×7 | [Preparação](1-idle.webp) · [Combate](1-fight.webp) | [Preparação](1-webgl-forgotten-forest-idle.jpg) · [Combate](1-webgl-forgotten-forest-fight.jpg) | [WebM](1-canvas-forgotten-forest.webm) |
| 9×8 | [Preparação](2-idle.webp) · [Combate](2-fight.webp) | [Preparação](2-webgl-forgotten-forest-idle.jpg) · [Combate](2-webgl-forgotten-forest-fight.jpg) | [WebM](2-canvas-forgotten-forest.webm) |

[Detalhe do portal, piso e quatro cantos](detail.webp). Na primeira passagem a madeira era uniforme e a copa escondia os blocos do arco. A revisão expôs as aduelas partidas, acrescentou sulcos e ramificações e reduziu o tamanho das folhas da copa. Os pontos amarelo-esverdeados ficam junto às raízes laterais. Os projéteis cruzam a grade livre de vegetação alta. O relógio ocupa a faixa à esquerda do portal e o contador permanece abaixo da fachada nos tamanhos ampliados.

| 9×8 | Econômico | Normal | Alto |
|---|---|---|---|
| Canvas | [Imagem](2-canvas-forgotten-forest-low.jpg) | [Imagem](2-canvas-forgotten-forest-idle.jpg) | [Imagem](2-canvas-forgotten-forest-high.jpg) |
| WebGL | [Imagem](2-webgl-forgotten-forest-low.jpg) | [Imagem](2-webgl-forgotten-forest-idle.jpg) | [Imagem](2-webgl-forgotten-forest-high.jpg) |

## Telas estreitas e arraste

Chromium headless, DPR 1, Canvas com toque emulado. Os pares mostram preparação e combate. As imagens de arraste registram a seleção antes de soltar. O teste verifica a casa de destino depois de liberar o ponteiro. Celular físico e GPU dedicada permanecem sem validação.

| Tamanho | 360×800 | 390×844 | 844×390 | Última casa |
|---|---|---|---|---|
| 5×5 | [Prep.](0-canvas-forgotten-forest-idle-360.jpg) · [Luta](0-canvas-forgotten-forest-fight-360.jpg) | [Prep.](0-canvas-forgotten-forest-idle-390.jpg) · [Luta](0-canvas-forgotten-forest-fight-390.jpg) | [Prep.](0-canvas-forgotten-forest-idle-844.jpg) · [Luta](0-canvas-forgotten-forest-fight-844.jpg) | [Mouse](0-drag-1280.jpg) · [Retrato](0-drag-390.jpg) · [Paisagem](0-drag-844.jpg) |
| 7×7 | [Prep.](1-canvas-forgotten-forest-idle-360.jpg) · [Luta](1-canvas-forgotten-forest-fight-360.jpg) | [Prep.](1-canvas-forgotten-forest-idle-390.jpg) · [Luta](1-canvas-forgotten-forest-fight-390.jpg) | [Prep.](1-canvas-forgotten-forest-idle-844.jpg) · [Luta](1-canvas-forgotten-forest-fight-844.jpg) | [Mouse](1-drag-1280.jpg) · [Retrato](1-drag-390.jpg) · [Paisagem](1-drag-844.jpg) |
| 9×8 | [Prep.](2-canvas-forgotten-forest-idle-360.jpg) · [Luta](2-canvas-forgotten-forest-fight-360.jpg) | [Prep.](2-canvas-forgotten-forest-idle-390.jpg) · [Luta](2-canvas-forgotten-forest-fight-390.jpg) | [Prep.](2-canvas-forgotten-forest-idle-844.jpg) · [Luta](2-canvas-forgotten-forest-fight-844.jpg) | [Mouse](2-drag-1280.jpg) · [Retrato](2-drag-390.jpg) · [Paisagem](2-drag-844.jpg) |

O texto de depósito da taverna fica parcialmente cortado à esquerda durante o arraste nos tabuleiros ampliados, inclusive no desktop. Em paisagem a lista de traits também ultrapassa a altura disponível. As áreas de toque, o destaque e a entrega na última casa funcionaram. Essas limitações de enquadramento da interface ficam registradas para revisão separada.

## Atlas e isolamento

O [inventário](../gri-109/inventory.json) registra 1182×1487, 96 recortes, 1.013.541 bytes de PNG, 32.393 de JSON e 6,70 MiB de RGBA estimados. Os atlas anteriores permanecem idênticos à base `237f453e`. O teste de pixels compara o alfa de `dust` e `crack` com `forgotten-forest/atmosphere.ts` e `forgotten-forest/floor.ts` na floresta e com `shared/art.ts` na Masmorra. A floresta usa cantos próprios; a Masmorra mantém a neutralização dos reflexos antigos. Na [comparação](0-idle.webp) os cantos não têm focos de tocha sobrepostos. O brilho vermelho do Trono acompanha a lava. A base já incorpora a remoção das tochas fixas da GRI-172.

O [teste de 22 trocas](swaps.json) alternou os quatro temas, seed e perfil no 7×7 e voltou à floresta com seed 73. Antes e depois: uma composição, 237 objetos, zero luzes, 71 ouvintes da cena e 80 do EventBus. A textura recuperou os mesmos pixels. O teste verifica a preservação da formação, do armazenamento local e da próxima extração aleatória. `times` mede em ms a aplicação síncrona de cada troca.

Após a restauração havia os mesmos 12 timers ativos ou pendentes de inserção e nenhum tween. A suíte no navegador passou nos 16 casos. Os confrontos controlados produziram os mesmos resultados nos quatro temas em cada uma das seis combinações de tamanho e renderizador. O teste de trocas foi reexecutado com a contagem de timers e tweens.

## Medições

Protocolo da [GRI-109](../gri-109/capture.cjs): 7×7, 12 aliados contra 9 inimigos, qualidade Normal, seed visual 42. Após 30 quadros de aquecimento em combate, o roteiro mede 240 quadros com o relógio de simulação avançando em passos de 1/60 s. A taxa e os percentis usam tempo real. Os relatórios incluem os eventos com os índices de ator e alvo, as posições iniciais, os recursos de cada troca e a contagem de luzes enviadas ao shader. A Masmorra já está aplicada ao abrir a cena; o tempo de aplicação dessa seleção mede reúso.

| Relatório | Masmorra FPS | Trono FPS | Floresta FPS | Floresta: média / P95 / P99 (ms) | Aplicação da floresta (ms) |
|---|---:|---:|---:|---:|---:|
| [Canvas](bench-canvas.json) | 49,83 | 53,14 | 52,94 | 18,89 / 33,30 / 83,30 | 3,90 |
| [WebGL SwiftShader](bench-webgl.json) | 1,53 | 2,08 | 2,93 | 341,72 / 700 / 1799,90 | 158,10 |

A meta de 60 FPS não foi atingida neste servidor compartilhado. A carga variou durante a coleta; o Canvas foi repetido após a codificação dos vídeos. WebGL usa ANGLE/Vulkan por software. Essas amostras não permitem estimar a taxa em GPU dedicada. Os dois relatórios registram os mesmos 178 eventos de combate da floresta. Os 17 sprites atmosféricos e as 198 texturas, incluindo uma única composição, se mantiveram na restauração. No WebGL havia duas luzes registradas e enviadas em preparação; o shader recebeu de duas a seis durante a batalha, nenhuma de tocha. Canvas não enviou luzes.

## Reprodução

Com Chromium, FFmpeg e `playwright-core` disponíveis (a coleta usa Playwright 1.65.1 em Linux), executar na raiz:

```sh
pnpm atlas:arenas --check
pnpm test game-arena
pnpm dev-nolog --port 7514 --strictPort
```

Em outro terminal, na raiz, executar a suíte de navegador. `swaps.json` corresponde ao diagnóstico `before/after` impresso no teste de troca. Nos WebM publicados, foi cortado o carregamento inicial com FFmpeg (34, 23 e 20 segundos respectivamente). A duração do carregamento varia com o ambiente.

```sh
ARENA_THEME=forgotten-forest ARENA_SHOTS=docs/evidence/gri-154 PREVIEW_URL=http://localhost:7514 pnpm exec node --test __tests__/game-arena/Arena.browser.test.cjs
```

Em `docs/evidence/gri-154`, executar separadamente:

```sh
pnpm exec node capture.cjs
pnpm exec node capture.cjs --webgl
pnpm exec node capture.cjs --video
pnpm exec node capture.cjs --bench
pnpm exec node capture.cjs --bench --webgl
```
