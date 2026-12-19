# GRI-158 · Covil do Dragão

Em preparação, abra **Debug → Arena**, selecione **Covil do Dragão** e aplique a seed visual `42`. Para conferir a variação das lajes e o retorno à composição inicial, alterne para `73` e volte a `42`.

![Masmorra, Trono Infernal e Covil do Dragão na mesma formação em 9×8](comparison.webp)

## Revisão 1 · seed 42, atmosfera desligada

As costelas agora saem de oito perfis de parede. À esquerda, três arcos podem emergir juntos; à direita, uma presa alongada rompe a sequência. O encaixe compartilhado conserva uma rocha com moedas. A seed 42 ainda pode repetir trechos do tesouro na borda sul do 9×8.

| Renderizador | Clássico | Ampliado | Retangular |
| --- | --- | --- | --- |
| Canvas | [5×5](canvas-0-static.jpg) | [7×7](canvas-1-static.jpg) | [9×8](canvas-2-static.jpg) |
| WebGL | [5×5](webgl-0-static.jpg) | [7×7](webgl-1-static.jpg) | [9×8](webgl-2-static.jpg) |

`DragonsLair.test.ts` compara área e contorno dos oito perfis, inclusive com alinhamento local a 32 e 16 px. O teste da garra verifica as três pontas e os dois sulcos no quadro fechado e acompanha o marfim nos seis quadros. Remover o grupo SVG da garra e reexportar provocou `garra ausente em chest-active0`. Com o fecho restaurado, a suíte passou.

Para repetir a matriz estática, use `RIBS=1` antes dos comandos `canvas` e `webgl` abaixo. [Testes de navegador desta revisão](browser-review.txt): acrescente `--test-name-pattern=dragons-lair` após `--test`. A comparação e os detalhes das laterais foram atualizados. Os vídeos, medições e demais capturas de interação e combate documentam a primeira implementação.

![Fachada, borda, canais, garras, baú fechado, intermediário e aberto, reserva e venda](details.png)

Na revisão, variei as rochas e os depósitos do sul e redesenhei as presas laterais. O teste da tampa detectou deslocamento no sentido errado; o recorte corrigido mantém a dobradiça fixa durante a abertura. A taverna tem uma única fonte de luz na entrada: os cantos do Covil já nascem sem halos. Compare com os cantos da [Masmorra](canvas-2-dark-dungeon.jpg), cujo exportador remove os brilhos legados.

## Matriz de capturas

Índices 0, 1 e 2 correspondem a 5×5, 7×7 e 9×8. Os arquivos `canvas-{índice}-{idle|fight}-{largura}.jpg` cobrem 1280×720, 360×800, 390×844 e 844×390. `webgl` cobre o desktop. Toque emulado, DPR 1, Chromium headless no Linux.

| Tabuleiro | Preparação | Retrato | Paisagem | WebGL |
| --- | --- | --- | --- | --- |
| 5×5 | [Desktop](canvas-0-idle-1280.jpg) | [360](canvas-0-idle-360.jpg) | [Combate](canvas-0-fight-844.jpg) | [Combate](webgl-0-fight-1280.jpg) |
| 7×7 | [Desktop](canvas-1-idle-1280.jpg) | [390](canvas-1-fight-390.jpg) | [Combate](canvas-1-fight-844.jpg) | [Combate](webgl-1-fight-1280.jpg) |
| 9×8 | [Desktop](canvas-2-idle-1280.jpg) | [390](canvas-2-idle-390.jpg) | [Combate](canvas-2-fight-844.jpg) | [Invocação](webgl-2-summon.jpg) |

## Interações

Seleção pelo [painel de debug](edge-2-debug.jpg) e conferência da última casa com a loja aberta: [5×5](edge-0-drop.jpg), [7×7](edge-1-drop.jpg), [9×8 durante o arraste](edge-2-drag.jpg) e [após soltar](edge-2-drop.jpg). O roteiro confere a célula ocupada após a soltura.

Vídeos 9×8 com [mouse](video-2.webm) e [toque](touch-2.webm): seleção dos temas pela cena, troca de seed, compra, reserva, venda, abertura, entregas e combate. A cena pausa durante a captura intermediária da tampa. A abertura do inventário pode cobrir parte da grade, como nas outras arenas.

| Auditoria | 5×5 | 7×7 | 9×8 |
| --- | --- | --- | --- |
| Mouse | [Saldos e IDs](video-0-actions.json) | [Saldos e IDs](video-1-actions.json) | [Saldos e IDs](video-2-actions.json) |
| Toque | [Saldos e IDs](touch-0-actions.json) | [Saldos e IDs](touch-1-actions.json) | [Saldos e IDs](touch-2-actions.json) |

