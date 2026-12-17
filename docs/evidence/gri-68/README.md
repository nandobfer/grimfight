# GRI-68: Freud migrado para o atlas do rig 2D, com portrait novo

Branch `feat/gri-68-migrar-freud-para-o-atlas-do-rig-2d-com`. O processo está em `docs/creature-rig.md` e os critérios de migração em `docs/evidence/gri-36/README.md`.

Freud segue o padrão da GRI-57 para criaturas cujo legado ataca com uma folha própria maior que 64x64 (`docs/creature-rig.md`, "Standard for legacy attack sheets larger than the frame"). Ele é o primeiro caso em que a classe toca **duas linhas diferentes** da folha, uma por ataque. Por isso, o contrato `LegacyAttackSheet` ganhou o campo opcional `rows`.

Os dados brutos vêm de duas fontes:

- `freud-check.json`, escrito por `freud-check.mjs` (`run-in-docker.sh`), adaptado do script da GRI-66;
- a linha `freud` de `docs/evidence/gri-36/inventory.json`, escrita por `pnpm atlas:creatures`, que inclui o tempo de carga copiado de `docs/evidence/gri-36/load-times.json`.

| Criatura | Substitui | O que testa |
| --- | --- | --- |
| Freud | `characters/freud.png` (LPC, 837x3456) + `characters/freud_attacking.png` (128x128, 13 por linha) | Primeira folha de ataque com uma linha por ataque; atirador à distância com mana travada, que conjura e lança a adaga psíquica; Lâminas Psíquicas (`SoulKnife`, Mente Afiada) |

**Revisão da prévia (plano v2):** o dono apontou que Freud ataca à distância e invoca as lâminas, então não faz sentido segurar uma arma nem desenhar cortes. O rig ficou de mãos vazias em todos os clipes, e os dois ataques passaram a conjurar e lançar a adaga psíquica, sem rastro de corte. Contrato de linhas, contagem de quadros, impacto, jogo, reversão e prévia não mudaram.

## Solução do golpe (folha de ataque maior que 64x64)

- **Contrato:** `FREUD_ATTACK_SHEET` (`src/game/creature/visual/LegacyAttackSheets.ts`) copia o que a classe fazia, sem mudar nenhum valor. A textura é `freud_attacking`, com quadros de 128 px e 13 por linha, origem 0.5/0.6 e offset do corpo 64/64. Em `rows`:

  | Ataque | Linha da folha | Quadros | Impacto | Fração |
  | --- | --- | ---: | ---: | ---: |
  | `attacking1` | quadro 52 (corte longo em arco) | 6 | 3 | 2/6 |
  | `attacking2` | quadro 1 (crescente em gancho) | 5 | 3 | 2/5 |

  Folhas sem `rows` (Arthas, Lalatina) continuam iguais. A referência de tempo, os quadros da prévia e o inventário dão o mesmo resultado de antes, e o JSON desses atlas não muda (`--check`). As funções puras `legacyAttackRow`, `legacyAttackFrames(sheet, column, action)`, `legacyAttackImpactFraction(sheet, action)` e `legacyAttackPlayedFrames` são usadas pelo jogo, pela prévia e pelo exportador.
- **Atlas:** o quadro lógico continua 64x64, com origem 0.5/0.75, pivô dos pés, quadro inicial e corpo Arcade iguais. Os dois ataques mantêm os `drawMargins` de 64 px do padrão da GRI-57, mas o arremesso não tem rastro: o recorte mais largo fica em 39 px (`attacking1`) e 52 px (`attacking2`), dentro do quadro. Cada clipe do rig tem o **mesmo número de quadros e o mesmo quadro de impacto** da sua linha legada: `attacking1` tem 6 ticks com impacto no 3, e `attacking2` tem 5 ticks com impacto no 3. Há dois ticks conjurando a adaga antes da soltura. Depois dela vêm três ticks de acompanhamento em `attacking1` e dois em `attacking2`.
- **Classe:** `Freud` só sobrescreve o getter `legacyAttackSheet`, e o `extractAttackingAnimation` próprio dele saiu. `Character` cuida do resto:
  - com o visual anterior, extrai `attacking1` e `attacking2` cada um da sua linha, com o impacto da linha, e troca a origem e o offset do corpo enquanto o ataque toca;
  - nos dois visuais, alterna a variante por unidade, sem usar `Phaser.Math.RND`. **Mudança de comportamento no legado:** antes o Freud legado sorteava a variante no gerador de jogo; agora ele alterna, como manda o padrão (`docs/creature-rig.md`, item 2) e como já fazem Arthas, Lalatina, Frank e Banguela. Assim, trocar de visual não desloca loot nem nenhum outro sorteio da run. O primeiro ataque de cada unidade é sempre `attacking1`, o de impacto mais cedo (2/6 contra 2/5), nos dois visuais.
