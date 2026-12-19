# GRI-168 — Tecidos e couro

![Comparativo dos tecidos e pilotos](contact.png)

Da esquerda para a direita: Cloak, Belt, Night Edge, Sunfire Cape, Quicksilver Band, Rabadon's Death Cap, Sword, Death Blade e Trinity Force. A primeira linha mostra o original normalizado à esquerda e o novo ícone à direita, ambos a 32×32. Seguem o PNG nativo, a simulação a 16 px, os seis corpos isolados em ambas as escalas e a ampliação de 4×. Na raiz, execute `pnpm exec node docs/evidence/gri-168/contact.mjs` para refazer a folha.

## Reproduzir no jogo

1. Em preparação, posicione três personagens vizinhos. Em `<>` → `item` → `spawn`, crie `cloak`, `belt`, `nightedge`, `sunfire`, `quicksilver`, `rabadon`, `sword`, `deathblade` e `trinityforce`. Abra o baú e compare os dois componentes lado a lado. Arraste cada item para a esquerda do painel para ver o realce sem ativar outra receita.
2. Equipe os três pilotos na terceira unidade. Na primeira, coloque Cloak, Night Edge e Sunfire. Na segunda, Belt, Quicksilver e Rabadon. Compare as duas fichas e retire os itens clicando em cada ícone. Confira a volta à mochila.
3. Crie os pares da tabela pelo debug, incluindo uma cópia de `bloodthirster` para comparar na última receita. Arraste o segundo ingrediente sobre o primeiro na bolsa: a dica mostra o resultado; soltar só reordena. Equipe o primeiro, arraste o segundo sobre a unidade, confira a prévia e solte. Retire o resultado pela ficha e compare as duas cópias. Guarde um exemplar de cada um dos três primeiros resultados na segunda unidade para liberar espaço na bolsa.
4. Retire esses três resultados e restaure os grupos do passo 2. Comece o combate com a mochila aberta. Ela fecha e os nove ícones continuam visíveis durante os golpes.

**Receitas:** conforme `ItemRegistry.ts`, Sword + Vest produz Night Edge. Sword + Cloak produz Bloodthirster, divergindo do texto original da tarefa. As duas combinações foram incluídas no roteiro e as regras permaneceram intactas.

## Capturas reais do Chromium

Na raiz, rode `pnpm dev-nolog --port 7168 --strictPort --host 127.0.0.1`. Nesta pasta, com Playwright 1.65.1 externo e Chromium, rode `pnpm exec node check.mjs` separadamente com `MODE=desktop CANVAS=1`, `MODE=touch`, `MODE=small` e `MODE=webgl`. `GF_URL` substitui o endereço. O roteiro prepara o time pela cena. Canvas usa o formulário de debug, mouse ou toque emulado via CDP. WebGL é uma verificação complementar com `spawnItem` e `requestEquip` diretamente na cena.

