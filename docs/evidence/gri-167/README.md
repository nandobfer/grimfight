# GRI-167 — Armaduras e peitorais

![Comparação das seis armaduras e dos três pilotos](contact.png)

Colunas: Vest, Bramble Vest, Gargoyle Stoneplate, Warmog's Armor, Spirit Visage, Unending Despair, Sword, Death Blade e Trinity Force. No topo, o original normalizado à esquerda e o ícone publicado à direita, ambos a 32×32. Abaixo estão o PNG nativo, a simulação de 16×16, as seis estruturas sem luz nem moldura nos dois tamanhos e a ampliação 4×. Gere com `pnpm exec node docs/evidence/gri-167/contact.mjs` na raiz.

## Reproduzir na prévia

1. Em preparação, posicione três personagens vizinhos. Abra `<>` → `item` → `spawn` e crie `vest`, `bramblevest`, `gargoylestoneplate`, `warmog`, `spiritvisage`, `unendingdespair`, `sword`, `deathblade` e `trinityforce`.
2. Abra a mochila. Compare o aço das escamas com as alças de couro, os espinhos laterais vermelhos com as placas de pedra em V e o trio de tons verdes e frios. Comece cada arraste e confira o realce branco por fora da moldura. Em telas estreitas, leve o ícone para a esquerda da mochila para liberar espaço para a dica.
3. Equipe os pilotos na terceira unidade, os três primeiros itens na primeira e o trio de tons frios na segunda. Na ficha da segunda, compare o relevo das folhas, a gola com inscrições e a abertura iluminada por fogo azul. Retire os itens clicando nos ícones. Repita na primeira e confira o retorno à mochila.
4. Para cada receita da tabela, crie os dois componentes pelo debug. Arraste o segundo sobre o primeiro na mochila: a dica antecipa o resultado e soltar apenas reorganiza. Equipe o primeiro na unidade livre, arraste o segundo até ela e confira a prévia. Solte, abra a ficha e retire o resultado. Compare com a cópia criada no passo 1. Equipe uma das cópias dos três primeiros resultados na segunda unidade para manter os componentes visíveis.
5. Retire os três completos da segunda unidade. Restaure os grupos do passo 3 e inicie a luta com a mochila aberta. Confira que ela fecha e acompanhe os ícones acima das barras durante os golpes.

## Verificações de autoria

Base `c343281d`: 35 rigs autorais antes e 41 depois. Dos 123 arquivos comparados por SHA-256, mudaram apenas os seis PNGs públicos deste pacote. O arquivo `inventory.json`, os originais e os pilotos ficaram intactos. `pnpm atlas:items --check` conferiu os 60 ícones, que ocupam juntos 240 KiB em RGBA a 32×32.

`ItemRigArmor.test.ts` compara os 15 pares pela área e pelo contorno a 32 e 16 px, primeiro no mesmo referencial local e depois na pose final. A troca temporária do corpo de Bramble Vest pelo de Vest deu diferença local zero e reprovou ambos os tamanhos. A redução da largura da ombreira de Bramble também separou seu perfil do de Gargoyle a 16 px. As peças reaproveitam `mechanicalPlate` para relevo e contorno, `claw` para os espinhos, `plate` para a proteção inferior e `facet` para as faces angulares. A malha de Vest e Spirit Visage compartilha a escama com fileiras e materiais diferentes.

Na primeira revisão, um espinho excedia o quadro. Após ajustar as poses, os extremos horizontais de Bramble ficaram em 5–94 e os de Gargoyle em 5–95 no espaço de 100 unidades. O teste rasteriza com margem extra para detectar cortes antes de aplicar a moldura.

## Capturas no Chromium

Na raiz, use `pnpm dev-nolog --port 7167 --strictPort --host 127.0.0.1`. Nesta pasta, com Playwright 1.65.1 externo e Chromium, execute `pnpm exec node check.mjs` para cada ambiente: `MODE=desktop CANVAS=1`, `MODE=touch`, `MODE=small` e `MODE=webgl`. `GF_URL` substitui o endereço. A preparação posiciona a equipe pela cena. Os perfis Canvas usam o formulário de debug e arrastes com mouse ou toque emulado via CDP. A captura complementar WebGL usa `spawnItem` e `requestEquip` diretamente.

