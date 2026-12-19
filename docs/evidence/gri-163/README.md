# GRI-163 — Cajados e cetros

![Comparativo de quatro cajados e três pilotos](contact.png)

Da esquerda para a direita: Rod, Archangel's Staff, Void Staff, Ludens Tempest, Sword, Death Blade e Trinity Force. Cada par no topo mostra o original normalizado à esquerda e o novo PNG à direita, ambos a 32×32. Abaixo estão o tamanho nativo, a simulação a 16 px, a arma isolada nas duas escalas e a ampliação 4×. A folha serve apenas para revisão.

## Roteiro na prévia

**Rod, suas combinações e o artefato na mesma mochila:** [desktop 1440×900](desktop-rod-comparison.jpg) · [toque emulado 390×844](touch-rod-comparison.jpg). Em uma partida nova, use `<> → item → spawn` para `rod`, `archangelstaff`, `nashor` e `ludenstempest`. Abra a mochila antes de equipar qualquer item. Compare Ludens Tempest na linha de artefatos, Archangel's Staff e Nashor's Tooth na de completos e Rod na de componentes, todos a 32×32 lógicos.

Com a prévia e o Playwright preparados conforme a seção de reprodução, execute `COMPARISON_ONLY=1 CANVAS=1 MODE=desktop pnpm exec node check.mjs` nesta pasta e repita com `MODE=touch`. O roteiro verifica a visibilidade e as dimensões dos itens antes da captura. Para o percurso completo abaixo, comece outra partida.

1. Em preparação, coloque três personagens vizinhos. No menu `<>`, campo `item`, use `spawn` para `rod`, `archangelstaff`, `voidstaff`, `ludenstempest`, `sword`, `deathblade` e `trinityforce`. Abra a mochila. Compare os quatro topos sem abrir as dicas.
2. Equipe os pilotos no terceiro personagem. Arraste cada cajado e volte ao slot sem soltar para conferir o realce branco. Equipe Rod e os dois completos no primeiro personagem e Ludens Tempest no segundo. Confira as fileiras sobre as barras. Abra as fichas, retire os quatro pelos ícones e reequipe o artefato.
3. Crie os componentes de cada linha da tabela de fusões, um par por vez. Crie também um `nashor` pelo debug para comparação. Leve o segundo componente sobre o primeiro na mochila: confira a prévia e solte para reordenar. Equipe o primeiro na unidade livre e arraste o segundo até ela. Confira a prévia e solte para fundir. Abra a ficha, retire o resultado e compare as duas cópias na mochila.
4. Reequipe o trio, inicie a luta e observe os itens após o primeiro dano. A mochila deve fechar e os ícones devem acompanhar as criaturas.

## Capturas do Chromium

| Estado | Desktop 1440×900 | Toque emulado 390×844 | Toque emulado 360×800 |
|---|---|---|---|
| Mochila | [Abrir](desktop-bag.jpg) | [Abrir](touch-bag.jpg) | [Abrir](small-bag.jpg) |
| Seleção de Rod | [Aço](desktop-selection-rod.jpg) | [Aço](touch-selection-rod.jpg) | [Aço](small-selection-rod.jpg) |
| Archangel's Staff | [Prata](desktop-selection-archangelstaff.jpg) | [Prata](touch-selection-archangelstaff.jpg) | [Prata](small-selection-archangelstaff.jpg) |
| Void Staff | [Prata](desktop-selection-voidstaff.jpg) | [Prata](touch-selection-voidstaff.jpg) | [Prata](small-selection-voidstaff.jpg) |
| Ludens Tempest | [Ouro](desktop-selection-ludenstempest.jpg) | [Ouro](touch-selection-ludenstempest.jpg) | [Ouro](small-selection-ludenstempest.jpg) |
| Equipados | [Fileiras](desktop-equipped.jpg) | [Fileiras](touch-equipped.jpg) | [Fileiras](small-equipped.jpg) |
| Fichas | [Trio](desktop-trio-sheet.jpg) · [Artefato](desktop-artifact-sheet.jpg) | [Trio](touch-trio-sheet.jpg) · [Artefato](touch-artifact-sheet.jpg) | — |
| Retirada | [Mochila](desktop-returned.jpg) | [Mochila](touch-returned.jpg) | — |

### Fusões