| Cenário | [Desktop 1440×900](desktop.json) | [Toque 390×844](touch.json) | [Toque 360×800](small.json) |
|---|---|---|---|
| Preparação | [Bolsa](desktop-bag.jpg) · [Equipados](desktop-equipped.jpg) | [Bolsa](touch-bag.jpg) · [Equipados](touch-equipped.jpg) | [Bolsa](small-bag.jpg) · [Equipados](small-equipped.jpg) |
| Seleção | [Cloak](desktop-selection-cloak.jpg) · [Belt](desktop-selection-belt.jpg) | [Cloak](touch-selection-cloak.jpg) · [Belt](touch-selection-belt.jpg) | [Cloak](small-selection-cloak.jpg) · [Belt](small-selection-belt.jpg) |
| Mantos | [Night](desktop-selection-nightedge.jpg) · [Sunfire](desktop-selection-sunfire.jpg) | [Night](touch-selection-nightedge.jpg) · [Sunfire](touch-selection-sunfire.jpg) | [Night](small-selection-nightedge.jpg) · [Sunfire](small-selection-sunfire.jpg) |
| Faixa e chapéu | [Faixa](desktop-selection-quicksilver.jpg) · [Chapéu](desktop-selection-rabadon.jpg) | [Faixa](touch-selection-quicksilver.jpg) · [Chapéu](touch-selection-rabadon.jpg) | [Faixa](small-selection-quicksilver.jpg) · [Chapéu](small-selection-rabadon.jpg) |
| Fichas | [A](desktop-trio-sheet.jpg) · [B](desktop-cold-sheet.jpg) · [Retirada](desktop-returned.jpg) | [A](touch-trio-sheet.jpg) · [B](touch-cold-sheet.jpg) · [Retirada](touch-returned.jpg) | [A](small-trio-sheet.jpg) · [B](small-cold-sheet.jpg) · [Retirada](small-returned.jpg) |
| Sword + Vest | [Prévia](desktop-nightedge-hero.jpg) · [Fusão](desktop-nightedge-merged.jpg) | [Prévia](touch-nightedge-hero.jpg) · [Fusão](touch-nightedge-merged.jpg) | [Prévia](small-nightedge-hero.jpg) · [Fusão](small-nightedge-merged.jpg) |
| Belt + Vest | [Prévia](desktop-sunfire-hero.jpg) · [Fusão](desktop-sunfire-merged.jpg) | [Prévia](touch-sunfire-hero.jpg) · [Fusão](touch-sunfire-merged.jpg) | [Prévia](small-sunfire-hero.jpg) · [Fusão](small-sunfire-merged.jpg) |
| Cloak + Gloves | [Prévia](desktop-quicksilver-hero.jpg) · [Fusão](desktop-quicksilver-merged.jpg) | [Prévia](touch-quicksilver-hero.jpg) · [Fusão](touch-quicksilver-merged.jpg) | [Prévia](small-quicksilver-hero.jpg) · [Fusão](small-quicksilver-merged.jpg) |
| Rod + Rod | [Prévia](desktop-rabadon-hero.jpg) · [Fusão](desktop-rabadon-merged.jpg) | [Prévia](touch-rabadon-hero.jpg) · [Fusão](touch-rabadon-merged.jpg) | [Prévia](small-rabadon-hero.jpg) · [Fusão](small-rabadon-merged.jpg) |
| Sword + Cloak | [Prévia](desktop-bloodthirster-hero.jpg) · [Fusão](desktop-bloodthirster-merged.jpg) | [Prévia](touch-bloodthirster-hero.jpg) · [Fusão](touch-bloodthirster-merged.jpg) | [Prévia](small-bloodthirster-hero.jpg) · [Fusão](small-bloodthirster-merged.jpg) |
| Combate | [Início](desktop-battle.jpg) · [Dano](desktop-damage.jpg) | [Início](touch-battle.jpg) · [Dano](touch-damage.jpg) | [Início](small-battle.jpg) · [Dano](small-damage.jpg) |

As prévias na bolsa e as cópias após retirada seguem `<perfil>-<chave>-bag.jpg` e `<perfil>-<chave>-copies.jpg`. [WebGL](webgl.json): [bolsa](webgl-bag.jpg), [equipados](webgl-equipped.jpg), [início](webgl-battle.jpg) e [dano](webgl-damage.jpg).

A ficha mostra as dobras e ferragens a 32 px. No celular a escala FIT reduz a fileira de 16 px lógicos a cerca de 8 px. O contorno claro, o capuz violeta e a orla em fogo distinguem as três capas. Costuras e ilhós perdem definição. O contador de unidades fica parcialmente sobre a fileira durante a preparação e desaparece em combate.

## Autoria e integridade

Base `a0fa59d8`: 41 → 47 rigs autorais. Dos 123 arquivos comparados por SHA-256, mudaram somente os seis PNGs públicos da família. Originais, `inventory.json`, pilotos e demais artes ficaram idênticos. `pnpm atlas:items --check` verificou os 60 ícones (240 KiB RGBA). A folha e as capturas ficam apenas na documentação.

O [guia de autoria](../../item-rig.md#tecidos-e-couro--gri-168) descreve as peças. Cloak e Sunfire compartilham `bezel` no fecho; Belt usa `strap` no passador. As pregas partem de pontos distintos e os arcos da tira rígida e da faixa flexível variam em curvatura e afilamento. A primeira verificação detectou uma chama lateral de Sunfire invadindo a margem; a posição e a inclinação foram corrigidas.

`pnpm test __tests__/item-rig`: 181 testes em 12 arquivos. Os 15 pares superaram 0,15 de diferença tanto na área quanto no contorno, no referencial local e na pose final, a 32 e 16 px. As mutações reprovaram a omissão de Quicksilver, a duplicata de Cloak, Belt como completo, a aba de Rabadon deslocada e a substituição de Night Edge por Cloak recolorida e girada (diferença local zero nos dois tamanhos). Todas foram desfeitas. Os 54 testes de integração de layout, slots, prévia e transferência passaram. A verificação estrita do índice e de `ItemRigTextiles.test.ts` usou tipos Node externos.