| Estado | [Desktop 1440×900](desktop.json) | [Toque 390×844](touch.json) | [Toque 360×800](small.json) |
|---|---|---|---|
| Preparação | [Bolsa](desktop-bag.jpg) · [Equipados](desktop-equipped.jpg) | [Bolsa](touch-bag.jpg) · [Equipados](touch-equipped.jpg) | [Bolsa](small-bag.jpg) · [Equipados](small-equipped.jpg) |
| Seleção | [Vest](desktop-selection-vest.jpg) · [Bramble](desktop-selection-bramblevest.jpg) · [Gargoyle](desktop-selection-gargoylestoneplate.jpg) | [Vest](touch-selection-vest.jpg) · [Bramble](touch-selection-bramblevest.jpg) · [Gargoyle](touch-selection-gargoylestoneplate.jpg) | [Vest](small-selection-vest.jpg) · [Bramble](small-selection-bramblevest.jpg) · [Gargoyle](small-selection-gargoylestoneplate.jpg) |
| Seleção do trio frio | [Warmog](desktop-selection-warmog.jpg) · [Spirit](desktop-selection-spiritvisage.jpg) · [Despair](desktop-selection-unendingdespair.jpg) | [Warmog](touch-selection-warmog.jpg) · [Spirit](touch-selection-spiritvisage.jpg) · [Despair](touch-selection-unendingdespair.jpg) | [Warmog](small-selection-warmog.jpg) · [Spirit](small-selection-spiritvisage.jpg) · [Despair](small-selection-unendingdespair.jpg) |
| Fichas | [A](desktop-trio-sheet.jpg) · [B](desktop-cold-sheet.jpg) · [Retirada](desktop-returned.jpg) | [A](touch-trio-sheet.jpg) · [B](touch-cold-sheet.jpg) · [Retirada](touch-returned.jpg) | [A](small-trio-sheet.jpg) · [B](small-cold-sheet.jpg) · [Retirada](small-returned.jpg) |
| Vest + Vest | [Slot](desktop-bramblevest-bag.jpg) · [Unidade](desktop-bramblevest-hero.jpg) · [Fusão](desktop-bramblevest-merged.jpg) · [Cópias](desktop-bramblevest-copies.jpg) | [Slot](touch-bramblevest-bag.jpg) · [Unidade](touch-bramblevest-hero.jpg) · [Fusão](touch-bramblevest-merged.jpg) · [Cópias](touch-bramblevest-copies.jpg) | [Slot](small-bramblevest-bag.jpg) · [Unidade](small-bramblevest-hero.jpg) · [Fusão](small-bramblevest-merged.jpg) · [Cópias](small-bramblevest-copies.jpg) |
| Vest + Cloak | [Slot](desktop-gargoylestoneplate-bag.jpg) · [Unidade](desktop-gargoylestoneplate-hero.jpg) · [Fusão](desktop-gargoylestoneplate-merged.jpg) · [Cópias](desktop-gargoylestoneplate-copies.jpg) | [Slot](touch-gargoylestoneplate-bag.jpg) · [Unidade](touch-gargoylestoneplate-hero.jpg) · [Fusão](touch-gargoylestoneplate-merged.jpg) · [Cópias](touch-gargoylestoneplate-copies.jpg) | [Slot](small-gargoylestoneplate-bag.jpg) · [Unidade](small-gargoylestoneplate-hero.jpg) · [Fusão](small-gargoylestoneplate-merged.jpg) · [Cópias](small-gargoylestoneplate-copies.jpg) |
| Belt + Belt | [Slot](desktop-warmog-bag.jpg) · [Unidade](desktop-warmog-hero.jpg) · [Fusão](desktop-warmog-merged.jpg) · [Cópias](desktop-warmog-copies.jpg) | [Slot](touch-warmog-bag.jpg) · [Unidade](touch-warmog-hero.jpg) · [Fusão](touch-warmog-merged.jpg) · [Cópias](touch-warmog-copies.jpg) | [Slot](small-warmog-bag.jpg) · [Unidade](small-warmog-hero.jpg) · [Fusão](small-warmog-merged.jpg) · [Cópias](small-warmog-copies.jpg) |
| Tear + Belt | [Slot](desktop-spiritvisage-bag.jpg) · [Unidade](desktop-spiritvisage-hero.jpg) · [Fusão](desktop-spiritvisage-merged.jpg) · [Cópias](desktop-spiritvisage-copies.jpg) | [Slot](touch-spiritvisage-bag.jpg) · [Unidade](touch-spiritvisage-hero.jpg) · [Fusão](touch-spiritvisage-merged.jpg) · [Cópias](touch-spiritvisage-copies.jpg) | [Slot](small-spiritvisage-bag.jpg) · [Unidade](small-spiritvisage-hero.jpg) · [Fusão](small-spiritvisage-merged.jpg) · [Cópias](small-spiritvisage-copies.jpg) |
| Combate | [Início](desktop-battle.jpg) · [Dano](desktop-damage.jpg) | [Início](touch-battle.jpg) · [Dano](touch-damage.jpg) | [Início](small-battle.jpg) · [Dano](small-damage.jpg) |

[WebGL](webgl.json): [bolsa](webgl-bag.jpg) · [equipados](webgl-equipped.jpg) · [início](webgl-battle.jpg) · [dano](webgl-damage.jpg).

Na escala FIT, a fileira de 16 px lógicos ocupa cerca de 8 px de altura no celular. A cor e o recorte das ombreiras continuam mais fáceis de ler que as inscrições e as escamas. A ficha mostra os detalhes a 32 px. Durante a preparação, o contador de unidades coincide parcialmente com a fileira; ele sai ao iniciar a rodada.

`pnpm test __tests__/item-rig` passou em 11 arquivos, incluindo 19 casos da família. Os testes de `ItemIconLayout`, `ItemMergePreview`, `InventoryBagSlots` e `ItemTransfer` passaram nos 43 casos. A checagem TypeScript estrita do catálogo e de `ItemRigArmor.test.ts` usou `@types/node` externo, sem alterar dependências do jogo.