| Componentes e resultado | Mouse | Toque |
|---|---|---|
| Rod + Tear → Archangel's Staff | [Slot](desktop-archangelstaff-bag.jpg) · [Unidade](desktop-archangelstaff-hero.jpg) · [Ficha](desktop-archangelstaff-merged.jpg) · [Cópias](desktop-archangelstaff-copies.jpg) | [Slot](touch-archangelstaff-bag.jpg) · [Unidade](touch-archangelstaff-hero.jpg) · [Ficha](touch-archangelstaff-merged.jpg) · [Cópias](touch-archangelstaff-copies.jpg) |
| Rod + Bow → Nashor's Tooth | [Slot](desktop-nashor-bag.jpg) · [Unidade](desktop-nashor-hero.jpg) · [Ficha](desktop-nashor-merged.jpg) · [Cópias](desktop-nashor-copies.jpg) | [Slot](touch-nashor-bag.jpg) · [Unidade](touch-nashor-hero.jpg) · [Ficha](touch-nashor-merged.jpg) · [Cópias](touch-nashor-copies.jpg) |
| Bow + Tear → Void Staff | [Slot](desktop-voidstaff-bag.jpg) · [Unidade](desktop-voidstaff-hero.jpg) · [Ficha](desktop-voidstaff-merged.jpg) · [Cópias](desktop-voidstaff-copies.jpg) | [Slot](touch-voidstaff-bag.jpg) · [Unidade](touch-voidstaff-hero.jpg) · [Ficha](touch-voidstaff-merged.jpg) · [Cópias](touch-voidstaff-copies.jpg) |

### Combate

| Perfil | Início | Após perda de vida |
|---|---|---|
| [Desktop Canvas](desktop.json) | [Início](desktop-battle.jpg) | [Dano](desktop-damage.jpg) |
| [Toque Canvas](touch.json) | [Início](touch-battle.jpg) | [Dano](touch-damage.jpg) |
| [Desktop WebGL](webgl.json) | [Início](webgl-battle.jpg) | [Dano](webgl-damage.jpg) |

Na primeira tentativa, o encontro inicial acabou antes da captura de dano. Para ampliar a janela, o roteiro de navegador prepara o andar 7 com velocidade manual de 0,5×. Antes e depois da captura, verifica `fighting` e as quatro texturas visíveis em sprites de 16×16 dentro do canvas. Confere também o fechamento da mochila e o bloqueio de reorganização. Em preparação, o contador do tabuleiro fica atrás de parte da fileira; ele desaparece no combate.

## Reprodução automatizada

Na raiz, `pnpm exec node docs/evidence/gri-163/contact.mjs` recria a folha. Inicie `pnpm dev-nolog --port 7163 --strictPort`. Nesta pasta, com Playwright 1.65.1 externo e Chromium, use `CANVAS=1 pnpm exec node check.mjs`. Restrinja o percurso com `MODE=desktop`, `MODE=touch` ou `MODE=small`. `GF_URL` substitui a URL. O roteiro posiciona Edno, Iago e Nala na cena, cria os itens no formulário de debug e arrasta com mouse ou toque via CDP. O perfil compacto termina após a conferência das fileiras.

Para repetir só a luta móvel, use `MODE=touch COMBAT_ONLY=1 pnpm exec node check.mjs`. As capturas móveis de mochila, equipados e combate foram refeitas nesse modo; seleção, retirada e fusões usam o percurso com gestos. `MODE=webgl pnpm exec node check.mjs` confere [mochila](webgl-bag.jpg), [equipados](webgl-equipped.jpg) e combate em WebGL por software. Esses dois percursos curtos equipam pela cena com `requestEquip`; o de WebGL usa `spawnItem` diretamente. As capturas dos celulares são emulações.

## Verificações de autoria

- Na base `b9073ad5`, foram registrados 123 hashes SHA-256 em `public/assets/items/` e `assets-src/items/legacy/`. Após `pnpm atlas:items`, somente os quatro PNGs públicos dos cajados mudaram. `pnpm atlas:items --check` verificou 60 ícones.
- `pnpm test __tests__/item-rig __tests__/game-items/ItemIconLayout.test.ts __tests__/game-items/ItemMergePreview.test.ts __tests__/game-items/ItemTransferIntegration.test.ts`: 93 testes passaram em 10 arquivos.
- Nos seis pares, a diferença simétrica relativa à união ultrapassou 15% em área e contorno a 32 e 16 px, tanto nas cabeças alinhadas pelo engaste quanto nas armas montadas. Na prova de regressão, substituir a cabeça de Void Staff pela de Rod manteve as verificações finais verdes, mas zerou a diferença local e fez os dois testes locais falharem. Após restaurar a geometria, os sete testes da família passaram.
- A haste e a empunhadura compartilham construção. Os topos distinguem o orbe compacto, as penas abertas com gota azul, o aro interrompido com espiral e a forquilha de cristal com gema rosada. A iluminação da gema foi reduzida para preservar o vão entre os braços. Na tela móvel, a escala FIT reduz os 16 px lógicos da fileira para cerca de 8 px; a gravura e as descargas ficam mais claras na ficha.
