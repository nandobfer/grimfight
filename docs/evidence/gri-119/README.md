# GRI-119 · Frost Strike no tabuleiro

![Legado à esquerda, atlas à direita, em Canvas](cycle.webp)

O recorte mantém a escala do canvas. A comparação mostra os dois cortes, a troca para o arco amplo e as erupções sobrepostas a `ColdHit`. A linha amarela acompanha o corpo Arcade do corte ampliado. Em verde estão o alvo e os corpos que interceptam o quadrado; em vermelho, o que permanece fora. A invocação entra entre as duas marcações. A raiz de cada pilar fica abaixo do centro do alvo, e o crescimento aponta para cima.

![Cortes e pilares no WebGL, de cima para baixo: Econômico, Normal e Alto](presets.webp)

Em Normal e Alto, a soma das luzes do impacto e do gelo produz um clarão branco breve sobre o centro da unidade. As barras permanecem visíveis. O recorte corta parte do pilar mais à direita; as folhas completas podem ser inspecionadas com `--sheet`.

O corte amplo combina a lâmina giratória com uma borda quadrada fixa (`froststrike-rim`). A lâmina chega a 85% da escala de desenho anterior no pico para manter as pontas dentro do quadrado. A borda é um sprite sem física, com textura em resolução dupla. A face externa fica a 134,4 px do centro; a última coluna de amostras tem centro a 134,05 px.

O teste Arcade e a projeção dos PNGs usam `__tests__/support/frostStrikeEdge.ts`. A invocação de 64 px em (166, −30) começa em x=134 e recebe dano. Em (167, −30), começa em x=135 e fica de fora. A projeção combina os quatro quadros da borda com os 16 da lâmina. A 0°, 45°, 90° e −0,51777 rad houve 1.472 amostras internas por rotação e zero externas. O teste exige contato em todos os quadros. Essa medição usa posições mais próximas do limite que os inimigos da captura do ciclo.

A 50 Hz, o clipe termina no passo 50. O último quadro continua visível até o relógio liberar os overlaps no passo 51. `FrostStrikeArcade.test.ts` carrega o atlas, a animação e o mundo Arcade reais e mede a vida de quatro invocações: entrada e reentrada, permanência do lado de fora, entrada no passo 50 e entrada no passo 51. Somente a primeira e a terceira perdem vida, uma vez cada. Em duas mutações independentes, o teste falhou ao ocultar o quadro final e ao desativar o corpo do corte.

## Medição

Chromium, Phaser 3.90, arena real com avanço manual a 60 Hz. O roteiro imobiliza as unidades, controla as rotações, semeia `Phaser.Math.RND` e isola os sorteios de `calculateDamage` da atividade ambiente. A sequência chama `Arthas.castAbility` e registra as entradas reais em `takeDamage`. Os valores são os recebidos antes da mitigação. O ensaio controla as posições, não mede FPS do dispositivo.

| Verificação | Legado e atlas |
| --- | --- |
| Corte simples, primeiro e segundo | 96 × 96 em (384, 340), a 0° e 90°. Último passo ativo: 60 e 90. |
| Corte amplo | 268,8 × 268,8 no mesmo centro a 45°. Alvo e borda interna atingidos no passo 72. |
| Entrada pela borda | Invocação atingida uma vez no passo 87. Outra unidade entra no último passo ativo, 130, e recebe dano. O corpo externo não recebe dano. |
| Pilares | No passo 111, alvos 4, 4, 2; os três danos partem da conjuração. Dimensões antes do giro: 96,768 × 105,984 e 54,432 × 59,616. |
| Interrupção | Um novo ciclo começa em velocidade dupla. Um acerto no passo 192, retorno a `idle` e descarte da rodada antes do segundo corte. Nenhum corte restante. |
| Recursos da cena | Com troca de presets, antes e depois do ciclo: 4 colliders, 5 listeners de `update` e nenhuma luz dinâmica. Pico: 0 em Canvas, 8 em WebGL. Em Normal e Alto fixos, o cenário começou e terminou com 4 colliders, 6 listeners e 1 luz. |

