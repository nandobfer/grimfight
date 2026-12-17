# GRI-55: Statikk migrado para o atlas do rig 2D, com portrait novo

Branch `feat/gri-55-migrar-statikk-para-o-atlas-do-rig-2d-co`. O processo está em `docs/creature-rig.md` e os critérios de migração em `docs/evidence/gri-36/README.md`.

Statikk segue o padrão da GRI-57 para criaturas cujo legado ataca com uma folha própria maior que 64x64 (`docs/creature-rig.md`, "Standard for legacy attack sheets larger than the frame"). O contrato dele é o mesmo da GRI-68 (Freud): a classe toca **duas linhas diferentes** da folha, uma por ataque, declaradas em `rows`. Nenhuma infraestrutura nova foi necessária.

Os dados brutos vêm de duas fontes:

- `statikk-check.json`, escrito por `statikk-check.mjs` (`run-in-docker.sh`), adaptado do script da GRI-68;
- a linha `statikk` de `docs/evidence/gri-36/inventory.json`, escrita por `pnpm atlas:creatures`, que inclui o tempo de carga copiado de `docs/evidence/gri-36/load-times.json`.

| Criatura | Substitui | O que testa |
| --- | --- | --- |
| Statikk | `characters/statikk.png` (LPC, 837x3464) + `characters/statikk_attacking.png` (128x128, 13 por linha) | Segunda folha de ataque com uma linha por ataque; espadachim corpo a corpo com arcos de corte que passam do quadro; Guinsoo's Rage (`LightningBolt` a cada terceiro ataque) |

## Solução do golpe (folha de ataque maior que 64x64)

- **Contrato:** `STATIKK_ATTACK_SHEET` (`src/game/creature/visual/LegacyAttackSheets.ts`) copia o que a classe fazia, sem mudar nenhum valor. A textura é `statikk_attacking`, com quadros de 128 px e 13 por linha, origem 0.5/0.6 e offset do corpo 64/64. Em `rows`:

  | Ataque | Linha da folha | Quadros | Impacto | Fração |
  | --- | --- | ---: | ---: | ---: |
  | `attacking1` | quadro 52 (corte longo varrendo) | 6 | 3 | 2/6 |
  | `attacking2` | quadro 1 (crescente curto em gancho) | 5 | 3 | 2/5 |

- **Atlas:** o quadro lógico continua 64x64, com origem 0.5/0.75, pivô dos pés, quadro inicial e corpo Arcade iguais. Os dois ataques usam os `drawMargins` de 64 px do padrão. Aqui a margem é usada de fato: os arcos dourados passam do quadro. O recorte mais largo tem 154 px em `attacking1` e 72 px em `attacking2`, dentro dos 192 px da área de desenho. Cada clipe tem **o mesmo número de quadros e o mesmo quadro de impacto** da sua linha legada: 2 ticks de antecipação, o impacto no 3 e o acompanhamento (3 ticks em `attacking1`, 2 em `attacking2`).
- **Classe:** `Statikk` só sobrescreve o getter `legacyAttackSheet`. O `extractAttackingAnimation` próprio saiu, junto com o `console.log` que sobrava nele. `landAttack` e o Guinsoo's Rage não mudaram. `Character` cuida do resto:
  - com o visual anterior, extrai `attacking1` e `attacking2` cada um da sua linha, com o impacto da linha, e troca a origem e o offset do corpo enquanto o ataque toca;
  - nos dois visuais, alterna a variante por unidade, sem `Phaser.Math.RND`.
  - **Mudança de comportamento no legado (decisão D3 do plano):** antes, o Statikk legado sorteava a variante no gerador de jogo, porque a classe não sobrescrevia `getAttackingAnimation`. Agora ele alterna, como o Freud. Trocar de visual não desloca loot nem nenhum outro sorteio da run. O primeiro ataque de cada unidade é sempre `attacking1`.
