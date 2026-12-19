# GRI-155 · Necrópole

## Nova Masmorra e cache de arena (v2)

Na prévia original (`974a4ac4`, porta 7002), o controle com cache limpo abriu a partida. Ao entregar o PNG e o JSON da Masmorra de `4d5251b4^` pelas URLs sem versão, o menu sumiu, as cinco amostras do canvas ficaram pretas e a criação da cena parou em `Peça inválida em dark-dungeon: shop/shop-base`. A falha ocorreu sem erro HTTP de retrato. A simulação reproduz uma causa suficiente para a tela preta; os logs do nginx não identificam o conteúdo do cache particular do jogador.

O `Preloader` usa a solução de `1fffd08d` para os dois arquivos de cada tema. Os dois builds de produção, servidos em nginx com `nginx.conf` do projeto, solicitaram os dez caminhos com `?v=mxufcxgr` e `?v=mxufe2yn`, respectivamente. No teste de cache real, sem interceptação, o Chromium reutilizou os dez recursos ao recarregar e continuar (`transferSize` zero e corpo decodificado presente). O ID salvo se manteve ao continuar e mudou após Sair → Nova Masmorra.

[Antes](arena-cache-before.png) · [Depois](arena-cache-after.png) · [Resultados e URLs](arena-cache-results.json) · [Roteiro](arena-cache-check.mjs)

**Produção: 10/10 cenários passaram.** Tanto em Canvas/toque quanto em WebGL/mouse, a partida abriu e entrou em combate com cache limpo, Masmorra antiga (par completo, só PNG ou só JSON) e Necrópole antiga. Em cada caso, os dez arquivos versionados retornaram HTTP 200, sem exceção de página. A seleção pelo debug e o combate com o sarcófago foram verificados no cenário da Necrópole: [Canvas](arena-cache-necropolis-Canvas.png) · [WebGL](arena-cache-necropolis-WebGL.png).

### Reprodução isolada

1. Em um diretório temporário, copie o roteiro e extraia com `git archive` os pares `public/assets/arenas/dark-dungeon.{png,json}` de `4d5251b4^` e `public/assets/arenas/necropolis.{png,json}` de `f66bfaa3`. Deixe os quatro arquivos no mesmo diretório do roteiro, sem subpastas.
2. Sirva o build anterior e dois builds corrigidos distintos (`pnpm build-nolog`) com o nginx do projeto. Com `playwright-core` no `NODE_PATH` e Chromium disponível, execute no diretório temporário `pnpm exec node arena-cache-check.mjs before URL_ANTERIOR`, depois `pnpm exec node arena-cache-check.mjs after URL_A` e `pnpm exec node arena-cache-check.mjs compare URL_B`.
3. A interceptação só devolve arquivos antigos para URLs sem versão. `both`, `png` e `json` simulam a Masmorra antiga; `necropolis` simula o par anterior a `soulNiche`. `none` usa o cache HTTP normal. Cada cenário começa em um contexto descartável.

## Arte e interações

[Tabuleiro 9×8](canvas-2-necropolis.jpg) · [Sem atmosfera](canvas-2-static.jpg) · [Combate com invocação](canvas-2-summon.jpg) · [Última casa](2-drag-1280.jpg)

![Fachada, placas, nichos e três posições da tampa no jogo](details.png)

## Conferência visual

Na preparação, abra **Debug → Arena**, selecione **Necrópole**, informe `42` e aplique. Alterne para `73` e volte a `42`. Compare a paginação das lajes e as fases iniciais dos fios. No perfil Econômico, a névoa some e as cavidades continuam visíveis. Na foto sem atmosfera, o roteiro oculta todos os sprites atmosféricos, inclusive o canal pausado.

