# GRI-58 — Vania no atlas do rig 2D, com portrait novo

Branch `feat/gri-58-migrar-vania-para-o-atlas-do-rig-2d-com`, a partir da `main` com a GRI-36 e a GRI-87. O processo está em `docs/creature-rig.md`. Os dados brutos estão em [`vania-check.json`](vania-check.json), gerado por `../gri-36/pilots-check.mjs` no modo `GF_CREATURE=vania` (`run-in-docker.sh`), e no [inventário](../gri-36/inventory.json), gerado por `pnpm atlas:creatures`. O teste de navegador terminou com `ok: true` e nenhum problema.

## O que mudou na infraestrutura

A Vania é o primeiro personagem LPC migrado na `main`. Duas extensões foram necessárias:

- **Saída própria do atlas.** O legado é `characters/vania.png`, então o atlas é gravado em `characters/vania-rig.{png,json}`. Uma regra única, `rigAtlasPaths(name, kind, legacy)` em `CreatureVisualMigration.ts`, dá o caminho ao exportador (`lpcCharacterPaths`), ao jogo (`JsonAtlasCreatureVisualDefinition.rig`) e ao duplo de cache dos testes. O manifesto da prévia lista o atlas `-rig` sob a criatura de `meta.creature`. Dranho, Iago e Zombie continuam nos mesmos caminhos, e o `--check` confirmou que os arquivos deles não mudaram.
- **Contrato de ataque da classe.** No legado, a classe tocava um único `attacking`, na linha de estocada (quadro 52, 8 quadros, impacto no 6). Agora ela usa o sorteio padrão entre `attacking1` e `attacking2`. No legado, as duas animações saem da mesma linha (`VANIA_ATTACK_ROW`), com o mesmo impacto. No atlas, os impactos vêm do JSON. A referência de tempo do exportador (`lpcAttackRowTimingReference`) exige que os dois ataques do atlas acertem a 5/8 da animação, a fração dessa linha. O JSON registra a linha em `meta.legacy.attackRow`, que a prévia usa para mostrar o que a classe toca de fato.

## 1. Prévia e arte

| Rota | Escala real | Quadro de impacto (2x) |
| --- | --- | --- |
| `/preview/creature-vania` | [1x](preview-vania-1x.webp) | [impacto](preview-vania-impact.webp) |
| `/preview/creature-pilotos` | [1x](preview-pilotos-1x.webp) | [impacto](preview-pilotos-impact.webp) |

- **Vania:** 16 animações LPC e 20 do atlas. Em "Ir ao impacto", 16 de 16 sprites de ataque pararam no quadro de impacto: o legado em `6/8` e o atlas em `6/8` (`attacking1`) e `11/16` (`attacking2`). As células de ataque do legado foram conferidas contra `meta.legacy.attackRow`: quadros 52 a 59 na direção `up`, mais 13 por direção, parada no quadro 6. A célula de casting do legado mostra "sem animação", como no Zombie. Pausar, avançar quadro e alinhar no início funcionaram.
- **Pilotos:** os quatro atlas (Dranho, Iago, Vania e Zombie) lado a lado, 80 animações, 32 de 32 sprites de ataque no impacto.

**Leitura de arte (1x e 2x).** O rig mantém a identidade de `vania.png`: pele escura, olhos azuis, cabelo branco-prateado com topete alto e rabo de cavalo, roupa de couro preto com cinto e alça marrom-avermelhados, e a besta marrom-avermelhada com seta de prata. A besta fica baixa em repouso e na caminhada. Nos dois ataques ela sobe e a Vania mira, segurando a pose por 4 ticks (de 8) no primeiro tiro e por 10 (de 16) no segundo, que tem a base mais baixa e larga. No impacto a corda estala (clarão na noz), a seta some da besta e a coronha sobe no recuo. Na vista de costas, a besta passa do ombro para continuar legível. O loop de casting (exigido pelo contrato do atlas) é uma recarga: a besta fica em pé diante do peito e a outra mão arma a corda. Nenhum quadro desce da linha dos pés (`PilotAtlases.test.ts`).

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
| Profundidade | 42 de 42 amostras na profundidade da linha da arena |
| Unidades repetidas | 1 textura e 20 definições de animação; mais cópias não acrescentam nenhuma |
| Ataque controlado (atlas, velocidade 1,35) | `attacking1` e `attacking2` duraram 750 ms (esperado 741 ms). `landAttack` uma vez, no quadro 6/8 e no 11/16 (configurados 6 e 11), aos 467 ms |
| Silver Bolt no combate (atlas) | 28 disparos, todos no quadro de impacto da animação tocada, nos dois ataques. Cada disparo criou uma flecha na posição da Vania; 8 eram Silver Bolts, sempre o 3º ataque, todos com a luz da seta |
| Silver Bolt no combate (legado LPC, página 832×3456) | 36 disparos, todos no impacto e na posição da Vania; 11 Silver Bolts, sempre o 3º ataque, todos com luz |

O Vitest repete essas verificações no stub do Phaser (`__tests__/game-creatures/VaniaRigAtlas.test.ts` e `PilotsCombatFlow.test.ts`):

- impacto uma vez, no quadro declarado, com os dois visuais;
- linha de estocada em cada direção no legado;
- definições compartilhadas entre unidades repetidas;
- Vania no mesmo combate que os pilotos, a Laherce e o Arthas legados.

## 3. Reversão

[Dados](vania-check.json) (`reversal`). O interruptor "vania (LPC)" do menu de debug recarregou a página com a [folha LPC](reversal-legacy.webp) (832×3456) e depois voltou ao [atlas](reversal-atlas.webp). As chaves da run e o time reidratado (andar, ouro, vidas, time e bench) ficaram iguais nas duas recargas, e a escolha foi apagada ao voltar. O avatar circular de 48 px do histórico mostrou `vania-rig.webp` com o [atlas](history-atlas.webp), `vania.webp` com o [legado](history-legacy.webp) e de novo `vania-rig.webp` com o [atlas restaurado](history-restored.webp).

Para reverter de vez, basta remover a entrada de `RIG_ATLAS_MIGRATIONS`. A Vania é registrada com `rigAtlasMigration("vania") ? migratedCreatureVisual("vania") : undefined` e volta à folha LPC, e `characterPortraitPath` volta ao portrait antigo. Dranho, Iago e Zombie não são afetados.

## 4. Inventário e carregamento

| Métrica | LPC | Atlas |
| --- | ---: | ---: |
| Página de textura | 832×3456 | 752×277 |
| Memória RGBA | 11.232 KiB | 813,7 KiB (7,2%) |
| Download | 235.459 bytes (PNG) | 239.240 bytes (PNG 186.302 + JSON 52.938) |
| Quadros | 76 usados (a linha de estocada conta uma vez) | 176 reproduzidos, 128 nomeados, 112 únicos |
| Mediana de carga fria, 3 amostras | 114,7 ms | 71,3 ms |

- O atlas fica dentro do orçamento de cerca de 300 KB (PNG + JSON). O download é 1,6% maior que o da folha LPC, e a memória de textura cai 92,8%.
- A carga mede o `preload` real de cada visual, com o cache contornado, e inclui download e processamento. O ambiente foi Chromium headless com SwiftShader, com Vite local e amostras ruidosas (LPC de 97,7 a 206 ms, atlas de 7 a 97,1 ms).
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
