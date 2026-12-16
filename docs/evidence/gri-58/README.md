# GRI-58 — Vania no atlas do rig 2D, com portrait novo

Branch `feat/gri-58-migrar-vania-para-o-atlas-do-rig-2d-com`, integrada à `main` atual (GRI-36, GRI-87 e a migração do Skeleton, GRI-38). Os dados, o inventário e as capturas foram gerados de novo sobre essa árvore integrada, com as duas migrações. O processo está em `docs/creature-rig.md`. Os dados brutos estão em [`vania-check.json`](vania-check.json), gerado por `../gri-36/pilots-check.mjs` no modo `GF_CREATURE=vania` (`run-in-docker.sh`), e no [inventário](../gri-36/inventory.json), gerado por `pnpm atlas:creatures`. O teste de navegador terminou com `ok: true` e nenhum problema.

## O que mudou na infraestrutura

A Vania é o primeiro personagem LPC migrado. Três extensões foram necessárias:

- **Saída própria do atlas.** O legado é `characters/vania.png`, então o atlas é gravado em `characters/vania-rig.{png,json}`. Uma regra única, `rigAtlasPaths(name, kind, legacy)` em `CreatureVisualMigration.ts`, dá o caminho ao exportador (`lpcCharacterPaths`), ao jogo (`JsonAtlasCreatureVisualDefinition.rig`) e ao duplo de cache dos testes. O manifesto da prévia lista o atlas `-rig` sob a criatura de `meta.creature`. Dranho, Iago, Zombie e Skeleton continuam nos mesmos caminhos, e o `--check` confirmou que os arquivos deles não mudaram.
- **Contrato de ataque da classe.** No legado, a classe tocava um único `attacking`, na linha de estocada (quadro 52, 8 quadros, impacto no 6). Agora ela alterna `attacking1` e `attacking2`. A alternância não usa `Phaser.Math.RND`, o gerador que a run também usa para o loot, então atacar não muda o estado dele, como antes da migração. No legado, as duas animações saem da mesma linha (`VANIA_ATTACK_ROW`), com o mesmo impacto. No atlas, os impactos vêm do JSON. A referência de tempo do exportador (`lpcAttackRowTimingReference`) exige que os dois ataques do atlas acertem a 5/8 da animação, a fração dessa linha. O JSON registra a linha em `meta.legacy.attackRow`, que a prévia usa para mostrar o que a classe toca de fato. Os dois ataques do atlas têm os mesmos 8 ticks da linha, com o impacto no 6º, então a prévia avança os dois lados em fase.
- **Ponto de saída da seta.** O atlas desenha a besta à altura do ombro, estendida à frente, longe da origem do sprite. A tabela `VANIA_ATLAS_MUZZLE` (`VaniaCrossbow.ts`) guarda o ponto da besta no quadro de impacto, em cada ataque e direção, medido no rig pelo `VaniaRig.test.ts`, que falha se a arte e a tabela divergirem. O corpo físico da flecha é lançado da origem da Vania, com o mesmo ângulo e as mesmas sobreposições do LPC; o visual nunca muda qual inimigo recebe a flecha nem o dano verdadeiro do Silver Bolt. A saída pela besta é só de apresentação (`Projectile.displaceVisual`, `ProjectileVisualShift.ts`): a luz do Silver Bolt nasce na besta e converge linearmente para a linha do corpo nos primeiros `PROJECTILE_VISUAL_CONVERGENCE_DISTANCE` pixels de voo. Durante esse trecho a flecha não é desenhada (alfa 0); ela só aparece quando já está sobre o corpo, então a flecha visível está sempre onde pode acertar e nunca passa por cima de um inimigo sem atingi-lo, nem de perto da Vania. Numa parede, a flecha, o efeito de impacto e a flecha encravada vão para a posição do corpo depois que o Arcade o separou da parede, antes de o corpo ser desabilitado (o `World.postUpdate` não sincroniza corpos desabilitados). Com a folha LPC, a seta continua saindo da origem e visível desde o disparo, como antes.

## 1. Prévia e arte

| Rota | Escala real | Quadro de impacto (2x) |
| --- | --- | --- |
| `/preview/creature-vania` | [1x](preview-vania-1x.webp) | [impacto](preview-vania-impact.webp) |
| `/preview/creature-pilotos` | [1x](preview-pilotos-1x.webp) | [impacto](preview-pilotos-impact.webp) |

- **Vania:** 16 animações LPC e 20 do atlas. Em "Ir ao impacto", 16 de 16 sprites de ataque pararam no quadro de impacto, todos em `6/8`. Partindo de "Alinhar no início" e avançando 5 quadros, os 16 sprites dos dois ataques, legado e atlas, chegaram juntos ao impacto `6/8` (`steppedToImpact`). As células de ataque do legado foram conferidas contra `meta.legacy.attackRow`: quadros 52 a 59 na direção `up`, mais 13 por direção, parada no quadro 6. A célula de casting do legado mostra "sem animação", como no Zombie. Pausar, avançar quadro e alinhar no início funcionaram.
- **Pilotos:** os cinco atlas da árvore integrada (Dranho, Iago, Skeleton, Vania e Zombie) lado a lado, 100 animações e 40 de 40 sprites de ataque no impacto. A contagem esperada vem de `RIG_ATLAS_MIGRATIONS` do checkout em execução, não de uma lista fixa.