Mesma sessão e formação: [Masmorra](canvas-2-dark-dungeon.jpg), [Trono Infernal](canvas-2-infernal-throne.jpg), [Catedral Congelada](canvas-2-frozen-cathedral.jpg), [Floresta Esquecida](canvas-2-forgotten-forest.jpg) e [Necrópole](canvas-2-necropolis.jpg). Na Masmorra, a neutralização do fundo continua removendo o laranja antigo. Na Necrópole os quatro fundos são de pedra sem halo verde; o reflexo verde acompanha o canal e a iluminação dos estabelecimentos pertence às peças. No Trono Infernal a lava continua alaranjada. Não apareceu um segundo halo sob as peças. A revisão visual diferenciou a borda inferior com inscrições baixas e espaçou as cavidades nas laterais.

### Matriz de captura

Em cada célula, preparação / combate. Chromium em contêiner Linux, DPR 1. As dimensões móveis são emuladas, com toque em Canvas. Em WebGL o navegador usa renderização por software, sem GPU dedicada.

| Janela | Clássico | Ampliado | Retangular |
|---|---|---|---|
| Canvas 1280×720 | [P](canvas-0-idle-1280.jpg) / [C](canvas-0-fight-1280.jpg) | [P](canvas-1-idle-1280.jpg) / [C](canvas-1-fight-1280.jpg) | [P](canvas-2-idle-1280.jpg) / [C](canvas-2-fight-1280.jpg) |
| WebGL 1280×720 | [P](webgl-0-idle-1280.jpg) / [C](webgl-0-fight-1280.jpg) | [P](webgl-1-idle-1280.jpg) / [C](webgl-1-fight-1280.jpg) | [P](webgl-2-idle-1280.jpg) / [C](webgl-2-fight-1280.jpg) |
| 390×844 | [P](canvas-0-idle-390.jpg) / [C](canvas-0-fight-390.jpg) | [P](canvas-1-idle-390.jpg) / [C](canvas-1-fight-390.jpg) | [P](canvas-2-idle-390.jpg) / [C](canvas-2-fight-390.jpg) |
| 844×390 | [P](canvas-0-idle-844.jpg) / [C](canvas-0-fight-844.jpg) | [P](canvas-1-idle-844.jpg) / [C](canvas-1-fight-844.jpg) | [P](canvas-2-idle-844.jpg) / [C](canvas-2-fight-844.jpg) |
| 360×800 | [P](canvas-0-idle-360.jpg) / [C](canvas-0-fight-360.jpg) | [P](canvas-1-idle-360.jpg) / [C](canvas-1-fight-360.jpg) | [P](canvas-2-idle-360.jpg) / [C](canvas-2-fight-360.jpg) |

Perfis no retangular: Canvas [Econômico](canvas-2-low.jpg), [Normal](canvas-2-normal.jpg), [Alto](canvas-2-high.jpg); WebGL [Econômico](webgl-2-low.jpg), [Normal](webgl-2-normal.jpg), [Alto](webgl-2-high.jpg). Para a foto de invocação, o roteiro chama `Summon.summon` e dispara a flecha do arqueiro durante o combate da sessão descartável. A comparação determinística de combates roda separadamente.

### Interações

- [Clássico](video-0.webm), [Ampliado](video-1.webm) e [Retangular](video-2.webm): troca de temas, seeds, repouso e início de combate. No retangular, [compra](video-2-buy.jpg), [reserva](video-2-tavern.jpg), [venda](video-2-shopkeeper.jpg), [entregas simultâneas](video-2-flight.jpg), [abertura parcial em câmera lenta](video-2-partial.jpg) e [inventário aberto](video-2-open.jpg).
- [Contagens com mouse](video-actions.json): compra por uma moeda, uma unidade enviada à reserva, outra vendida, dois equipamentos devolvidos. Verificar o preço sobre o balcão e o destaque da cripta antes da soltura. A entrega simultânea parte do Trono Infernal e troca para a Necrópole durante o voo.
- [Toque e rotação](touch-2.webm) · [contagens](touch-actions.json). Em 390×844, a compra abre a ficha da unidade sobre o canto superior direito. A primeira tentativa de tocar o sarcófago com a ficha aberta atingiu o painel. O roteiro fecha a ficha pelo X antes de tocar o baú. O painel preexistente continua recebendo os eventos nessa área enquanto aberto.
- Arraste com a loja aberta: arquivos `<índice>-drag-<largura>.jpg`, para os três tamanhos (0, 1, 2) e larguras 1280, 390 e 844.

