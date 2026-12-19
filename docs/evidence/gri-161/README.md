# GRI-161 — Arcos e bestas

![Antes e depois, tamanhos reais, silhuetas e ampliação](contact.png)

Colunas: Bow, Lastwhisper, Giantslayer, Krakenslayer, Sword, Death Blade e Trinity Force. A primeira linha compara o original normalizado à esquerda com o PNG publicado à direita, ambos a 32×32. Abaixo: ícones a 32 e 16 px, equipamentos sem fundo, moldura ou brilho nos dois tamanhos e ampliação 4×. A folha é documental. Para recriar na raiz: `pnpm exec node docs/evidence/gri-161/contact.mjs`.

## Silhuetas

| Par | 32 px | 16 px |
|---|---|---|
| Bow × Lastwhisper | Madeira contínua × ganchos recurvos | Diagonais opostas, pontas curvas mais discretas |
| Bow × Giantslayer | Braços finos × camadas largas com tecido | Vão grande × massa concentrada no topo |
| Bow × Krakenslayer | Curva aberta × trilho com coronha | Triângulo leve × eixo espesso |
| Lastwhisper × Giantslayer | Recurvo escuro × braços dourados laminados | Inclinação e largura distintas |
| Lastwhisper × Krakenslayer | Pontas em gancho × braços transversais | Flecha inclinada à esquerda × trilho à direita |
| Giantslayer × Krakenslayer | Virote livre × arpão sobre trilho | Braços dominantes × coronha dominante |

`ItemRigBows.test.ts` mede a diferença simétrica relativa à união da área e do contorno das máscaras alfa. Os seis pares passaram em ambos os tamanhos, no enquadramento final e em coordenadas locais (mesma origem e escala, sem rotação, janela de 120 unidades). Na prova de regressão, mantivemos posição, rotação e escala de Giantslayer e trocamos apenas seu SVG pelo de Bow. A comparação final passou, mas a local acusou diferença zero em 32 e 16 px. Os quatro testes passaram após restaurar o SVG. A 16 px, dobras, penas e farpas perdem detalhe. A distinção depende do recorte e da massa da arma.

## Roteiro

1. Em preparação, coloque três personagens vizinhos. No menu `<>`, campo `item`, use `spawn` para `giantslayer`, `krakenslayer`, `lastwhisper`, `sword`, `bow`, `deathblade` e `trinityforce`. Compare na mochila e observe o realce ao iniciar um arraste.
2. Equipe os três completos da família no primeiro personagem, Bow no segundo e os dois outros pilotos no terceiro. Abra as fichas dos dois primeiros, retire os quatro itens clicando nos ícones e reequipe Bow.
3. Crie mais um Bow por receita e, quando necessário, o outro componente. Use Cloak para Giantslayer, a Sword já disponível para Krakenslayer e Gloves para Lastwhisper. Arraste o segundo componente sobre Bow na mochila e solte para reordenar. Equipe Bow no primeiro personagem e arraste o segundo componente sobre ele. Confira a prévia, solte, abra a ficha e retire o resultado. Compare as duas cópias na mochila.
4. Reequipe os três completos. Adicione coletes para rolar o painel e inicie o combate com a mochila aberta. Confira o fechamento e os equipamentos sobre as unidades.

## Reprodução automatizada

Inicie `pnpm dev-nolog --port 7161 --strictPort` na raiz. Nesta pasta, com Playwright externo, execute `pnpm exec node check.mjs` com as variáveis indicadas abaixo. `GF_URL` substitui a URL. O roteiro posiciona os personagens na cena, usa o formulário de debug nos perfis móveis e chama `spawnItem` no desktop e para os coletes de rolagem. As medidas de 32 e 16 são lógicas; o canvas usa FIT. No celular de 390 px, a fileira ocupa cerca de 8 px por item. O contador do tabuleiro aparece atrás dela na preparação.

`pnpm atlas:items --check` verificou 60 ícones. Dos 123 arquivos comparados por SHA-256 com a base `237f453e`, somente os quatro PNGs públicos desta família mudaram.

