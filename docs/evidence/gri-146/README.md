# GRI-146 · Rodolfo — Fate Sorcery

Comparações a 1× no Chromium. À esquerda, `5cc7035c` com a demonstração instalada e os efeitos originais. À direita, o mesmo combate com o FX Rig. O recorte de cada lado mede 384 × 384 pixels lógicos.

| Execução | Antes e depois | Combate misto e alvo móvel | Registro |
| --- | --- | --- | --- |
| Canvas, Econômico | [Sequência](canvas.webp) | [Quadros](canvas-mixed.webp) | [Medições](canvas.json) |
| WebGL, Alto | [Trechos dos cinco disparos](webgl.webp) | [Quadros no Normal](webgl-mixed.webp) | [Medições](webgl.json) |

Em `canvas-mixed.webp`, cada linha compara o mesmo instante sem luz dinâmica: original à esquerda e FX Rig à direita. As duas primeiras linhas mostram Rodolfo, Statikk e Megumin contra o mesmo grupo após oito passos a 1× e mais cinco a 2×. As duas últimas mostram a preparação e a detonação nuclear com alvo móvel. Em `webgl-mixed.webp`, as colunas mostram dois instantes da versão migrada, com o combate misto acima e o alvo móvel abaixo.

O roteiro confere, após um passo completo do Arcade, que o pulso da descarga acompanha o alvo deslocado no mesmo quadro. Também verifica que o núcleo nuclear permanece na posição de lançamento e que uma cadeia de alvo único tem dois pulsos, um em cada ponta. Para recriar o comparativo Canvas, gere novamente `before canvas` antes de `after canvas`: a referência precisa conter os quatro quadros adicionais. Use `PREVIEW_URL` para apontar a captura para outra porta.

## Resultados

- Passos de 1/60 s. O registro `events` contém `[passo, índice do alvo, origem, dano enviado, perda de vida]`. Em cada renderizador, a comparação exige igualdade exata com sua referência para os 21 eventos (4 básicos, 3 de água, 4 de terra, 5 elétricos e 5 nucleares), as conjurações e o estado final de `Phaser.Math.RND`.
- `Rodolfo.landAttack`, `castAbility`, `pickFateTarget`, `executeFate`, `Character.rollDestiny` e as fórmulas de `RodolfoDestiny` mantêm o fluxo de combate. A mana chegou a zero nas conjurações dos passos 119, 281, 443 e 605. A detonação chegou no passo 631: o contador de 620 ms compara o valor já interpolado por `Sine.easeIn` com 320/620. A morte do dono e a perda do sprite não cancelam esse contador; o fim da rodada cancela.
- `WaterOrb.onHit`/`applySplash`, `EarthDrill.onHit`, `ChainLightning.strike`/`orderChainTargets`/`chainDamage` e `RodolfoNukeFx.damageEnemies` continuam decidindo contatos e dano. `Game.onHitFx` cria os impactos compartilhados. O pico da nova família foi de seis sprites simultâneos. O grupo `perRoundFx` ficou vazio ao sair.
- `bounds` registra `[largura, altura, esquerda, topo, centro X, centro Y]` relativo ao projétil no primeiro passo em movimento. Básico: `[8.4,8.4,-7,-7,-3,-3]`; ampliado: `[18,18,-15,-15,-6,-6]`; broca: `[52,20,-6.8,-10,19.2,0]`. O Arcade trunca a meia largura circular. O teste de física percorre o loop, troca a direção e verifica os dois lados da tangência.
- Pelo menu, entrar com alvo único, repetir em grupo e encerrar restaurou o progresso gravado, o elenco, o andar, ouro, vidas e estado do gerador. A entrada faz o checkpoint normal da arena, inclusive em uma partida ainda sem `progress`.

## Verificações de regressão