## Revisão 1

**F1.** Compare as molduras, o vão escuro e o arco de cada nicho lateral com e sem atmosfera. A pedra fica no cenário mesmo quando todos os sprites atmosféricos estão ocultos.

| Tabuleiro | Com atmosfera | Sem atmosfera |
|---|---|---|
| 5×5 | [Ligada](niches-0-lit.jpg) | [Desligada](niches-0-static.jpg) |
| 7×7 | [Ligada](niches-1-lit.jpg) | [Desligada](niches-1-static.jpg) |
| 9×8 | [Ligada](canvas-2-necropolis.jpg) | [Desligada](canvas-2-static.jpg) |

**F2.** Os três casos `projected controls` passaram em Chromium. Após trocar para Necrópole, o teste usa as bases da composição para projetar cliques e solturas, mede as áreas interativas, as placas, a moeda e o contador e observa onde as duas imagens de entrega são destruídas. A projeção é recalculada após o reenquadramento da câmera ao fechar a loja.

**F3.** As gravações usam velocidade de 0,25× durante o depósito para mostrar o trajeto. O roteiro acompanha a instância equipada, o evento de depósito, as mudanças do contador e o estado do painel a cada quadro até depois do pouso. Na reserva o contador passou de 4 para 5 com o painel fechado. Na venda passou de 5 para 6 com o painel aberto. Houve um depósito e uma cópia por devolução. O sexto componente ficou visível e `slotAt` encontrou o próprio equipamento na posição do sprite. A simulação posterior de dois voos serve apenas para a troca de tema.

| Entrada | Reserva, fechado | Venda, aberto | Após a venda |
|---|---|---|---|
| [Mouse](video-actions.json) | [Voo](video-2-tavern-deposit.jpg) | [Voo](video-2-shopkeeper-deposit.jpg) | [Slot](video-2-shopkeeper-after.jpg) |
| [Toque](touch-actions.json) | [Voo](touch-2-tavern-deposit.jpg) | [Voo](touch-2-shopkeeper-deposit.jpg) | [Slot](touch-2-shopkeeper-after.jpg) |

As demais capturas e medições de desempenho são da entrega inicial.

## Integridade e custo

Base `2929bd1e`. [Hashes SHA-256](sha256.json) conferidos com a base: os oito arquivos anteriores permaneceram idênticos. [Inventário gerado](../gri-109/inventory.json): 41,04 → 51,39 MiB RGBA. Necrópole: 1784 × 1520, PNG 1.329.616 bytes, JSON 38.615 bytes, **10,34 MiB** RGBA. Referências: Masmorra 9,36; Trono 9,78; Catedral 10,55; Floresta 11,35 MiB. O teste compara RGBA de `souls`, `dust` e `crack` com suas fontes locais após composição sobre transparência. A Masmorra mantém os padrões de `shared/art.ts`.

O teste de troca no navegador alterna os cinco temas 22 vezes. Ao retornar, registrou 1 composição, 237 objetos, 12 timers, nenhum tween ou luz, 71 ouvintes na cena e 80 no EventBus, antes e depois. Os seis cenários de combate controlado (três tamanhos × dois renderizadores) retornaram resultados iguais entre temas, incluindo a sequência de eventos e o próximo sorteio. Os contextos descartáveis não usam perfil de jogador.

## Desempenho em preparação

Medições separadas da gravação, no retangular em 1280×720, com 10 intervalos de aquecimento e 120 intervalos de `requestAnimationFrame` por perfil. Os FPS são estimativas pela média desses intervalos. O servidor compartilhado tem carga variável; a meta de 60 FPS em hardware físico permanece sem confirmação. As durações de aplicação medem a chamada síncrona, sem aguardar a GPU.