- **Carga:** a folha saiu do `Preloader`. Só o visual LPC legado a carrega (`SpritesheetCreatureVisualDefinition.character`).
- **Legado com 837 px de largura:** `freud.png` tem 5 colunas a mais que as 13 de 64 px. O Phaser descarta essas colunas, então o inventário mede a página como ela é carregada (837x3456), e `legacyPage` passou a aceitar a sobra.

## 1. Prévia (cinco ações x quatro direções, pausa, quadro a quadro)

- `/preview/creature-freud` mostra o LPC legado ao lado do atlas.
  - Nas linhas de ataque, cada ataque do legado mostra **a sua própria linha** da folha de 128x128 (`meta.legacy.attack.rows`), em escala real e com a âncora original. O script confere quadro a quadro que a sequência tocada é exatamente a declarada (6 quadros a partir do 52 em `attacking1`; 5 a partir do 1 em `attacking2`) e que ela para no impacto.
  - A célula de casting do legado mostra "sem animação", como no Zombie.
- `/preview/creature-pilotos` mostra todos os atlas, com Freud entre eles (20 células).

| Vista | Animações comparadas | Após "Ir ao impacto" |
| --- | --- | --- |
| freud | 16 legado + 20 atlas (o LPC não tem casting) | os 16 sprites de ataque (8 do legado, 8 do atlas) parados no quadro 3 |
| pilotos | 0 + 20 por atlas | — |

Capturas:

- `preview-freud-1x.webp` (escala real) e `preview-freud-impact-2x.webp`;
- `preview-pilotos-impact.webp`;
- `preview-pilotos-{2x,4x}-scrolled.webp`: a grade continua alcançável até a última coluna.

**Leitura artística no tamanho do jogo (1x e 2x):**

| | Freud |
| --- | --- |
| Identidade | Cabelo vinho espetado e bagunçado, pele clara, olhos ciano, terno preto com decote em V, calça e sapatos pretos. Paleta tirada de `freud.png`. A adaga psíquica magenta, fina e sem cabo, só existe enquanto ele a conjura |
| Kit | Só o corpo, igual em todos os clipes: mãos vazias em idle, walking e casting. A adaga é efeito do ataque (`dagger` antes da soltura, `release` no quadro de impacto), nunca equipamento (coberto em `FreudRigAtlas.test.ts`) |
| Peso | Atirador leve: passo longo, um pouco de balanço, os dois braços soltos |
| Antecipação | `attacking1` (arremesso por cima): a mão sobe ao lado do ombro e a adaga começa a se formar, depois vai atrás da cabeça já completa (2 ticks). `attacking2` (empurrão telecinético): dedos na têmpora com o brilho psíquico, depois a palma estendida com a adaga flutuando à frente (2 ticks) |
| Impacto | Nos dois, a mão abre e a adaga sai dela com um lampejo e um rastro curto na direção do lançamento, no mesmo quadro em que o jogo cria o `SoulKnife`. Depois do impacto a mão fica vazia |
| Casting | Novo loop (o LPC não tinha): mão livre na têmpora, brilho psíquico pulsando na cabeça, ciclo SVG |
| Pés | Nada abaixo da linha dos pés em nenhum quadro (validação do exportador e `PilotAtlases.test.ts`) |

**Limites conhecidos da arte:**

