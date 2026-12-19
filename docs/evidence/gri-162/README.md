# GRI-162 — Armas mecânicas

![Antes e depois dos três mecanismos e dos pilotos](contact.png)

Colunas: Gold Collector, Rapid Fire Cannon, Hextech Gun Blade, Sword, Death Blade e Trinity Force. No topo de cada coluna, original normalizado à esquerda e PNG publicado à direita, ambos em 32×32. Abaixo: tamanho nativo, simulação da fileira a 16 px, mecanismos isolados nos dois tamanhos e ampliação de 4×. A folha é apenas documental.

## Reproduzir na mesma partida

1. Em preparação, posicione três personagens vizinhos. Abra `<>`, campo `item`, e use `spawn` para `goldcollector`, `rapidfirecannon`, `hextechgunblade`, `sword`, `deathblade`, `trinityforce`, outra `sword` e `rod`.
2. Abra a mochila. Compare a boca preta com aro dourado, os três canos com câmara rubra e o fio ciano sobre o guarda-mato. Comece a arrastar cada arma e volte à origem sem soltar para conferir a borda branca de seleção.
3. Equipe as três armas na primeira unidade e os três pilotos na segunda. Abra a ficha da primeira, retire os três itens clicando nos ícones e reequipe na mesma ordem.
4. Arraste Rod sobre Sword na mochila. Confira a prévia da Hextech Gun Blade e solte: os componentes trocam de ordem. Equipe Sword na terceira unidade, arraste Rod sobre ela e solte após conferir a prévia. Compare a arma criada com a terceira da primeira fileira.
5. Abra a bolsa e inicie a rodada. Confira o fechamento e observe os ícones após o primeiro dano.

## Capturas no Chromium

| Estado | [Mouse 1440×900](desktop.json) | [Toque 390×844](touch.json) | [Toque 360×800](small.json) |
|---|---|---|---|
| Mochila | [abrir](desktop-bag.jpg) | [abrir](touch-bag.jpg) | [abrir](small-bag.jpg) |
| Gold Collector | [seleção](desktop-selection-goldcollector.jpg) | [seleção](touch-selection-goldcollector.jpg) | [seleção](small-selection-goldcollector.jpg) |
| Rapid Fire Cannon | [seleção](desktop-selection-rapidfirecannon.jpg) | [seleção](touch-selection-rapidfirecannon.jpg) | [seleção](small-selection-rapidfirecannon.jpg) |
| Hextech Gun Blade | [seleção](desktop-selection-hextechgunblade.jpg) | [seleção](touch-selection-hextechgunblade.jpg) | [seleção](small-selection-hextechgunblade.jpg) |
| Armas e pilotos | [fileiras](desktop-equipped.jpg) | [fileiras](touch-equipped.jpg) | [fileiras](small-equipped.jpg) |
| Ficha | [abrir](desktop-sheet.jpg) | [abrir](touch-sheet.jpg) | [abrir](small-sheet.jpg) |
| Retirada | [mochila](desktop-returned.jpg) | [mochila](touch-returned.jpg) | [mochila](small-returned.jpg) |
| Sword + Rod | [slot](desktop-hextechgunblade-bag.jpg) · [unidade](desktop-hextechgunblade-hero.jpg) | [slot](touch-hextechgunblade-bag.jpg) · [unidade](touch-hextechgunblade-hero.jpg) | [slot](small-hextechgunblade-bag.jpg) · [unidade](small-hextechgunblade-hero.jpg) |
| Fusão e debug | [comparação](desktop-comparison.jpg) | [comparação](touch-comparison.jpg) | [comparação](small-comparison.jpg) |
| Combate | [início](desktop-battle.jpg) · [dano](desktop-damage.jpg) | [início](touch-battle.jpg) · [dano](touch-damage.jpg) | [início](small-battle.jpg) · [dano](small-damage.jpg) |

O percurso completo usa Canvas. Os celulares são emulados com toque via CDP. A escala FIT reduz os 16 px lógicos da fileira para cerca de 8 px na tela móvel. Nessa escala o aro, a câmara rubra e a faixa ciano ajudam a distinguir as armas; o gatilho e os arabescos ficam mais claros na ficha. Na preparação o contador aparece atrás da fileira.

Para a conferência complementar em [WebGL 1440×900](webgl.json), use `MODE=webgl pnpm exec node check.mjs`. Como o WebGL por software ficou lento no formulário, esse perfil usa `spawnItem` e `requestEquip` diretamente para as duas cópias. [Mochila](webgl-bag.jpg) · [equipados](webgl-equipped.jpg) · [início](webgl-battle.jpg) · [dano](webgl-damage.jpg).

## Reprodução automatizada

Na raiz, `pnpm exec node docs/evidence/gri-162/contact.mjs` recria a folha. Inicie `pnpm dev-nolog --port 7162 --strictPort`. Nesta pasta, com Playwright 1.65.1 externo e Chromium, rode `CANVAS=1 pnpm exec node check.mjs`. `MODE=desktop`, `MODE=touch` ou `MODE=small` restringe o perfil. `GF_URL` substitui a URL local.

O roteiro posiciona Edno, Iago e Nala pela cena, cria os itens no formulário de debug, arrasta no canvas e verifica a ordem dos componentes, a textura compartilhada após a fusão, a ficha e as bordas. Após perda de vida, confirma os sete sprites visíveis a 16×16 dentro da arena antes e depois da captura.

## Integridade

- `pnpm atlas:items --check`: 60 ícones verificados. Dos 123 arquivos públicos e arquivados comparados por SHA-256 com `557f69e9`, mudaram somente `goldcollector.png`, `rapidfirecannon.png` e `hextechgunblade.png` em `public/assets/items/`.
- `pnpm test __tests__/item-rig __tests__/game-items/ItemIconLayout.test.ts __tests__/game-items/ItemMergePreview.test.ts __tests__/game-items/ItemTransferIntegration.test.ts`: 72 testes passaram em nove arquivos.
- Os três pares superaram 15% de diferença simétrica relativa à união tanto em área quanto em contorno, em coordenadas locais e finais, a 32 e 16 px. Ao trocar temporariamente a geometria do Rapid Fire Cannon pela do Gold Collector, as máscaras finais ainda passaram e as locais falharam com diferença zero nos dois tamanhos. Restaurada a geometria, os sete testes da família passaram.