[Canvas](canvas-metrics.json): 7,5 a 95,4 ms nas quatro trocas para Necrópole e 0,2 ms ao reaplicar a mesma configuração. Em 20 alternâncias de tema, perfil e seed, permaneceu uma única textura `room:`. Contagens de retorno iguais às iniciais: 205 texturas, 226 objetos, 48 sprites, 71 ouvintes da cena e nenhum timer, tween ou luz.

| Renderizador | Perfil | FPS | Média (ms) | P95 (ms) | P99 (ms) |
|---|---|---:|---:|---:|---:|
| Canvas | Econômico | 29,9 | 33,5 | 66,7 | 83,4 |
| Canvas | Normal | 32,1 | 31,1 | 66,7 | 99,9 |
| Canvas | Alto | 27,3 | 36,7 | 66,7 | 166,6 |
| WebGL | Econômico | 1,8 | 564,8 | 983,2 | 1266,5 |
| WebGL | Normal | 2,2 | 451,8 | 766,7 | 1016,7 |
| WebGL | Alto | 2,9 | 343,3 | 533,2 | 683,3 |

[WebGL](webgl-metrics.json): 45,9 a 1060,6 ms para aplicar a Necrópole e 0,2 ms para reaplicar. A primeira coleta tinha 6 luzes no início e 2 no retorno. Repeti após estabilizar o perfil Normal nas duas pontas: 1 composição, 205 texturas, 238 objetos, 60 sprites, 2 luzes, 12 timers, 2 tweens e 73 ouvintes da cena em ambas. A tabela traz a repetição. Na primeira coleta o WebGL variou de 3,7 a 5,9 FPS. A variação entre coletas impede concluir que um perfil seja mais rápido que outro. A fluidez observada no WebGL por software foi baixa.

## Validação

- Exportação e `--check` passaram, bem como o TypeScript estrito das fontes da arena com tipos Node externos.
- Vitest: 191 testes em 14 arquivos após a revisão. As máscaras da arquitetura e das peças são comparadas após recorte e normalização. A tampa preserva os pixels de sua máscara em todos os quadros.
- Chromium: 27 cenários distintos aprovados. A execução inicial de 25 casos foi complementada pela execução de três casos (troca em casas ocupadas da Catedral, repetida na Necrópole, e falhas de troca com validação de cliques e voos). O teste de falha simula ausência e dimensão incorreta do recorte, depois troca para o atlas válido durante dois voos. O teste de última casa foi repetido após o ajuste de arte, com as capturas em disco.

## Reprodução

Com Playwright Core e Chromium disponíveis fora das dependências do jogo, inicie `pnpm dev-nolog --host 127.0.0.1 --port 7655 --strictPort`. Em outro terminal, com `NODE_PATH` apontando para os módulos de teste:

```sh
export PREVIEW_URL=http://127.0.0.1:7655
pnpm atlas:arenas
pnpm atlas:arenas --check
pnpm test game-arena
ARENA_SHOTS=$PWD/docs/evidence/gri-155 ARENA_THEME=necropolis pnpm exec node --test __tests__/game-arena/Arena.browser.test.cjs
pnpm exec node docs/evidence/gri-155/capture.cjs canvas
pnpm exec node docs/evidence/gri-155/capture.cjs webgl
pnpm exec node docs/evidence/gri-155/capture.cjs video
pnpm exec node docs/evidence/gri-155/capture.cjs touch 2
pnpm exec node docs/evidence/gri-155/capture.cjs niches
pnpm exec node docs/evidence/gri-155/details.cjs
```

Nesta execução, o Node das verificações de navegador rodou na imagem `mcr.microsoft.com/playwright:v1.65.1-noble`, com rede do host e `playwright-core` 1.65.1 montado externamente.