- A adaga é conjurada na mão do lado esquerdo da tela em todas as vistas. Na vista de frente, o lançamento vem na direção de quem olha, com o braço encurtado; na de costas, o braço sobe acima da cabeça.
- O `SoulKnife` continua saindo da posição do Freud (`this.x, this.y`), como antes, e não da mão: a habilidade ficou fora do escopo. A soltura no braço estendido acontece no mesmo quadro.
- O rig tem identidade vetorial própria: cabelo mais limpo e efeitos com gradiente. Ele não copia pixel a pixel o LPC, cujos ataques legados continuam sendo golpes de corte.

## 2. Combate

Feito no jogo real, pelo fluxo normal da rodada, em passos fixos de 60 FPS. No time, dois Freud ao lado de Arthas (atlas com folha de ataque), Iago (atlas) e Fandral (SVG). Do outro lado, Zombie (atlas), Skeleton (atlas) e Slime (procedural). Capturas: `battle-freud.webp`; `throw-attacking1.webp`, `throw-attacking2.webp` e `throw-attacking1-glow.webp` (arremesso pausado no quadro de soltura, com e sem o brilho da criatura).

- Um segundo Freud não criou textura nem animação nova: continuaram 1 textura e 20 animações.
- Cada variante, pelo caminho de ataque do jogo, acertou uma única vez no quadro de impacto do atlas (3). O recorte mais largo é de 39 px em `attacking1` e 52 px em `attacking2`. A geometria (origem, offset e tamanho do corpo, profundidade) não mudou durante o ataque.
- **Lâminas Psíquicas:** em cada impacto saiu exatamente um `SoulKnife`, com dono Freud e na posição dele naquele instante. Na luta mista, cada lâmina lançada foi seguida até o fim do voo: as quatro atingiram o Skeleton e tiraram vida dele (`fight.flights` no JSON). O script só aceita uma lâmina sem perda de vida se aquele acerto dividiu um Slime (que refaz a própria vida), e uma lâmina sem acerto se o alvo dela sumiu no caminho.
- Na luta mista, `attacking1` e `attacking2` completaram duas vezes cada, com 1.100 ms para os 1.111 ms esperados na velocidade de ataque (tolerância de dois passos). Um `attacking1` foi parado antes do impacto, sem lâmina, com o alvo trocado ou fora; o script só aceita essa interrupção nesses casos. O corpo Arcade ficou na mesma posição relativa ao sprite em todos os passos (`0,0`, origem 0.5/0.75), sempre 64x64.

## 3. Reversão

- **Menu de debug:** marcar "freud (LPC)" em "visual anterior" aplica a troca e recarrega a página. "Continuar" retoma a mesma run, com o mesmo time, andar, ouro, vidas, banco e loja. A textura `freud_attacking` só existe depois da troca (`reversal-legacy.webp`).
- **De vez:** basta remover a entrada de `RIG_ATLAS_MIGRATIONS`. `migratedCreatureVisual` volta ao LPC com a folha de ataque, sem outra edição (`FreudMigrationRemoval.test.ts`). `freud.png`, `freud_attacking.png` e `portraits/freud.webp` continuam intactos em `public/`.

## 4. Tamanho, memória e carga

| | Página(s) | Memória RGBA | Download | Quadros tocados |
| --- | --- | ---: | ---: | ---: |
| Legado: LPC + folha de ataque | 837×3456 + 1664×1536 | 21.283,5 KiB | 336.617 B (244.693 + 91.924) | 88 (44 do LPC + 44 das duas linhas da folha) |
| Rig: PNG + JSON | 542×314 | 664,8 KiB | 212.446 B (163.962 + 48.484) | 116 (100 únicos) |

- **Memória:** o atlas usa cerca de 96,9% menos memória de textura (razão 0,031).
- **Download:** cabe no orçamento de ~300 KB e é cerca de 124 KB menor que o legado.
- **Carga:** no Chromium do teste (WebGL por software, Vite em desenvolvimento, URLs distintas por amostra), a mediana de cinco cargas pelo loader do jogo foi de 282 ms no atlas e 678 ms no legado, que carrega duas texturas. Os arquivos medidos têm os mesmos hashes dos arquivos commitados (`freud-check.json#load`).
- O custo de renderização em desktop com GPU física (critério 7 da GRI-36) continua em aberto.

## 5. Portrait

