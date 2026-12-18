# GRI-43 — Skeleton Drainer

O Drainer usa o corpo, o crânio, os loops e o contorno da família Skeleton. O capuz preto, a veste violeta e as mãos livres vêm da linha de ataque e caminhada do LPC; a roupa continua inteira no repouso, inclusive nas vistas incompletas do original. A energia nas palmas acompanha os ossos, sem sorteio. A emissão no pivô do sprite marca a saída do Deathbolt. O feixe em combate é o `VitalDrainChannel` original.

## Reprodução

1. `pnpm atlas:creatures --only skeleton_drainer --sheet /tmp/opencode/g43-detail` gera as folhas de contato em 1x e 4x. Para publicar os artefatos locais e conferir a igualdade dos pixels, metadados e retratos, use `pnpm atlas:creatures` e `pnpm atlas:creatures --check`.
2. `pnpm dev-nolog --host 127.0.0.1 --port 7143 --strictPort`. Em `/preview/creature-skeleton_drainer`, alinhe no início, alterne [1x](preview-1x.png) e [2x](preview-2x.png), avance quatro quadros e volte um ([canalização](preview-casting.png)). Em [Ir ao impacto](preview-impact.png), ambas as variantes chegam a 6/6 em todas as direções. O LPC repete a mesma linha e indica “sem animação” na conjuração. Em `/preview/creature-pilotos`, confira a [coluna única entre Cryomancer e Slime](preview-pilotos.png).
3. Execute `pnpm exec node docs/evidence/gri-43/check.mjs` na raiz, com Chromium e Playwright 1.65.1 acessíveis via `NODE_PATH` (nesta coleta, imagem `mcr.microsoft.com/playwright:v1.65.1-noble`, rede do host). `GF_URL` permite mudar a porta. `REUSE_LOAD=1` reaproveita somente a medição do mesmo navegador e arquivos com SHA-256 idêntico. Para atualizar as medições, copie `check.json#inventory` para `creatures.skeleton_drainer` em `../gri-36/load-times.json`, regenere o inventário completo e extraia a linha do Drainer com `jsonBytes = fileBytes - pngBytes`.

## Custo observado

| Métrica | LPC | Atlas |
|---|---:|---:|
| Página | 832 × 3456 | 616 × 387 |
| RGBA (KiB) | 11.232 | 931,2 |
| PNG (bytes) | 191.230 | 222.258 |
| JSON (bytes) | — | 46.222 |
| Total (bytes) | 191.230 | 268.480 |
| Mediana local (ms) | 1.894,5 | 3.331,8 |

[Inventário](inventory.json) e [amostras](check.json). O atlas reduz a página RGBA em 91,7% e aumenta o download em 77.250 bytes, dentro do orçamento de 300.000. O LPC usa 68 quadros sem contar a linha repetida; o atlas reproduz 128 ticks, com 112 nomes e 104 recortes únicos. Foram sete cargas alternadas por visual, do preload ao evento `complete`, usando cenas e URLs novas no mesmo Chromium 159.0.8154.6, Linux, WebGL via ANGLE/SwiftShader. A mediana piorou neste servidor compartilhado; a dispersão foi alta e a renderização por software não representa o custo em GPU desktop. FPS e carga em GPU real seguem pendentes.

## Combate e reversão

Em preparação, o script alterna pelo menu de debug, recarrega e continua a mesma run: [LPC](legacy-revert.png) e [atlas](atlas-revert.png). Compara piso, ouro, vidas, IDs, níveis, posições, loja, banco e inventário da partida inicial (bolsa vazia). O Skeleton continua no atlas nas duas trocas.

No [combate misto](combat.png), o script impede dano e ganho de mana automáticos para manter a cena estável e chama a habilidade dos dois Drainers. [Life Drain](combat-life-drain.png) e [chefe](boss.png) mostram o loop direcional, os pés parados e os feixes. O chefe afasta as barras do capuz com `CreatureHud.placeAbove` da GRI-41. Após duas esperas excedidas no SwiftShader, o script avança o tempo restante dos efeitos pelo `update` do próprio status e confere a liberação dos bloqueios; não mede a duração de ponta a ponta em tempo real. Dano e cura são exercitados no Vitest.

O sorteio da espécie é fixado apenas durante cada invocação. [Zairon](summon-zairon.png) aplica `0x6645aa`, [Skeleton Necromancer](summon-necromancer.png) mantém o original. Uma textura e 20 animações são compartilhadas entre as cópias, inclusive o chefe.

## Regressões

`pnpm atlas:creatures --check` passou. A execução completa de `pnpm test --maxWorkers=2 --testTimeout=90000 --hookTimeout=90000` teve 4.128 aprovações, 51 ignorados e duas falhas: `PilotAtlases` leu o inventário anterior enquanto a exportação terminava e `RigPortraitExporter` excedeu dez minutos. Os dois passaram na reexecução isolada com o inventário final, sem alterar o limite do exportador. A checagem global `pnpm exec tsc --noEmit` ainda acusa erros em arquivos fora da mudança, como `PlayerTeam.ts` e `Banguela.ts`.

- `SkeletonSpellcastContract.test.ts` cobre `Skeleton.extractSkeletonSpellcast` em Drainer, Necromancer, Pyromancer e Cryomancer. O helper da GRI-45 já existia na base. Repetir a extração diretamente no Drainer fez falhar o caso dele. Introduzir `weightedPick` falhou no teste de loot com semente; retirar a chamada de pose falhou nos dois visuais. Restauradas as três alterações, os casos passaram.
- `SkeletonDrainerRigAtlas.test.ts` verifica disparo único, alvo, origem e cadência em duas velocidades, inclusive com Life Drain entre preparação e disparo. Verifica também efeitos simultâneos, cura do aliado mais ferido, expiração por duração e limpeza durante ataque. `SkeletonCryomancerMigrationRemoval.test.ts` simula a ausência das migrações dos conjuradores e verifica a inicialização LPC com o Skeleton ainda no atlas.
- `SkeletonDrainerRig.test.ts`, `PilotAtlases.test.ts`, `RigLoadTimes.test.ts` e `previewCompare.test.ts` conferem composição, limites opacos, pés, tempos, referência legada, inventário e agrupamento. A folha original e os demais atlas e retratos não tiveram alterações no diff.