- **Carga:** a folha saiu do `Preloader.loadExtraSprites`. Só o visual LPC legado a carrega (`SpritesheetCreatureVisualDefinition.character`).
- **Legado com 3464 px de altura:** `statikk.png` tem 8 px a mais que 54 linhas de 64 px. O Phaser descarta a sobra, e o inventário mede a página como ela é carregada (837x3464). `legacyPage` não valida a altura, e o `--check` passa.

## 1. Prévia (cinco ações x quatro direções, pausa, quadro a quadro)

- `/preview/creature-statikk` mostra o LPC legado ao lado do atlas.
  - Nas linhas de ataque, cada ataque do legado mostra **a sua própria linha** da folha de 128x128 (`meta.legacy.attack.rows`), em escala real e com a âncora original. O script confere quadro a quadro que a sequência tocada é exatamente a declarada (6 quadros a partir do 52 em `attacking1`; 5 a partir do 1 em `attacking2`) e que ela para no impacto.
  - A célula de casting do legado mostra "sem animação", como no Zombie.
- `/preview/creature-pilotos` mostra todos os atlas, com Statikk entre eles (20 células).

| Vista | Animações comparadas | Após "Ir ao impacto" |
| --- | --- | --- |
| statikk | 16 legado + 20 atlas (o LPC não tem casting) | os 16 sprites de ataque (8 do legado, 8 do atlas) parados no quadro 3 |
| pilotos | 0 + 20 por atlas (640 sprites) | — |

Capturas:

- `preview-statikk-1x.webp` (escala real) e `preview-statikk-impact-2x.webp`;
- `preview-pilotos-impact.webp`;
- `preview-pilotos-{2x,4x}-scrolled.webp`: a grade continua alcançável até a última coluna.

**Leitura artística no tamanho do jogo (1x e 2x):**

| | Statikk |
| --- | --- |
| Identidade | Cabelo dourado enorme e espetado, subindo bem acima da cabeça; pele marrom-escura e olhos ciano; peitoral dourado com faixas bronze; ombreiras douradas; mangas e saia de cota de malha cinza; manoplas, grevas e botas douradas. Paleta tirada de `statikk.png` e `statikk_attacking.png` |
| Kit | Corpo + espada longa dourada (osso `weapon`) em todos os clipes. O walk legado já carrega a espada, e o idle e o casting a recebem do walk, baixa ao lado do corpo. Os arcos, o brilho da lâmina e as faíscas são efeitos, nunca equipamento (coberto em `StatikkRigAtlas.test.ts`) |
| Peso | Duelista leve e rápido (Swift): passo longo, pouco balanço, golpes com o corpo inteiro e pés plantados |
| Antecipação | `attacking1`: a espada sobe ao lado do ombro e depois vai atrás do corpo, com o peso no pé de trás (2 ticks). `attacking2`: a lâmina desce baixa e depois engatilha atrás do quadril (2 ticks) |
| Impacto | `attacking1`: a lâmina varre a frente e deixa um arco dourado largo. `attacking2`: a lâmina sobe num golpe em gancho e enrola um crescente dourado. Acompanhamento com o arco se apagando (0,4) e a espada voltando à guarda |
| Casting | Novo loop (o LPC não tinha): espada atravessada no corpo, à altura do ombro, com faíscas de estática douradas e ciano na lâmina, no ciclo SVG. Só aparece na prévia: o Guinsoo's Rage é passivo e a classe não toca casting (decisão D2) |
| Pés | Nas poses plantadas (idle, ataques, casting), nada abaixo da linha dos pés em nenhuma vista, contando espada e arcos (`StatikkRig.test.ts`). No walk, só a bota que dá o passo desce 0,5 a 1,5 px, igual a todo humanoide armado (Arthas), e a espada nunca passa dela |

**Limites conhecidos da arte:**

- O rig tem identidade vetorial própria, com gradientes e contorno limpo. Ele não copia pixel a pixel o LPC.
- O `LightningBolt` continua saindo da posição do Statikk (`this.x, this.y`), como antes, e não da ponta da espada: a habilidade ficou fora do escopo.

## 2. Combate

