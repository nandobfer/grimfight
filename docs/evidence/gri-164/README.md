# GRI-164 — Cristais e núcleos mágicos

![Antes e depois dos cinco equipamentos com os três pilotos](contact.png)

Da esquerda para a direita: Tear, Blue Buff, Red Buff, Talisman of Ascension, Ionic Spark, Sword, Death Blade e Trinity Force. A primeira linha compara o original normalizado à esquerda com a nova arte à direita, ambos em 32×32. Abaixo estão o PNG nativo, a simulação de 16×16, a estrutura isolada nos dois tamanhos e a ampliação de 4×. Para refazer a folha na raiz: `pnpm exec node docs/evidence/gri-164/contact.mjs`.

## Reproduzir em preparação

1. Posicione três personagens vizinhos. Em `<>` → `item` → `spawn`, crie `bluebuff`, `redbuff`, `ionicspark`, `tear`, `talismanofascension`, `sword`, `deathblade` e `trinityforce`. Abra a mochila e observe a borda branca ao iniciar cada arraste.
2. Equipe Sword, Death Blade e Trinity Force na terceira unidade. Na primeira, coloque Blue Buff, Red Buff e Ionic Spark nessa ordem. Na segunda, coloque Tear e Talisman. Abra as fichas da segunda e da primeira, devolva os itens à mochila clicando nos ícones e reequipe a segunda.
3. Em cada receita abaixo, crie os dois componentes pelo debug. Para Tear, selecione uma vez e pressione `spawn` duas vezes. Arraste o segundo sobre o primeiro na mochila: a dica mostra a receita e soltar apenas reorganiza os componentes. Equipe o primeiro e leve o segundo à mesma unidade. Confira a prévia e solte. Abra a ficha, retire o resultado e compare as duas cópias na mochila.
4. Reequipe o trio na primeira unidade e inicie o combate com a mochila aberta. Confira o fechamento do painel e as fileiras durante a troca de golpes.

## Conferência no navegador

Na raiz, use `pnpm dev-nolog --port 7164 --strictPort`. Com Playwright externo, execute `pnpm exec node check.mjs` nesta pasta, uma vez por perfil. `GF_URL` substitui a URL. Os celulares são emulados em Chromium com toque via CDP. O roteiro monta o time na cena, usa o formulário de debug e arrasta no canvas. Em `MODE=webgl`, a conferência complementar usa `spawnItem` e `requestEquip` diretamente. Para o combate o roteiro prepara o andar 7 a meia velocidade e verifica os cinco sprites antes e depois da captura com perda de vida.

| Estado | [Desktop 1440×900](desktop.json) `MODE=desktop CANVAS=1` | [Celular 390×844](touch.json) `MODE=touch` |
|---|---|---|
| Mochila | [Família](desktop-bag.jpg) | [Família](touch-bag.jpg) |
| Seleção | [Tear](desktop-selection-tear.jpg) · [Blue](desktop-selection-bluebuff.jpg) · [Red](desktop-selection-redbuff.jpg) · [Talisman](desktop-selection-talismanofascension.jpg) · [Ionic](desktop-selection-ionicspark.jpg) | [Tear](touch-selection-tear.jpg) · [Blue](touch-selection-bluebuff.jpg) · [Red](touch-selection-redbuff.jpg) · [Talisman](touch-selection-talismanofascension.jpg) · [Ionic](touch-selection-ionicspark.jpg) |
| Equipados e fichas | [Fileiras](desktop-equipped.jpg) · [Trio](desktop-trio-sheet.jpg) · [Dupla](desktop-pair-sheet.jpg) · [Retirada](desktop-returned.jpg) | [Fileiras](touch-equipped.jpg) · [Trio](touch-trio-sheet.jpg) · [Dupla](touch-pair-sheet.jpg) · [Retirada](touch-returned.jpg) |
| Tear + Tear | [Mochila](desktop-bluebuff-bag.jpg) · [Unidade](desktop-bluebuff-hero.jpg) · [Fusão](desktop-bluebuff-merged.jpg) · [Cópias](desktop-bluebuff-copies.jpg) | [Mochila](touch-bluebuff-bag.jpg) · [Unidade](touch-bluebuff-hero.jpg) · [Fusão](touch-bluebuff-merged.jpg) · [Cópias](touch-bluebuff-copies.jpg) |
| Bow + Belt | [Mochila](desktop-redbuff-bag.jpg) · [Unidade](desktop-redbuff-hero.jpg) · [Fusão](desktop-redbuff-merged.jpg) · [Cópias](desktop-redbuff-copies.jpg) | [Mochila](touch-redbuff-bag.jpg) · [Unidade](touch-redbuff-hero.jpg) · [Fusão](touch-redbuff-merged.jpg) · [Cópias](touch-redbuff-copies.jpg) |
| Rod + Cloak | [Mochila](desktop-ionicspark-bag.jpg) · [Unidade](desktop-ionicspark-hero.jpg) · [Fusão](desktop-ionicspark-merged.jpg) · [Cópias](desktop-ionicspark-copies.jpg) | [Mochila](touch-ionicspark-bag.jpg) · [Unidade](touch-ionicspark-hero.jpg) · [Fusão](touch-ionicspark-merged.jpg) · [Cópias](touch-ionicspark-copies.jpg) |
| Combate | [Início](desktop-battle.jpg) · [Dano](desktop-damage.jpg) | [Início](touch-battle.jpg) · [Dano](touch-damage.jpg) |

- `MODE=small`, 360×800: [mochila](small-bag.jpg), [Tear](small-selection-tear.jpg), [Blue Buff](small-selection-bluebuff.jpg), [Red Buff](small-selection-redbuff.jpg), [Talisman](small-selection-talismanofascension.jpg), [Ionic Spark](small-selection-ionicspark.jpg), [equipados](small-equipped.jpg).
- [WebGL](webgl.json), `MODE=webgl`: [mochila](webgl-bag.jpg), [equipados](webgl-equipped.jpg), [início](webgl-battle.jpg), [dano](webgl-damage.jpg).

## Leitura em jogo

Na mochila, a ponta inclinada e o reflexo lateral da Tear a separam das placas em torno da espiral do Blue Buff. No Red Buff, o veio amarelo contorna a crosta e sobe até a chama. No Ionic Spark, o raio cruza a diagonal dos eletrodos. O espaço escuro ao redor dos raios do Talisman separa o medalhão da moldura de ouro.

Na ficha, os ícones ocupam 32 px. Sobre as unidades, os 16 px lógicos chegam a cerca de 8 px de tela no celular com `FIT`. Nessa escala, as facetas e o relevo perdem detalhe; no trio ainda se destacam o círculo azul, a chama laranja e a faixa elétrica transversal. O contador de unidades aparece atrás da fileira na preparação. Efeitos de combate podem cobri-la por instantes. O arraste com WebGL por software foi lento; o percurso de mouse completo foi registrado em Canvas e as capturas complementares em WebGL.

## Integridade e regressão

Base `2929bd1e`: entre 123 arquivos comparados por SHA-256, mudaram somente os cinco PNGs públicos da família. `pnpm atlas:items --check` conferiu os 60 ícones. A suíte de rigs e os testes de layout, prévia, transferência e realce passaram em 12 arquivos.

`ItemRigCrystals.test.ts` compara área e contorno dos dez pares em 32 e 16 px, no espaço local e no enquadramento do jogo. Na prova de regressão, a máscara de Red Buff recebeu a geometria de Blue Buff pintada de vermelho, preservando a transformação de Red Buff. Os dois tamanhos acusaram diferença local zero. Restaurada a geometria, os oito testes passaram.
