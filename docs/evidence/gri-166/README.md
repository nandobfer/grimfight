# GRI-166 — Luvas e manoplas

![Seis equipamentos e três pilotos](contact.png)

Da esquerda para a direita: Gloves, Thief's Gloves, Jeweled Gauntlet, Hand of Justice, Sterak's Gauge, Seeker's Arm Guard, Sword, Death Blade e Trinity Force. A primeira linha mostra o original normalizado à esquerda e o novo ícone à direita, ambos a 32×32. A seguir: PNG nativo, simulação da fileira equipada, corpo isolado a 32 e 16 px e ampliação 4×. Gere na raiz com `pnpm exec node docs/evidence/gri-166/contact.mjs`.

## Reproduzir na prévia

1. Em preparação, posicione quatro personagens vizinhos. Em `<>` → `item` → `spawn`, crie `jeweledgauntlet`, `handofjustice`, `sterak`, `gloves`, `seekersarmguard`, `thiefsgloves`, `sword`, `deathblade` e `trinityforce`. Compare na mochila e observe o realce branco durante o arraste.
2. Equipe as três manoplas na primeira unidade, Gloves e a braçadeira na segunda, Thief's Gloves sozinha na terceira e os pilotos na quarta. Abra as três primeiras fichas e retire os itens clicando nos ícones.
3. Reequipe a dupla e tente combinar uma nova Gloves com a da segunda unidade. A braçadeira impede a fusão. Equipe Thief's Gloves na terceira, tente adicionar a Gloves avulsa e confira que ela permanece na mochila. Retire Thief's Gloves.
4. Crie outra Gloves. Arraste uma sobre a outra na mochila: a prévia mostra Thief's Gloves e soltar apenas reorganiza. Equipe uma Gloves na primeira unidade vazia, arraste a segunda até ela e solte. Confira o resultado na ficha, retire e compare com a cópia do debug. Repita com Rod + Gloves, Tear + Gloves e Sword + Belt.
5. Restaure a distribuição do passo 2. Inicie a luta com a mochila aberta. Confira o fechamento, os ícones sobre as barras, os dois equipamentos temporários na terceira unidade e sua remoção ao voltar à preparação.

## Capturas do navegador

Na raiz, use `pnpm dev-nolog --port 7166 --strictPort`. Nesta pasta, rode `pnpm exec node check.mjs` com Playwright 1.65.1 externo e Chromium, uma vez por perfil: `MODE=desktop CANVAS=1`, `MODE=touch`, `MODE=small` ou `MODE=webgl`. `GF_URL` substitui a URL. O roteiro monta a equipe na cena, usa o formulário de debug e arrasta pelo canvas com mouse ou toque via CDP. O perfil WebGL usa `spawnItem` e `requestEquip` diretamente. O combate começa no andar 7 a meia velocidade e acelera após a captura de dano.

