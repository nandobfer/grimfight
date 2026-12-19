# GRI-160 — Espadas e lâminas mágicas

![Comparativo dos ícones](contact.png)

Colunas: Sword, Death Blade, Bloodthirster, Infinity Edge, Guinsoo's Rage Blade, Lich Bane, Flicker Blade, Wit's End e Trinity Force. Em cada par da primeira linha, à esquerda está o original normalizado e à direita a saída de 32×32. Abaixo: tamanho nativo, simulação a 16×16, revisão sem brilhos e ampliação de 3×. A folha é apenas documental.

## Reproduzir

1. Em preparação, posicione três personagens vizinhos. Abra `<>` e use `item → spawn` para `bloodthirster`, `deathblade`, `sword`, `trinityforce`, `infinityedge`, `guinsoo`, `lichbane`, `flickerblade`, `witsend`, nessa ordem. Abra a mochila e compare os dentes e o sulco da Bloodthirster com os dois fios da Death Blade.
2. Equipe os três completos novos na primeira unidade, os três artefatos novos na segunda e os pilotos na terceira. Abra as fichas das duas primeiras, retire os seis itens clicando em seus ícones e reequipe os artefatos.
3. Crie um par de componentes por vez. Arraste o segundo sobre o primeiro na mochila e solte: o slot mostra a receita e reorganiza. Equipe o primeiro e leve o segundo à mesma criatura. Confira a prévia, solte, abra a ficha e devolva o resultado à mochila. Deve haver duas cópias iguais, uma do debug e uma da fusão.
4. Reequipe os completos. Na terceira unidade, substitua Trinity Force pela segunda Bloodthirster e coloque-a junto de Death Blade. Acrescente coletes para rolar a mochila. Feche e inicie o combate.

## Ferramentas

Na raiz, `pnpm exec node docs/evidence/gri-160/contact.mjs` recria a folha. `pnpm atlas:items --check` confere os 60 ícones. A comparação SHA-256 com a base `859272c6` encontrou mudanças somente nas seis armas.

Para capturas, rode `pnpm dev-nolog --port 7160 --strictPort` na raiz e `pnpm exec node check.mjs` nesta pasta com Playwright externo. `GF_URL` substitui a URL padrão. `MODE=desktop`, `MODE=touch` ou `MODE=small` restringe a execução. O roteiro prepara três personagens na cena e cria os nove equipamentos pela interface de debug nos perfis móveis. Para o desktop e os componentes, chama `spawnItem` diretamente. Arrasta no canvas por mouse ou toque via CDP, abre fichas, mede ícones e verifica o estado da rodada. Os perfis móveis são emulações do Chromium.

## Capturas do navegador

### Seleção direta na mochila

Compare os dois primeiros slots dos completos em repouso: a Bloodthirster concentra a prata nos três dentes acima do sulco vermelho; a Death Blade abre dois fios em leque. Pressione a Bloodthirster e depois a Lich Bane, uma de cada vez. Inicie o arraste e volte ao slot de origem sem soltar. Confira o contorno branco em volta das molduras prata e ouro. O roteiro aguarda a borda visível, acima do ícone, centrada nele e com opacidade acima de 95% antes de capturar a dica do próprio equipamento. O toque imóvel pode mostrar apenas a dica, com a borda atrás do painel.

| Tela | Em repouso | Prata | Ouro |
|---|---|---|---|
| 360×800 | [Par](small-bag.jpg) | [Bloodthirster](small-selection-bloodthirster.jpg) | [Lich Bane](small-selection-lichbane.jpg) |
| 390×844 | [Par](touch-bag.jpg) | [Bloodthirster](touch-selection-bloodthirster.jpg) | [Lich Bane](touch-selection-lichbane.jpg) |
| 1440×900 | [Par](desktop-bag.jpg) | [Bloodthirster](desktop-selection-bloodthirster.jpg) | [Lich Bane](desktop-selection-lichbane.jpg) |

### Desktop 1440×900