## Capturas do Chromium

### Troca de golpes

Além da abertura da rodada, `captureCombat` espera a vida de um combatente cair abaixo do valor inicial. Antes e depois da captura, verifica o estado `fighting` e os quatro sprites visíveis de 16×16 dentro do canvas: Giantslayer, Krakenslayer e Lastwhisper na primeira unidade e Bow na segunda.

[Desktop WebGL](webgl-damage.jpg) · [Desktop Canvas](desktop-damage.jpg) · [Celular emulado Canvas](touch-damage.jpg)

Os perfis móveis usam emulação de toque via CDP. O desktop usa o preset Econômico. Como o WebGL por software ficou lento para arrastar, separamos o percurso de mouse em Canvas das capturas WebGL com equipamento por `requestEquip`.

| Estado | [Mouse 1440×900](desktop.json) `MODE=desktop CANVAS=1` | [Toque 390×844](touch.json) `MODE=touch` |
|---|---|---|
| Mochila | [Família](desktop-bag.jpg) | [Família](touch-bag.jpg) |
| Realce durante arraste | [Bow](desktop-selection-bow.jpg) · [Giantslayer](desktop-selection-giantslayer.jpg) | [Bow](touch-selection-bow.jpg) · [Giantslayer](touch-selection-giantslayer.jpg) |
| Equipados | [Fileiras](desktop-equipped.jpg) | [Fileiras](touch-equipped.jpg) |
| Ficha | [Bow](desktop-bow-sheet.jpg) · [Completos](desktop-completed-sheet.jpg) | [Bow](touch-bow-sheet.jpg) · [Completos](touch-completed-sheet.jpg) |
| Retirada | [Mochila](desktop-returned.jpg) | [Mochila](touch-returned.jpg) |
| Bow + Cloak | [Slot](desktop-giantslayer-bag.jpg) · [Unidade](desktop-giantslayer-hero.jpg) · [Fusão](desktop-giantslayer-merged.jpg) | [Slot](touch-giantslayer-bag.jpg) · [Unidade](touch-giantslayer-hero.jpg) · [Fusão](touch-giantslayer-merged.jpg) |
| Bow + Sword | [Slot](desktop-krakenslayer-bag.jpg) · [Unidade](desktop-krakenslayer-hero.jpg) · [Fusão](desktop-krakenslayer-merged.jpg) | [Slot](touch-krakenslayer-bag.jpg) · [Unidade](touch-krakenslayer-hero.jpg) · [Fusão](touch-krakenslayer-merged.jpg) |
| Bow + Gloves | [Slot](desktop-lastwhisper-bag.jpg) · [Unidade](desktop-lastwhisper-hero.jpg) · [Fusão](desktop-lastwhisper-merged.jpg) | [Slot](touch-lastwhisper-bag.jpg) · [Unidade](touch-lastwhisper-hero.jpg) · [Fusão](touch-lastwhisper-merged.jpg) |
| Após as fusões | [Cópias](desktop-comparison.jpg) · [Rolagem](desktop-scroll.jpg) · [Combate](desktop-battle.jpg) | [Cópias](touch-comparison.jpg) · [Rolagem](touch-scroll.jpg) · [Combate](touch-battle.jpg) |

- `MODE=small`, 360×390: [mochila](small-bag.jpg), [aço](small-selection-bow.jpg), [prata](small-selection-giantslayer.jpg), [equipados](small-equipped.jpg), [receita](small-krakenslayer-bag.jpg).
- `MODE=webgl`, 1440×900: [mochila](webgl-bag.jpg), [equipados](webgl-equipped.jpg), [combate](webgl-battle.jpg).

Na primeira execução em 360×390 também registramos as fichas de [Bow](small-bow-sheet.jpg) e dos [completos](small-completed-sheet.jpg). A retirada em sequência nesse tamanho parou ao procurar o segundo ícone. O roteiro compacto ficou restrito à conferência complementar de enquadramento, seleção e receita. A retirada dos quatro itens passou em 390×844 e 1440×900.