**Leitura de arte (1x e 2x).** O rig mantém a identidade de `vania.png`: pele escura, olhos azuis, cabelo branco-prateado com topete alto e rabo de cavalo, roupa de couro preto com cinto e alça marrom-avermelhados, e a besta marrom-avermelhada com seta de prata. A besta fica baixa em repouso e na caminhada. Nos dois ataques ela sobe e a Vania mira, segurando a mira antes do disparo: dois ticks de mira mais um de firmeza no primeiro tiro; um de mira mais dois de firmeza no segundo, que tem a base mais baixa e larga. Os dois têm 8 ticks. No impacto a corda estala (clarão na noz), a seta some da besta e a coronha sobe no recuo. Na vista de costas, a besta passa do ombro para continuar legível. O loop de casting (exigido pelo contrato do atlas) é uma recarga: a besta fica em pé diante do peito e a outra mão arma a corda. Nenhum quadro desce da linha dos pés (`PilotAtlases.test.ts`).

Limitações conhecidas:

- O sprite LPC é mais largo e fica alguns pixels mais baixo no mesmo quadro, como no Zombie. O rig usa as proporções do humanoide base.
- Na vista de frente, a besta apontada para a câmera fica encurtada, e o tiro se lê pelo clarão e pela pose dos braços.

**Portrait.** Na [comparação](vania-portrait-sizes.png), o portrait antigo está em cima e o novo `portraits/vania-rig.webp` embaixo, a 64, 48, 35, 30 e 20 px e no avatar circular de 48 px. O novo é um WebP 64×64 transparente com contorno de 1 px. Ele sai da primeira pose de `idle`, na vista `front`, com recorte padrão de 33 px em 16,7, e mantém o rosto centralizado e o topete dentro do círculo. O portrait antigo continua em `public/` para a reversão.

## 2. Combate com criaturas antigas e migradas

[Captura](battle-pilots.webp). O time tem duas Vanias, Dranho, Iago e Fandral (legado), contra três Zombies, dois Skeletons e um Slime (legado).

| Verificação | Resultado |
| --- | --- |
| Textura e quadro inicial | `vania` em `idle_down_0`, página 752×277 |
| Sprite, origem e corpo | 64×64, origem 0,5, 0,75, corpo Arcade 64×64@0,0 na criação e em todos os quadros do combate |
| Profundidade | 41 de 41 amostras na profundidade da linha da arena |
| Unidades repetidas | 1 textura e 20 definições de animação; mais cópias não acrescentam nenhuma |
| Ataque controlado (atlas, velocidade 1,35) | `attacking1` e `attacking2` duraram 750 ms (esperado 741 ms). `landAttack` foi chamado uma vez, no quadro 6/8 (configurado 6), aos 467 ms |
| Silver Bolt no combate (atlas) | 34 disparos, todos no quadro de impacto da animação tocada, nos dois ataques. As 34 flechas saíram do ponto da besta, calculado pelo script a partir da tabela, independentemente da classe (por exemplo, `attacking1-left: -21,-17` e `attacking1-up: -9,-18` em relação à origem). Houve 10 Silver Bolts, sempre no 3º ataque; 9 receberam luz (o orçamento de luzes dinâmicas da cena recusou uma), todas nascidas no mesmo ponto |
| Silver Bolt no combate (legado LPC, página 832×3456) | 26 disparos, todos no impacto e desenhados na origem da Vania (`0,0`), como antes. Houve 8 Silver Bolts, sempre no 3º ataque; 7 receberam luz, todas na origem |
| Corpo físico da flecha | Lido do Arcade do Phaser real em cada disparo (`bodyFromOrigin`): o centro do corpo ficou em `0, -8` da origem da Vania em todos os 34 disparos do atlas e nos 26 do LPC. O visual não move o corpo, então a trajetória e quem a flecha atinge são os mesmos nos dois visuais |
| Flecha visível só sobre o corpo | Medido a cada quadro do `preUpdate` real: no atlas, 147 quadros com a flecha visível, todos sobre o corpo, e 129 quadros com ela oculta durante a convergência; no LPC, 165 quadros visíveis, todos sobre o corpo, e nenhum oculto. Nenhum quadro mostrou a flecha fora do corpo. As flechas cujo voo terminou durante o combate observado (22 do atlas, 26 do LPC) terminaram sobre o corpo. O script falha se alguma flecha aparece fora do corpo ou se encrava longe de onde o corpo parou. Nenhuma flecha bateu em parede nesse combate; o caso da parede fica coberto pelo teste unitário na ordem do passo de física |
| Disparo no mesmo quadro | [Captura](battle-silver-bolt.webp) do quadro em que um Silver Bolt sai (`attacking1-up`, quadro 6/8): sprite em 383, 536, besta e flecha em 373,8, 518,4, e luz no mesmo ponto (`shotCapture`) |