`portraits/freud-rig.webp` foi exportado do mesmo rig: primeira pose de `idle`, vista de frente, de mãos vazias, recorte de 35 px em 14,5/4,5. O recorte é próprio (`portrait.crop`) porque o cabelo espetado sobe acima do topo padrão. Tem contorno de 1 px, fundo transparente e é WebP sem perdas.

- `freud-portrait-sizes.png`: portrait antigo em cima e novo embaixo, a 64, 48, 35, 30 e 20 px e no avatar redondo. O rosto (cabelo vinho, olhos ciano, gola do terno) fica centrado, e nada importante cai nos cantos. `freud-portrait-4x.png` mostra o novo ampliado.
- `atlas-history.webp` e `legacy-history.webp`: o avatar de 48 px do histórico de recordes mostra `freud-rig.webp` com o atlas e `freud.webp` com o visual anterior.

## Verificações automatizadas

- `pnpm atlas:creatures --check`: todos os atlas e portraits conferem; Arthas e Lalatina mantêm os arquivos de antes.
- `pnpm test --maxWorkers=4`: 229 arquivos verdes e 1 pulado (3.310 testes verdes, 33 pulados), depois de integrar a `origin/main` (Frank, Reno, Banguela, Rukia, Ymir, Helyna, Rokmora, Yue, Jacrost, Melo e Ragnaros).
- Testes novos ou estendidos:
  - `FreudRigAtlas.test.ts`:
    - registro do atlas `freud-rig`;
    - as cinco ações nas quatro direções saem da textura do Freud;
    - contagem de quadros e impacto de cada ataque iguais aos da linha legada;
    - um segundo Freud não cria nada;
    - mãos vazias: sem osso `weapon`, sem lâmina nem rastros de corte; a adaga conjurada só antes da soltura e o lampejo só no quadro de impacto, verificados pelo nome das partes e dos efeitos. Mutações: devolver uma lâmina ao kit, pôr a adaga no idle ou mantê-la na mão no impacto deixa o caso vermelho;
    - um `SoulKnife` no quadro de impacto, saindo da posição do Freud, com o atlas e com o legado;
    - a variante sem o gerador de jogo;
    - o legado com as duas linhas de 128x128, impacto, origem e corpo trocados e ouvinte removido no `destroy`.
  - `FreudMigrationRemoval.test.ts`: sem a entrada, Freud volta ao LPC com a folha de ataque e o portrait antigo, e o resto do catálogo fica no atlas.
  - `FreudSoulKnifeHits.test.ts`: com o atlas e com o legado, contra um alvo fora dos eixos, cada lâmina sai com a velocidade do lançamento real (módulo igual à velocidade da lâmina, direção para o alvo) e o teste a desloca passo a passo por essa velocidade; o contato só é entregue quando ela alcança o alvo, no tempo de voo esperado. Aí ela tira vida, mostra o número de dano na posição do alvo e, gasta, não acerta de novo. Mutações: tirar o dano do `onHit` ou não aplicar velocidade no lançamento deixa os dois casos vermelhos. O `combatArena` de teste ganhou `velocityFromRotation`, como o Arcade.
  - `LegacyAttackSheets.test.ts`: linhas por ataque, referência de tempo por ataque, folhas de uma linha sem mudança, contagem do inventário e `meta.legacy.attack.rows` só no Freud.
  - `previewCompare.test.ts`: cada ataque do Freud mostra a sua linha, quadro a quadro, com o impacto certo.
  - `PilotsCombatFlow.test.ts` e `CreatureAnimationSharing.test.ts`: legado × atlas para folhas com `rows`.
- **Mutação:** trocar a escolha de variante do Freud de volta para o sorteio (`super.getAttackingAnimation()`) deixa os dois testes das Lâminas Psíquicas vermelhos; com o código restaurado, voltam ao verde. Devolver `freud_attacking` ao `Preloader` deixa `LegacyAttackSheets.test.ts` vermelho.
- `pnpm exec tsc --noEmit`: os mesmos 57 diagnósticos do commit-base, nenhum nos arquivos alterados.

## Reprodução

```sh
pnpm atlas:creatures --sheet /tmp/opencode/freud
pnpm atlas:creatures --check
pnpm test
docker run --rm --ipc=host \
  -v "$PWD":/work -v <diretório-playwright>:/pw -v <saída>:/out \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-68/run-in-docker.sh
```