Feito no jogo real, pelo fluxo normal da rodada, em passos fixos de 60 FPS.

- **Time:** dois Statikk ao lado de Arthas (atlas com folha de ataque), Iago (atlas) e Fandral (SVG).
- **Inimigos:** Zombie (atlas), Skeleton (atlas) e Slime (procedural).
- **Capturas:** `battle-statikk.webp`; `swing-attacking1.webp`, `swing-attacking2.webp` e `swing-attacking1-glow.webp` (golpe pausado no quadro de impacto, com e sem o brilho da criatura).

Resultados:

- Um segundo Statikk não criou textura nem animação nova: continuaram 1 textura e 20 animações.
- Três ataques seguidos (`attacking1`, `attacking2`, `attacking1`) pelo caminho de ataque do jogo acertaram uma única vez cada, no quadro de impacto do atlas (3). A geometria (origem, offset e tamanho do corpo, profundidade) não mudou durante os golpes.
- **Guinsoo's Rage:** o `LightningBolt` saiu só no terceiro impacto, com dono Statikk, na posição dele naquele instante.
- **Luta mista:** `attacking1` e `attacking2` completaram três vezes cada, sem interrupção, cada uma com um único impacto no quadro configurado e a duração da velocidade de ataque (tolerância de dois passos). Saíram dois raios, os dois do Statikk, no quadro 3 e da posição dele. O corpo Arcade ficou na mesma posição relativa ao sprite em todos os passos (`0,0`, origem 0.5/0.75), sempre 64x64.

## 3. Reversão

- **Menu de debug:** marcar "statikk (LPC)" em "visual anterior" aplica a troca e recarrega a página. "Continuar" retoma a mesma run, com o mesmo time, andar, ouro, vidas, banco e loja. A textura `statikk_attacking` só existe depois da troca (`reversal-legacy.webp`).
- **De vez:** basta remover a entrada de `RIG_ATLAS_MIGRATIONS`. `migratedCreatureVisual` volta ao LPC com a folha de ataque, sem outra edição (`StatikkMigrationRemoval.test.ts`). `statikk.png`, `statikk_attacking.png` e `portraits/statikk.webp` continuam intactos em `public/`.

## 4. Tamanho, memória e carga

| | Página(s) | Memória RGBA | Download | Quadros tocados |
| --- | --- | ---: | ---: | ---: |
| Legado: LPC + folha de ataque | 837×3464 + 1664×1536 | 31.293,7 KiB (21.309,7 + 9.984) | 513.301 B (396.899 + 116.402) | 132 (88 do LPC + 44 das duas linhas da folha) |
| Rig: PNG + JSON | 618×469 | 1.132,2 KiB | 325.895 B (277.374 + 48.521) | 116 (100 únicos) |

- **Memória:** o atlas usa cerca de 96,4% menos memória de textura que as duas páginas do legado. A razão do inventário (0,053) compara só com a página LPC.
- **Download:** cerca de 187 KB menor que o legado.
- **Orçamento de ~300 KB (justificativa):** o par fica em cerca de 326 KB, uns 9% acima do orçamento. A sobra vem dos arcos dourados semitransparentes, que passam do quadro em 8 dos 11 quadros de ataque de cada direção: é a parte da identidade que o legado já tinha (`statikk_attacking.png`). O PNG já foi reduzido simplificando detalhes de alta frequência (listras da cota de malha nas coxas e mangas e as faixas do peitoral em cor sólida), sem mudar a leitura no tamanho do jogo. Encolher ou cortar os arcos contrariaria o padrão da GRI-57 ("do not shrink the swing"). A Ymir (GRI-64) já tem um par de tamanho parecido (~311 KB).
- **Carga:** no Chromium do teste (WebGL por software, Vite em desenvolvimento, URLs distintas por amostra), a mediana de cinco cargas pelo loader do jogo foi de 212 ms no atlas e 246 ms no legado, que carrega duas texturas. Os arquivos medidos têm os mesmos hashes dos arquivos commitados (`statikk-check.json#load`).
- O custo de renderização em desktop com GPU física (critério 7 da GRI-36) continua em aberto.