Vitest: 1.121 testes passaram em 124 arquivos, com `--maxWorkers=2 --testTimeout=30000`. O tempo extra cobre duas renderizações de nuvens que excederam o limite padrão sob carga. Em cada execução no Chromium, o gancho de contato criou cinco `FireHit` e cinco `LightningHit`, um por vítima de cada feitiço.

Uma transformação temporária do Vitest congelou as pontas, substituiu a variação local por `Phaser.Math.RND.between`, retirou a conversão de raio e interrompeu o controlador nuclear quando o sprite ficou inativo. Cinco casos falharam: acompanhamento, consumo de sorteios, física dos dois orbes e independência da detonação. Sem a transformação, os mesmos casos passaram. Os arquivos em produção não contêm a transformação.

`FirePilotVisuals` verifica a ignição junto das preparações que acumulam energia até mudar de atlas. A explosão separada obedece ao teste de dissipação. `pnpm atlas:fx --check` confirmou os arquivos exportados. A checagem global `pnpm exec tsc --noEmit --pretty false` continua com os mesmos diagnósticos registrados antes da migração; a comparação das saídas foi idêntica.

## Texturas

O [inventário](../gri-107/inventory.json) passou de 50.285.468 para 54.614.420 bytes RGBA (47,96 → 52,08 MiB). Acréscimo de 4.328.952 bytes. A referência histórica de 30 MiB já estava excedida. `FxContracts` verifica uma carga para cada chave `fx-rodolfo-*` ausente e zero se residente. Os outros atlas permaneceram idênticos.

Após integrar a `main` com os oito atlas de Robilton (GRI-145), o total passou de 53.383.356 bytes RGBA na base para 57.712.308 bytes RGBA com Rodolfo. O acréscimo dos sete atlas de Rodolfo permanece o mesmo.

| Atlas (prefixo `rodolfo-`) | Bytes RGBA |
| --- | ---: |
| water-orb | 213.696 |
| water-orb-large | 352.160 |
| water-splash | 621.376 |
| earth-drill | 405.504 |
| chain-pulse | 230.272 |
| nuclear-ignition | 476.760 |
| nuclear-blast | 2.029.184 |

Nenhum arquivo removido. Água e terra eram texturas geradas no cliente e a explosão era desenhada em tempo real. A busca pelas chaves diretas do `Preloader` identificou consumidores de `blood` (`Creature`, `ParticleBurstPool`), `death_particles` (`DeathSkullFx`, `SoulParticles`, `Xfx`), `deathbolt` (`Deathbolt`) e `explosive_pumpkin` (`ExplosivePumpkinFx`).

## Reprodução

1. Para avaliação manual, em preparação, abra **Debug → Rodolfo — Fate Sorcery**. Selecione alvo, ação ou sequência. Reabra o menu para alterar a velocidade ou encerrar.
2. Para instrumentar, sirva a árvore em `pnpm dev-nolog --port 18146 --strictPort`. Use `pnpm` para instalar `playwright@1.65.1` em um diretório temporário indicado por `OUT` (padrão `/tmp/opencode/gri146`). O roteiro usa Chromium, com SwiftShader em WebGL, e `sharp` do projeto. Foi executado na imagem `mcr.microsoft.com/playwright:v1.65.1-noble` com rede do host e os dois diretórios montados.
3. Para refazer a referência, use uma cópia da base com os arquivos de demonstração (`Game`, `ArenaDebugSession`, `RodolfoFxScenario`, `DebugMenu`, `DebugRodolfoFx`) e o script. Execute `pnpm exec node docs/evidence/gri-146/combat-check.mjs before canvas` e repita com `webgl`. Sirva a implementação e repita com `after`, mantendo `OUT`. O modo `menu` verifica os controles React e a restauração. Os WebPs amostram o combate em intervalos de quatro passos, com cortes nos intervalos ociosos em WebGL. As medições usam todos os passos. O roteiro controla o relógio e a renderização para comparar quadros; não mede FPS de uso real.