No 5×5 o roteiro acrescenta Ymir e equipa duas unidades; nos demais utiliza a demonstração do jogo. Em 9×8, a compra debita um ouro de 50, a reserva aumenta de 2 para 3 e a venda repõe o ouro. Cada equipamento gera um depósito e uma cópia: o contador passa de 4 a 5 com a bolsa fechada e de 5 a 6 com ela aberta. Os relatórios registram o preço exibido, a identidade do item e o slot final.

## Atlas e desempenho

Base `d3fbec05`, incluindo Vazio Abissal. Os 14 arquivos anteriores conservaram os [hashes SHA-256](sha256.json). [Inventário](../gri-109/inventory.json): página de 1554 × 1928, padding de 2 px, PNG de 1.489.917 bytes e JSON de 38.760 bytes. RGBA: 75,11 + 11,43 = 86,54 MiB. `DragonsLair.test.ts` compara `dust` e `crack` do Covil com `atmosphere.ts` e `floor.ts` e os da Masmorra com `shared/art.ts`. As máscaras das bases, do crânio e da tampa fechada são comparadas em coordenadas locais e finais com as peças equivalentes disponíveis.

Após 24 trocas de tema, seed e perfil, restou uma composição `room:` e todas as contagens retornaram ao valor inicial. [Canvas](canvas-metrics.json): aplicação em 2,4–5,2 ms, reaplicação em 0,1 ms. [WebGL via SwiftShader](webgl-metrics.json): 49,6–92,6 ms e 0,2 ms. Intervalos de `requestAnimationFrame` em preparação 9×8, sem gravar vídeo, com outros testes no servidor compartilhado. Estes dados descrevem o ambiente de teste; não estimam GPU dedicada ou celular físico.

| Renderizador | Perfil | FPS | Média (ms) | P95 (ms) | P99 (ms) |
| --- | --- | ---: | ---: | ---: | ---: |
| Canvas | Econômico | 39,1 | 25,6 | 50,1 | 66,6 |
| Canvas | Normal | 28,9 | 34,6 | 100 | 183,4 |
| Canvas | Alto | 34,5 | 29,0 | 66,7 | 83,3 |
| SwiftShader | Econômico | 7,1 | 140,0 | 216,6 | 300 |
| SwiftShader | Normal | 7,6 | 131,5 | 200 | 216,8 |
| SwiftShader | Alto | 4,2 | 235,8 | 400 | 633,2 |

## Reprodução

`pnpm atlas:arenas --check` passou. Vitest: 293 testes de arena e 1.023 das suítes relacionadas. Chromium: 64 aprovados, sem falhas ou casos ignorados. Os seis combates controlados reproduziram a formação, os eventos, o resultado e a próxima extração do RNG nos oito temas. Também passaram a preservação de ofertas e rerolls na remontagem e a escrita concorrente de outra aba durante o teste temporário.

Na raiz, use `pnpm install --frozen-lockfile` e `pnpm dev-nolog --host 127.0.0.1 --port 7658 --strictPort`. Para Chromium, o script monta o projeto em leitura, libera escrita nas evidências e usa a imagem Playwright `v1.65.1-noble` em Docker rootless. Cada ensaio abre um contexto descartável. Para Docker convencional indique `CONTAINER_USER` com UID:GID local.

```sh
pnpm atlas:arenas --check
pnpm test game-arena
pnpm test game-items game-systems game-scene game-run PlayerTeamBenchFlows CharacterCountFlows CreatureBarsBelowBag
export PW_DIR=$(mktemp -d)
pnpm --dir "$PW_DIR" add playwright-core@1.65.1
D=docs/evidence/gri-158
sh "$D/chromium.sh" --test __tests__/game-arena/Arena.browser.test.cjs > "$D/browser.txt"
sh "$D/chromium.sh" "$D/capture.cjs" canvas
sh "$D/chromium.sh" "$D/capture.cjs" webgl
sh "$D/chromium.sh" "$D/capture.cjs" edge
sh "$D/chromium.sh" "$D/capture.cjs" video
sh "$D/chromium.sh" "$D/capture.cjs" touch
pnpm exec node "$D/details.cjs"
```

Os vídeos publicados foram compactados em VP9 a 18 FPS. [Resultados e URLs do cache](browser.txt): os oito PNGs e oito JSONs foram requisitados uma vez cada com a mesma versão. Canvas e WebGL iniciaram a partida e o combate com a simulação de atlas obsoleto, sem tela preta ou exceção de peça inválida.
