# GRI-165 — Relíquias arcanas

![Antes e depois, tamanhos de jogo, estruturas e ampliação](contact.png)

Colunas: Morellonomicon, Manazane, Dawncore, Innervating Locket, Sword, Death Blade e Trinity Force. Cada par no topo mostra o original normalizado à esquerda e a saída publicada à direita, ambos a 32×32. Seguem o PNG nativo, a simulação a 16×16, a estrutura das relíquias isolada nos dois tamanhos e a ampliação de 4×. Recrie na raiz com `pnpm exec node docs/evidence/gri-165/contact.mjs`.

## Reproduzir na prévia

1. Em preparação, coloque três personagens vizinhos. Abra `<>` e use `item → spawn` para `manazane`, `dawncore`, `innervatinglocket`, `morello`, `sword`, `deathblade`, `trinityforce`, `rod` e `belt`, nessa ordem.
2. Abra a mochila. No ouro, compare a diagonal esmaltada, os vãos ao redor do núcleo âmbar e o medalhão púrpura com elo. Na prata, procure as páginas sob a capa escura e a runa verde. Inicie cada arraste e volte sobre o slot sem soltar para observar a borda branca sobre a moldura.
3. Equipe os três artefatos na primeira unidade, o livro na segunda e os pilotos na terceira. Abra as fichas das duas primeiras e retire as quatro relíquias pelos ícones. Confira a volta à mochila e reequipe o trio.
4. Arraste Belt sobre Rod na mochila. Confira a prévia de Morellonomicon e solte para reordenar. Equipe Rod na segunda unidade e leve Belt até ela. Confira a prévia e solte para fundir. Retire o livro pela ficha, compare as duas cópias e reequipe a recém-criada.
5. Inicie a rodada com a mochila aberta. Observe o fechamento e as duas fileiras durante a troca de golpes.

## Verificações

`pnpm atlas:items --check` verificou 60 ícones. Dos 123 arquivos comparados por SHA-256 com a base `4ac89efc`, mudaram só os quatro PNGs públicos da família. Os originais e `inventory.json` permaneceram intactos.

`ItemRigRelics.test.ts` mede área e contorno dos seis pares em 32 e 16 px, na pose final e em uma janela local comum. A estrutura inclui os engastes, sem os brilhos. O reuso de `core`, do prisma facetado e dos acabamentos metálicos dá unidade à família. Na prova de regressão, a estrutura de Manazane na pose de Dawncore produziu diferença local zero e reprovou os dois tamanhos. Após restaurar a estrutura, os oito testes passaram.

## Capturas do Chromium

Na raiz, inicie `pnpm dev-nolog --port 7165 --strictPort --host 127.0.0.1`. Nesta pasta, com Playwright 1.65.1 externo disponível, rode `CANVAS=1 pnpm exec node check.mjs` e `MODE=webgl pnpm exec node check.mjs`. `GF_URL` substitui a URL. Os perfis móveis usam emulação de toque via CDP. O roteiro posiciona o time pela cena, usa o formulário de debug e arrasta no canvas. Para a captura complementar em WebGL usa `spawnItem` e `requestEquip`. No andar 7, a meia velocidade, espera perda de vida e verifica os quatro sprites de 16×16 dentro do canvas antes e depois da captura.

| Estado | [Mouse 1440×900](desktop.json) | [Toque 390×844](touch.json) | [Toque 360×800](small.json) |
|---|---|---|---|
| Mochila | [Família](desktop-bag.jpg) | [Família](touch-bag.jpg) | [Família](small-bag.jpg) |
| Seleção | [Livro](desktop-selection-morello.jpg) · [Manazane](desktop-selection-manazane.jpg) · [Dawncore](desktop-selection-dawncore.jpg) · [Pingente](desktop-selection-innervatinglocket.jpg) | [Livro](touch-selection-morello.jpg) · [Manazane](touch-selection-manazane.jpg) · [Dawncore](touch-selection-dawncore.jpg) · [Pingente](touch-selection-innervatinglocket.jpg) | [Livro](small-selection-morello.jpg) · [Manazane](small-selection-manazane.jpg) · [Dawncore](small-selection-dawncore.jpg) · [Pingente](small-selection-innervatinglocket.jpg) |
| Equipamento | [Fileiras](desktop-equipped.jpg) · [Trio](desktop-trio-sheet.jpg) · [Livro](desktop-book-sheet.jpg) · [Retirada](desktop-returned.jpg) | [Fileiras](touch-equipped.jpg) · [Trio](touch-trio-sheet.jpg) · [Livro](touch-book-sheet.jpg) · [Retirada](touch-returned.jpg) | [Fileiras](small-equipped.jpg) · [Trio](small-trio-sheet.jpg) · [Livro](small-book-sheet.jpg) · [Retirada](small-returned.jpg) |
| Rod + Belt | [Slot](desktop-morello-bag.jpg) · [Unidade](desktop-morello-hero.jpg) · [Fusão](desktop-morello-merged.jpg) · [Cópias](desktop-morello-copies.jpg) | [Slot](touch-morello-bag.jpg) · [Unidade](touch-morello-hero.jpg) · [Fusão](touch-morello-merged.jpg) · [Cópias](touch-morello-copies.jpg) | [Slot](small-morello-bag.jpg) · [Unidade](small-morello-hero.jpg) · [Fusão](small-morello-merged.jpg) · [Cópias](small-morello-copies.jpg) |
| Combate | [Início](desktop-battle.jpg) · [Golpes](desktop-damage.jpg) | [Início](touch-battle.jpg) · [Golpes](touch-damage.jpg) | [Início](small-battle.jpg) · [Golpes](small-damage.jpg) |

[Desktop WebGL](webgl.json): [mochila](webgl-bag.jpg) · [equipados](webgl-equipped.jpg) · [início](webgl-battle.jpg) · [golpes](webgl-damage.jpg).

Com a escala FIT, os 16 px lógicos de cada item equipado ocupam cerca de 8 px de tela no celular. A direção do esmalte e as cores dos núcleos são as referências mais visíveis em combate. A ficha permite ver o fecho, a filigrana e as páginas com mais clareza. Durante a preparação, parte da fileira coincide com o contador do tabuleiro.