O roteiro completo de mouse rodou em [Canvas, preset Econômico](desktop.json) com `MODE=desktop CANVAS=1`. A renderização de WebGL por software ficou lenta demais para concluir todos os arrastes. Para a comparação visual adicional em WebGL, `MODE=desktop WEBGL_STILLS=1` equipa os itens pela cena, usando `requestEquip`.

- WebGL: [mochila](webgl-bag.jpg) · [equipados](webgl-equipped.jpg) · [combate](webgl-battle.jpg)
- [Mochila](desktop-bag.jpg) · [Receitas de Cloak](desktop-selection.jpg) · [Rolagem](desktop-scroll.jpg)
- [Equipados](desktop-equipped.jpg) · [Completos](desktop-completed-sheet.jpg) · [Artefatos](desktop-artifact-sheet.jpg) · [Retirada](desktop-returned.jpg)
- Bloodthirster: [mochila](desktop-bloodthirster-bag.jpg) · [prévia](desktop-bloodthirster-hero.jpg) · [fusão](desktop-bloodthirster-merged.jpg)
- Infinity Edge: [mochila](desktop-infinityedge-bag.jpg) · [prévia](desktop-infinityedge-hero.jpg) · [fusão](desktop-infinityedge-merged.jpg)
- Guinsoo: [mochila](desktop-guinsoo-bag.jpg) · [prévia](desktop-guinsoo-hero.jpg) · [fusão](desktop-guinsoo-merged.jpg)
- [Pilotos](desktop-pilots.jpg) · [Bloodthirster e Death Blade](desktop-comparison.jpg) · [Combate](desktop-battle.jpg)

### Celular emulado, Canvas

| Estado | [390×844](touch.json) | [360×800](small.json) |
|---|---|---|
| Mochila | [abrir](touch-bag.jpg) | [abrir](small-bag.jpg) |
| Receitas de Cloak | [abrir](touch-selection.jpg) | [abrir](small-selection.jpg) |
| Fileiras equipadas | [abrir](touch-equipped.jpg) | [abrir](small-equipped.jpg) |
| Ficha de completos | [abrir](touch-completed-sheet.jpg) | [abrir](small-completed-sheet.jpg) |
| Ficha de artefatos | [abrir](touch-artifact-sheet.jpg) | [abrir](small-artifact-sheet.jpg) |
| Retorno à mochila | [abrir](touch-returned.jpg) | [abrir](small-returned.jpg) |
| Sword + Cloak | [mochila](touch-bloodthirster-bag.jpg) · [prévia](touch-bloodthirster-hero.jpg) · [fusão](touch-bloodthirster-merged.jpg) | [mochila](small-bloodthirster-bag.jpg) · [prévia](small-bloodthirster-hero.jpg) · [fusão](small-bloodthirster-merged.jpg) |
| Sword + Gloves | [mochila](touch-infinityedge-bag.jpg) · [prévia](touch-infinityedge-hero.jpg) · [fusão](touch-infinityedge-merged.jpg) | [mochila](small-infinityedge-bag.jpg) · [prévia](small-infinityedge-hero.jpg) · [fusão](small-infinityedge-merged.jpg) |
| Bow + Bow | [mochila](touch-guinsoo-bag.jpg) · [prévia](touch-guinsoo-hero.jpg) · [fusão](touch-guinsoo-merged.jpg) | [mochila](small-guinsoo-bag.jpg) · [prévia](small-guinsoo-hero.jpg) · [fusão](small-guinsoo-merged.jpg) |
| Pilotos | [abrir](touch-pilots.jpg) | [abrir](small-pilots.jpg) |
| Bloodthirster e Death Blade | [abrir](touch-comparison.jpg) | [abrir](small-comparison.jpg) |
| Rolagem | [abrir](touch-scroll.jpg) | [abrir](small-scroll.jpg) |
| Combate | [abrir](touch-battle.jpg) | [abrir](small-battle.jpg) |

Com `FIT`, os 16 pixels lógicos equipados ocupam cerca de 8 pixels de tela nesses dois perfis. O sulco e os dentes ficam mais claros na ficha. Na preparação o contador do tabuleiro aparece atrás de parte da fileira; em combate ele desaparece.