| Estado | [Desktop 1440×900](desktop.json) | [Toque 390×844](touch.json) |
|---|---|---|
| Preparação | [Mochila](desktop-bag.jpg) · [Fileiras](desktop-equipped.jpg) | [Mochila](touch-bag.jpg) · [Fileiras](touch-equipped.jpg) |
| Seleção | [Gloves](desktop-selection-gloves.jpg) · [Thief](desktop-selection-thiefsgloves.jpg) · [Jeweled](desktop-selection-jeweledgauntlet.jpg) · [Justice](desktop-selection-handofjustice.jpg) · [Sterak](desktop-selection-sterak.jpg) · [Seeker](desktop-selection-seekersarmguard.jpg) | [Gloves](touch-selection-gloves.jpg) · [Thief](touch-selection-thiefsgloves.jpg) · [Jeweled](touch-selection-jeweledgauntlet.jpg) · [Justice](touch-selection-handofjustice.jpg) · [Sterak](touch-selection-sterak.jpg) · [Seeker](touch-selection-seekersarmguard.jpg) |
| Fichas | [Trio](desktop-trio-sheet.jpg) · [Dupla](desktop-pair-sheet.jpg) · [Luvas](desktop-solo-sheet.jpg) · [Retirada](desktop-returned.jpg) | [Trio](touch-trio-sheet.jpg) · [Dupla](touch-pair-sheet.jpg) · [Luvas](touch-solo-sheet.jpg) · [Retirada](touch-returned.jpg) |
| Recusas | [Fusão](desktop-refused-merge.jpg) · [Equipamento](desktop-refused-equip.jpg) | [Fusão](touch-refused-merge.jpg) · [Equipamento](touch-refused-equip.jpg) |
| Gloves + Gloves | [Mochila](desktop-thiefsgloves-bag.jpg) · [Unidade](desktop-thiefsgloves-hero.jpg) · [Resultado](desktop-thiefsgloves-merged.jpg) · [Cópias](desktop-thiefsgloves-copies.jpg) | [Mochila](touch-thiefsgloves-bag.jpg) · [Unidade](touch-thiefsgloves-hero.jpg) · [Resultado](touch-thiefsgloves-merged.jpg) · [Cópias](touch-thiefsgloves-copies.jpg) |
| Rod + Gloves | [Mochila](desktop-jeweledgauntlet-bag.jpg) · [Unidade](desktop-jeweledgauntlet-hero.jpg) · [Resultado](desktop-jeweledgauntlet-merged.jpg) · [Cópias](desktop-jeweledgauntlet-copies.jpg) | [Mochila](touch-jeweledgauntlet-bag.jpg) · [Unidade](touch-jeweledgauntlet-hero.jpg) · [Resultado](touch-jeweledgauntlet-merged.jpg) · [Cópias](touch-jeweledgauntlet-copies.jpg) |
| Tear + Gloves | [Mochila](desktop-handofjustice-bag.jpg) · [Unidade](desktop-handofjustice-hero.jpg) · [Resultado](desktop-handofjustice-merged.jpg) · [Cópias](desktop-handofjustice-copies.jpg) | [Mochila](touch-handofjustice-bag.jpg) · [Unidade](touch-handofjustice-hero.jpg) · [Resultado](touch-handofjustice-merged.jpg) · [Cópias](touch-handofjustice-copies.jpg) |
| Sword + Belt | [Mochila](desktop-sterak-bag.jpg) · [Unidade](desktop-sterak-hero.jpg) · [Resultado](desktop-sterak-merged.jpg) · [Cópias](desktop-sterak-copies.jpg) | [Mochila](touch-sterak-bag.jpg) · [Unidade](touch-sterak-hero.jpg) · [Resultado](touch-sterak-merged.jpg) · [Cópias](touch-sterak-copies.jpg) |
| Rodada | [Início](desktop-battle.jpg) · [Dano](desktop-damage.jpg) · [Volta](desktop-idle.jpg) | [Início](touch-battle.jpg) · [Dano](touch-damage.jpg) · [Volta](touch-idle.jpg) |

- Emulação compacta 360×800: [mochila](small-bag.jpg), [realce](small-selection-gloves.jpg), [fileiras](small-equipped.jpg).
- [WebGL](webgl.json): [mochila](webgl-bag.jpg), [fileiras](webgl-equipped.jpg), [dano](webgl-damage.jpg), [volta](webgl-idle.jpg).

No celular emulado, a escala FIT reduz os 16 px lógicos para cerca de 8 px de tela. Os rebites e as costuras perdem detalhe. Na fileira, destacam-se a faixa magenta, o punho âmbar vertical e as garras sobre vermelho.

Para ver o realce de Thief's Gloves em [390×844](touch-selection-thiefsgloves.jpg) e [360×800](small-selection-thiefsgloves.jpg), arraste o ícone à esquerda da mochila até 40% da largura da tela. Ao voltar ao slot, a dica pode cobrir a borda inferior. Antes da captura, o roteiro projeta a borda completa em coordenadas de tela e exige que ela fique dentro da janela e fora do retângulo da dica React. No controle de regressão em 360×800, o gesto antigo foi rejeitado: a dica começava em 318 px e a borda ia até 328 px.

## Integridade

Base `a787d0b2`. Comparação SHA-256 de 123 arquivos: mudaram apenas os seis PNGs públicos. `pnpm atlas:items --check` verificou 60 ícones. `pnpm test __tests__/item-rig/` e `pnpm test __tests__/game-items/` cobrem o catálogo, a renderização e as regras de equipamentos.

`ItemRigGauntlets.test.ts` compara área e contorno dos 15 pares em coordenadas locais e no quadro final, nos dois tamanhos. A primeira versão de Hand of Justice ficou próxima de Gloves na máscara local de 16 px (diferença de área de 0,122). O punho ficou mais estreito e alto, mantendo o limiar de 0,15. Segmentos e rebites são compartilhados. O controle de regressão compara dedos e punhos recoloridos sob poses diferentes com seus originais e com peças de outras proporções.
