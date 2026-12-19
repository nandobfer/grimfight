# GRI-170 — Armas pesadas e de haste

![Antes e depois das quatro armas e dos pilotos](contact.png)

Colunas: Shojin's Spear, Hullcrusher, Titanic Hydra, Striker's Flail, Sword, Death Blade e Trinity Force. Cada par no topo mostra o legado normalizado à esquerda e a arte publicada à direita, ambos em 32×32. Seguem a saída nativa, a simulação equipada a 16 px, as estruturas sem efeitos a 32 e 16 px e a ampliação 4×. Para reproduzir na raiz: `pnpm exec node docs/evidence/gri-170/contact.mjs`.

## Roteiro na prévia

1. Em preparação, posicione três personagens vizinhos. Em `<>` → `item` → `spawn`, crie `shojin`, `strikersflail`, `hullcrusher`, `titanichydra`, `sword`, `deathblade` e `trinityforce`.
2. Abra a mochila. Compare o perfil contínuo do martelo com as duas lâminas abertas do machado, a diagonal verde da lança com o arco e o peso azul do mangual. Inicie cada arraste e observe a borda branca. No celular, mova para a esquerda do painel para abrir espaço para a dica.
3. Equipe os pilotos na terceira unidade, os completos na primeira e os artefatos na segunda. Abra as duas primeiras fichas e retire os itens pelos ícones. Confira o retorno à mochila.
4. Crie `sword` e `tear`. Arraste Tear sobre Sword na mochila: a dica mostra Shojin e soltar apenas reorganiza. Equipe Sword na primeira unidade e leve Tear até ela. Confira a prévia, solte, abra a ficha e retire a lança. Compare as duas cópias na mochila. Repita com `belt` e `gloves` para obter o mangual.
5. Reponha os dois pares e inicie a rodada com a mochila aberta. Ela fecha e os sete ícones acompanham as barras durante o combate.

## Capturas do Chromium

Na raiz, use `pnpm dev-nolog --port 7170 --strictPort --host 127.0.0.1`. Nesta pasta, execute `pnpm exec node check.mjs` com Playwright 1.65.1 externo disponível em `NODE_PATH`, uma vez para cada configuração: `MODE=desktop CANVAS=1`, `MODE=touch`, `MODE=small`, `MODE=webgl`. `GF_URL` substitui a URL. As capturas usaram a imagem `mcr.microsoft.com/playwright:v1.65.1-noble` e Chromium 159. A cena posiciona Edno, Iago e Nala; os testes Canvas usam o formulário do debug e arrastes com mouse ou toque emulado via CDP. A conferência extra em WebGL equipa pela cena.

| Estado | [Desktop 1440×900](desktop.json) | [Toque 390×844](touch.json) | [Toque 360×800](small.json) |
|---|---|---|---|
| Mochila | [Abrir](desktop-bag.jpg) | [Abrir](touch-bag.jpg) | [Abrir](small-bag.jpg) |
| Seleção dos completos | [Lança](desktop-selection-shojin.jpg) · [Mangual](desktop-selection-strikersflail.jpg) | [Lança](touch-selection-shojin.jpg) · [Mangual](touch-selection-strikersflail.jpg) | [Lança](small-selection-shojin.jpg) · [Mangual](small-selection-strikersflail.jpg) |
| Seleção dos artefatos | [Martelo](desktop-selection-hullcrusher.jpg) · [Machado](desktop-selection-titanichydra.jpg) | [Martelo](touch-selection-hullcrusher.jpg) · [Machado](touch-selection-titanichydra.jpg) | [Martelo](small-selection-hullcrusher.jpg) · [Machado](small-selection-titanichydra.jpg) |
| Fichas e retirada | [Completos](desktop-completed-sheet.jpg) · [Artefatos](desktop-artifacts-sheet.jpg) · [Volta](desktop-returned.jpg) | [Completos](touch-completed-sheet.jpg) · [Artefatos](touch-artifacts-sheet.jpg) · [Volta](touch-returned.jpg) | [Completos](small-completed-sheet.jpg) · [Artefatos](small-artifacts-sheet.jpg) · [Volta](small-returned.jpg) |
| Sword + Tear | [Slot](desktop-shojin-bag.jpg) · [Unidade](desktop-shojin-hero.jpg) · [Fusão](desktop-shojin-merged.jpg) · [Cópias](desktop-shojin-copies.jpg) | [Slot](touch-shojin-bag.jpg) · [Unidade](touch-shojin-hero.jpg) · [Fusão](touch-shojin-merged.jpg) · [Cópias](touch-shojin-copies.jpg) | [Slot](small-shojin-bag.jpg) · [Unidade](small-shojin-hero.jpg) · [Fusão](small-shojin-merged.jpg) · [Cópias](small-shojin-copies.jpg) |
| Belt + Gloves | [Slot](desktop-strikersflail-bag.jpg) · [Unidade](desktop-strikersflail-hero.jpg) · [Fusão](desktop-strikersflail-merged.jpg) · [Cópias](desktop-strikersflail-copies.jpg) | [Slot](touch-strikersflail-bag.jpg) · [Unidade](touch-strikersflail-hero.jpg) · [Fusão](touch-strikersflail-merged.jpg) · [Cópias](touch-strikersflail-copies.jpg) | [Slot](small-strikersflail-bag.jpg) · [Unidade](small-strikersflail-hero.jpg) · [Fusão](small-strikersflail-merged.jpg) · [Cópias](small-strikersflail-copies.jpg) |
| Sobre as criaturas | [Preparação](desktop-equipped.jpg) · [Luta](desktop-battle.jpg) · [Dano](desktop-damage.jpg) | [Preparação](touch-equipped.jpg) · [Luta](touch-battle.jpg) · [Dano](touch-damage.jpg) | [Preparação](small-equipped.jpg) · [Luta](small-battle.jpg) · [Dano](small-damage.jpg) |

[WebGL](webgl.json): [mochila](webgl-bag.jpg) · [equipados](webgl-equipped.jpg) · [início](webgl-battle.jpg) · [dano](webgl-damage.jpg).

Na ficha, os elos vazados aparecem a 32 px. Na fileira equipada, o ajuste FIT deixa cerca de 8 px de altura nas telas móveis. Nessa escala o mangual se reconhece sobretudo pelo arco claro e pelo peso separado; perde-se a abertura individual dos elos. Na preparação, o contador de unidades divide espaço com a fileira e desaparece ao iniciar a luta.

## Integridade e testes

Base `d3fbec05`: 53 rigs antes e 57 depois. Dos 123 arquivos comparados por SHA-256, só mudaram os quatro PNGs públicos desta família. Pilotos, originais e `inventory.json` permaneceram idênticos. `pnpm atlas:items --check` verificou os 60 ícones. O TypeScript estrito passou para o novo teste e o catálogo importado, com `@types/node` externo.

`pnpm test __tests__/item-rig`: 222 casos em 14 arquivos. `ItemIconLayout`, `ItemMergePreview`, `InventoryBagSlots` e `ItemTransfer`: 43 casos. As máscaras de área e contorno distinguem os seis pares em coordenadas locais e finais a 32 e 16 px. Os testes também isolam as cabeças e verificam conexão e vão do mangual.

Mutações revertidas: registrar `shojin` duas vezes produziu `Duplicate item rig: shojin`. Substituir o corpo da Hydra pelo martelo recolorido zerou a diferença local nos dois tamanhos. Usar apenas a pose final reprovou o teste da cópia nos dois tamanhos.