Registros: [Canvas legado](before.json), [Canvas atual](after.json), [WebGL legado](before-webgl.json), [WebGL atual](after-webgl.json). `step` em `effects` é a primeira observação após o avanço; `hits` contém passo, índice da unidade, valor, tipo, crítico, indicador de habilidade e nome. `last` é o último passo com collider ativo. `compare.mjs` compara os registros completos depois de converter cada par quadros/FPS em segundos. Os cortes passaram de 15/15 para 16/16 e os pilares de 3/15 para 8/40. A janela dos cortes continua reproduzindo os passos de 15/15 com o mesmo acumulador usado pela Explosion. Nenhum sorteio foi acrescentado ao jogo.

`Arthas.castAbility`, `refreshStats`, `Game.scheduleRoundCall`, `Creature.calculateDamage`, `Creature.takeDamage`, `Game.onHitFx` e `RNG.pick` permanecem intactos. O conjunto de atingidos pertence ao corte e inclui o alvo primário. A [projeção do alfa](projection.json) acumula amostras de todos os quadros com alfa ≥ 32, pelos centros dos pixels. O arco gira dentro de um combate com limites fixos: a ponta pode ultrapassar o quadrado e a presença de gelo em cada borda depende do ângulo. O teste exige contato visual na borda interna a 45°.

O inventário passou de 12.648.076 para 19.214.020 bytes RGBA com a tocha. Os quatro novos atlas somam 6.565.944 bytes, sem descontar as folhas removidas. Nenhum atlas anterior mudou. O limite é 30 MiB. As folhas antigas `ice_slash` e `ice1` perderam seus últimos consumidores nesta migração.

## Reprodução

1. Instale as dependências com `pnpm install --frozen-lockfile`. Sirva primeiro a base `f8762c38`, depois a versão atual, com `pnpm dev-nolog --host 127.0.0.1 --port 7519 --strictPort`. Use o mesmo roteiro desta pasta para as duas versões. Em cada execução, abra um contexto limpo de navegador (o roteiro faz isso automaticamente).
2. Em uma pasta temporária separada do repositório, com `package.json` próprio, instale `pnpm add playwright@1.65.1` e `pnpm exec playwright install chromium`. Use Linux com SwiftShader. Execute da pasta temporária, passando o roteiro pela entrada padrão para resolver o Playwright local. A variável `EVIDENCE` aponta para o caminho absoluto desta pasta e `FRAMES` para a pasta temporária. Em Docker, monte os mesmos diretórios e use rede do host.

```bash
export EVIDENCE
pnpm exec node --input-type=module - before < "$EVIDENCE/combat.mjs"
pnpm exec node --input-type=module - before-webgl < "$EVIDENCE/combat.mjs"
# Após mudar o servidor para a versão atual:
pnpm exec node --input-type=module - after < "$EVIDENCE/combat.mjs"
pnpm exec node --input-type=module - after-webgl < "$EVIDENCE/combat.mjs"
pnpm exec node --input-type=module - webgl-low low < "$EVIDENCE/combat.mjs"
pnpm exec node --input-type=module - webgl-normal normal < "$EVIDENCE/combat.mjs"
pnpm exec node --input-type=module - webgl-high high < "$EVIDENCE/combat.mjs"
```

3. Na raiz da versão atual, `pnpm exec node docs/evidence/gri-119/compare.mjs "$FRAMES"` compara os registros e monta a animação, a grade e a projeção. Sem o argumento, usa os registros versionados e refaz apenas as verificações e a projeção.
4. `pnpm atlas:fx --sheet "$FRAMES/sheets"` gera também as folhas em 1× e 4×. `pnpm atlas:fx --check` verifica pixels, recortes e inventário. `pnpm test __tests__/fx-rig __tests__/game-fx __tests__/game-scene/BattleEndCleanup.test.ts __tests__/game-creatures/BenchSummon.test.ts __tests__/creature-rig/ArthasRig.test.ts` cobre os contratos e o encerramento real da rodada.

Provas por mutação isoladas no transform do Vitest: ignorar o conjunto de atingidos ou deslocar `dx` em um pixel derrubou `FrostStrikeCombat`; omitir `releaseOverlaps`, encerrar o corte na conclusão antecipada da arte ou retirar um passo do relógio legado derrubou `ArthasFxLifecycle`. A execução final sem mutações passou.