## 5. Portrait

`portraits/statikk-rig.webp` foi exportado do mesmo rig: primeira pose de `idle`, vista de frente, recorte padrão de 37 px em 14/3. O recorte padrão começa 1 px acima do topo da silhueta, então já inclui o cabelo inteiro. Tem contorno de 1 px, fundo transparente e é WebP sem perdas.

- `portrait-sizes.webp`: portrait antigo em cima e novo embaixo, a 64, 48, 35, 30 e 20 px e no avatar redondo. O rosto (olhos ciano em pele escura, sob o cabelo dourado) fica centrado, e o peitoral listrado aparece embaixo. `portrait-rig-4x.webp` mostra o novo ampliado.
- `atlas-history.webp` e `legacy-history.webp`: o avatar de 48 px do histórico de recordes mostra `statikk-rig.webp` com o atlas e `statikk.webp` com o visual anterior.

## Verificações automatizadas

- `pnpm atlas:creatures --check`: todos os atlas e portraits conferem com o gerador.
- `pnpm test`, depois de integrar a `origin/main` (Fandral, GRI-69): 238 arquivos verdes e 1 pulado (3.398 testes verdes, 35 pulados).
- Merge com a `origin/main`: Fandral fica antes de Statikk no catálogo, na lista de migração e nos tempos de carga; o inventário foi regenerado pelo exportador, e o atlas do Statikk manteve os mesmos bytes (o hash medido continua válido).
- Testes novos ou estendidos:
  - `StatikkRigAtlas.test.ts`:
    - registro do atlas `statikk-rig`, sem baixar as folhas legadas;
    - o `Preloader` não carrega mais a folha de ataque;
    - as cinco ações nas quatro direções saem da textura do Statikk;
    - contagem de quadros e impacto de cada ataque iguais aos da linha legada;
    - um segundo Statikk não cria nada;
    - kit: a espada no osso `weapon` em todas as vistas, e nenhuma pose a esconde;
    - cada arco pertence ao seu ataque e aparece a partir do impacto, nunca antes;
    - Guinsoo's Rage: com o atlas e com o legado, seis ataques alternam `attacking1`/`attacking2`, o raio sai no 3º e no 6º, no quadro de impacto e da posição do Statikk, sem `weightedPick`;
    - o legado com as duas linhas de 128x128, impacto, origem e corpo trocados e ouvinte removido no `destroy`.
  - `StatikkMigrationRemoval.test.ts`: sem a entrada, Statikk volta ao LPC com a folha de ataque e o portrait antigo, e o resto do catálogo fica no atlas.
  - `StatikkRig.test.ts`: nada abaixo da linha dos pés nas poses plantadas (espada e arcos incluídos), e a espada nunca abaixo da bota no walk.
  - `LegacyAttackSheets.test.ts`, `previewCompare.test.ts` e `CreatureAnimationSharing.test.ts`: os casos de folha com `rows` passaram a cobrir Freud e Statikk. `PilotsCombatFlow.test.ts` e `PilotAtlases.test.ts` já percorrem toda a lista.
- **Mutações:**
  - fazer o Statikk sortear a variante com `Phaser.Math.RND.weightedPick` deixa os dois casos do Guinsoo's Rage vermelhos; com o código restaurado, voltam ao verde;
  - devolver `statikk_attacking` ao `Preloader` deixa `LegacyAttackSheets.test.ts` e `StatikkRigAtlas.test.ts` vermelhos.

## Pendência aberta

- A revisão visual humana das capturas (identidade a 1x e 2x, troca de aparência entre repouso e caminhada) fica com o dono, na prévia.

## Reprodução

```sh
pnpm atlas:creatures --sheet /tmp/opencode/statikk
pnpm atlas:creatures --check
pnpm test
docker run --rm --ipc=host \
  -v "$PWD":/work -v <diretório-playwright>:/pw -v <saída>:/out \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-55/run-in-docker.sh
```