O Vitest repete essas verificações no stub do Phaser (`__tests__/game-creatures/VaniaRigAtlas.test.ts` e `PilotsCombatFlow.test.ts`):

- impacto uma vez, no quadro declarado, com os dois visuais;
- linha de estocada em cada direção no legado;
- definições compartilhadas entre unidades repetidas;
- Vania no mesmo combate que os pilotos (incluindo o Skeleton) e Laherce, Arthas e Armored Skeleton legados;
- a seta e o Silver Bolt são desenhados na besta com o atlas e na origem com a folha LPC;
- com `Arrow.fire` real, o `preUpdate` da flecha quadro a quadro e a regra de posicionamento do corpo do Arcade, um inimigo cuja borda chega à altura da besta, antes ou depois da distância de convergência, não tira a flecha do alvo, e a flecha só é vista (alfa > 0) sobre o próprio corpo, nunca sobre ele, com o atlas nem com o LPC;
- na ordem real do passo de física (corpo já movido e separado da parede, sprite ainda no quadro anterior), a parede encrava a flecha e o efeito de impacto onde o corpo parou;
- a alternância dos ataques não chama o gerador aleatório do Phaser.

## 3. Reversão

[Dados](vania-check.json) (`reversal`). O interruptor "vania (LPC)" do menu de debug recarregou a página com a [folha LPC](reversal-legacy.webp) (832×3456) e depois voltou ao [atlas](reversal-atlas.webp). As chaves da run e o time reidratado (andar, ouro, vidas, time e bench) ficaram iguais nas duas recargas, e a escolha foi apagada ao voltar. O avatar circular de 48 px do histórico mostrou `vania-rig.webp` com o [atlas](history-atlas.webp), `vania.webp` com o [legado](history-legacy.webp) e de novo `vania-rig.webp` com o [atlas restaurado](history-restored.webp).

Para reverter de vez, basta remover a entrada de `RIG_ATLAS_MIGRATIONS`. A Vania é registrada com `rigAtlasVisualOrDefault("vania")` (o mesmo padrão do Skeleton) e volta à folha LPC, e `characterPortraitPath` volta ao portrait antigo. As outras migrações não são afetadas.

## 4. Inventário e carregamento

| Métrica | LPC | Atlas |
| --- | ---: | ---: |
| Página de textura | 832×3456 | 752×277 |
| Memória RGBA | 11.232 KiB | 813,7 KiB (7,2%) |
| Download | 235.459 bytes (PNG) | 238.376 bytes (PNG 186.302 + JSON 52.074) |
| Quadros | 76 usados (a linha de estocada conta uma vez) | 144 reproduzidos, 128 nomeados, 112 únicos |
| Mediana de carga fria, 3 amostras | 1.159,8 ms | 1.127,9 ms |

- O atlas fica dentro do orçamento de cerca de 300 KB (PNG + JSON). O download é 1,2% maior que o da folha LPC, e a memória de textura cai 92,8%.
- A carga mede o `preload` real de cada visual, com o cache contornado, e inclui download e processamento. O ambiente foi Chromium headless com SwiftShader, com Vite local e amostras ruidosas (LPC de 1.014,0 a 1.799,5 ms, atlas de 74,6 a 1.502,1 ms, com a máquina carregada; em rodadas anteriores, na mesma máquina, as medianas LPC/atlas foram 114,7/71,3 ms, 1.317,6/882,4 ms, 717,9/722,9 ms e 1.673,5/2.796,2 ms). A diferença de carga não é conclusiva neste ambiente.
- O critério 7 da GRI-36 (medir o custo num desktop com GPU) segue aberto.

## Reprodução

Instale as dependências da worktree com `pnpm install --frozen-lockfile`. Monte em `/pw` um diretório que contenha `node_modules/playwright` na versão `1.65.1`, e em `/out` um diretório para os resultados:

```sh
docker run --rm --ipc=host \
  -v "$PWD:/work" -v "$PLAYWRIGHT_DIR:/pw" -v "$EVIDENCE_DIR:/out" \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-58/run-in-docker.sh
```

- **Seções:** `-e GF_ONLY=preview`, `load`, `battle` ou `cost` seleciona uma seção (`cost` roda a reversão neste modo).
- **Capturas:** o navegador grava em PNG; nesta pasta estão convertidas para WebP.
- **Folhas da arte:** `pnpm atlas:creatures --only vania --sheet /tmp/opencode/vania` gera as folhas de contato e a comparação de portraits. O redirecionamento com `CREATURE_ATLAS_PUBLIC_DIR` precisa de uma cópia de `characters/vania.png` no diretório de destino.
