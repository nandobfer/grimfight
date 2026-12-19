# GRI-136 · Shadow Step de Mordred

Comparações em escala de jogo: referência `ef95db67` à esquerda, dois atlas à direita. Em ordem: salto longo, curto, dois saltos com Megumin e conjuração sem alvo. A pausa entre cenas é da montagem.

![Canvas Econômico, sem luz dinâmica](canvas.webp)

![WebGL Normal](webgl.webp)

| Renderizador | Primeiro quadro | Dois Mordreds e Megumin | Medições |
|---|---|---|---|
| Canvas | [Longo](canvas-long.webp) | [Simultâneos](canvas-mixed.webp) | [JSON](canvas.json) |
| WebGL | [Longo](webgl-long.webp) | [Simultâneos](webgl-mixed.webp) | [JSON](webgl.json) |

Folhas: saída [1×](shadow-step-departure-1.png) · [4×](shadow-step-departure-4.png); chegada [1×](shadow-step-arrival-1.png) · [4×](shadow-step-arrival-4.png). A saída enrola volumes assimétricos para dentro. Na chegada, duas massas baixas se afastam, deixando o rosto e a arma livres. A fumaça vermelha da versão antiga usava `blood`.

## Reprodução

Chromium em `mcr.microsoft.com/playwright:v1.65.1-noble`, viewport 1152×768, região 448×424 a partir de (148,144). Inicie `pnpm dev-nolog --port 17437 --strictPort` na referência e `pnpm dev-nolog --port 17436 --strictPort` na implementação. Comandos a partir da implementação, com diretório temporário gravável pelo Docker:

```sh
D=/tmp/opencode/gri136
mkdir -p "$D"
pnpm --dir "$D" add playwright@1.65.1
for mode in canvas webgl; do
    docker run --rm --network host -i -e GF_URL=http://localhost:17437 -v "$D:/pw" -w /pw mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - before "$mode" < docs/evidence/gri-136/combat-check.mjs
    docker run --rm --network host -i -v "$D:/pw" -w /pw mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - after "$mode" < docs/evidence/gri-136/combat-check.mjs
    pnpm exec node docs/evidence/gri-136/compare.mjs "$D" "$mode"
done
docker run --rm --network host -i -v "$D:/pw" -w /pw mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - protection < docs/evidence/gri-136/combat-check.mjs
```

### Proteção, pausa e fundo claro

[Templo Celestial em Canvas](protection.png): no passo 5, Mordred sai em (280,490), Night Edge reage em (455,270) e Mordred chega em (406,221). O alvo perde 30 de vida e fica inalvejável. O roteiro aplica o modificador de Night Edge diretamente ao esqueleto e pausa as animações por oito passos. Os dois sprites mantêm os quadros `shadow-step-departure-0` e `shadow-step-arrival-0`. Após retomar, ambos terminam e devolvem a reserva. A interação equivalente com Sniper é coberta em `CreatureCombatFlow.test.ts`.

A cena Game entra em `fighting` com dois Mordreds e Megumin contra dois esqueletos. O roteiro desliga as decisões automáticas das unidades, fixa a vida e controla `Between`/`FloatBetween` pelo ponto médio. Avança a simulação a 60 Hz com `regenMana`, renderiza as amostras a 30 Hz e ativa 2× durante os efeitos simultâneos. `compare.mjs` exige igualdade dos relatórios exceto pelas duas novas texturas. Cada impacto confere a perda de vida contra as duas camadas do número de dano recém-exibido. As rolagens registradas são as chamadas controladas, não uma reprodução aleatória de uma partida completa.

| Evento | Passo | Origem → chegada | Direção | Vida perdida | Emissões |
|---|---:|---|---|---:|---:|
| Longo | 65 | (280,490) → (406,221) | baixo | 60 | 2 |
| Curto | 197 | (280,490) → (251,391) | baixo | 60 | 2 |
| Duplo A | 329 | (280,490) → (406,221) | baixo | 60 | 2 |
| Duplo B | 329 | (490,490) → (221,217.8) | direita | 60 | 2 |
| Sem alvo | 461 | (280,490) | sem golpe | 0 | 0 |

Nos JSON, `casts` traz cenário, passo, posição, mana e possibilidade de ser alvo. `hits` traz cenário, passo, índices de atacante e vítima, posição, direção, vida perdida e crítico. `smoke` registra cenário, passo e posição de cada emissão. A habilidade publicou cinco conjurações; quatro causaram dano no mesmo passo. Ao final, zero sprites de fumaça, reservas e partículas vivas.

O mesmo cenário avança `RoundFlow.tick` até a prorrogação, dispara outro salto e desloca e mata o atacante e o alvo. As duas nuvens mantêm suas posições e a última termina em 10 passos a 60 Hz, conforme a escala global. No passo 96, o segundo Mordred elimina o último esqueleto: `idle` imediato, dois sprites no instante do golpe e zero sprites e reservas depois do quadro renderizado.

## Revisão 1 — sorteios, proteção e morte do conjurador

Para comparar a sequência real, execute com os mesmos servidores e diretório `D` da reprodução acima:

```sh
docker run --rm --network host -i -e GF_URL=http://localhost:17437 -v "$D:/pw" -w /pw mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - rng-before < docs/evidence/gri-136/combat-check.mjs
docker run --rm --network host -i -v "$D:/pw" -w /pw mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - rng-after < docs/evidence/gri-136/combat-check.mjs
```

O teste de Canvas mantém `Between` e `FloatBetween` originais e fornece uma sequência de valores distintos a `Math.random`. Compara por igualdade exata a vida perdida, alvo, crítico, total de sorteios e o próximo `calculateDamage` após cada salto. São dez saltos sem intervalo até saturar, dois após 24 passos e um após mais 60. Os 13 resultados coincidiram com `ef95db67` (1.330 sorteios). Antes da correção, o primeiro impacto tirava 96,253414 de vida e consumia 69 sorteios até o fim da conjuração. Na referência e após a correção, foram 98,787555 e 109 sorteios; a próxima rolagem resultou em 13,758060, sem crítico.

Na textura `blood` usada pelo Phaser 3.90, cada partícula sorteava quadro, duração, velocidade e ângulo. O pool guarda apenas os vencimentos simulados para reproduzir o limite do emissor original, sem atrelar sorteios aos sprites. No Econômico, com 70 de 80 vagas ocupadas, a proteção recebe cinco partículas e o par de atlas é cancelado antes de renderizar. `CreatureCombatFlow.test.ts` verifica a emissão efetiva para Night Edge e Sniper e a permanência das nuvens após a morte de Mordred com a rodada ativa, até a liberação independente de cada reserva.

## Revisão 2 — velocidade antes da primeira emissão

Repita os comandos da revisão 1 com `rng-fast-before` e `rng-fast-after`. No Econômico, o roteiro ativa 2× antes da primeira fumaça e satura as 80 vagas em oito saltos. Aos 350 ms, o nono golpe tirava 58,592709 de vida em `6217505e`, contra 58,339295 no legado. A correção mantém o emissor simulado em velocidade normal desde a criação até a próxima mudança de velocidade, inclusive quando a primeira emissão é de proteção.

Após o nono golpe, o roteiro muda para 1,5× e avança quatro passos de 60 Hz: o emissor acumula 450 ms, com expiração parcial das durações entre 420 e 480 ms. A comparação exata com `ef95db67` passou nos 13 golpes, incluindo crítico, vida perdida, próximo `calculateDamage` e contagem de sorteios (1.228). O cenário original em velocidade normal também passou.

## Integração e auditoria

- Após integrar a `main` no PR #384, o inventário conjunto registra 39.737.252 bytes RGBA (37,90 MiB), incluindo os dois atlas de Poison Gas de Saulo e a onda perfurante de Clover. A regeneração manteve os PNG e JSON de ambos os lados byte a byte.
- `shadow-step-departure` (598.496 bytes RGBA) e `shadow-step-arrival` (655.936) acrescentam 1.254.432 bytes. O inventário passa de 36.781.756 para 38.036.188 bytes (36,27 MiB), acima da referência histórica de 30 MiB. Os atlas anteriores permanecem intactos. A cena passa de 215 para 217 texturas. Cada novo atlas recebe uma chamada de pré-carga PNG + JSON e nenhuma quando residente.
- Nenhum legado removido. Busca das chaves de `Preloader.loadParticles` em `src/game`: `blood` continua em `ParticleBurstPool` e poças; `thunder` em `ThornsFx`; `death_particles` em `SoulParticles`, `Xfx` e `DeathSkullFx`; `wind`/`wind2` em `SoothingMist`/`WindProjectileFx`; `deathbolt` em `Deathbolt`; `purple_channeling` em `LifeDrain`; `explosive_pumpkin` em `ExplosivePumpkinFx`.
- Preservados `gainMana`, `startCastingAbility`, `refreshStats`, `removeFromEnemyTarget`, `getFartestEnemy`, `getOppositeDirection`, `teleportTo`, `updateFacingDirection`, `faceCurrentDirection`, `calculateDamage`, `takeDamage`, `publishCast` e `triggerThresholdUntargetable`. A única mudança em `castAbility` é a substituição das emissões. Nenhum collider, timer, tween ou luz adicional.
- Mutação: retirar a liberação no `destroy` manteve 30 unidades reservadas quando o teste esperava 15 após `animationstop` e zero após `shutdown`. O código foi restaurado. A redução de preset revoga pares inteiros, com liberação independente ao fim normal.
- `pnpm atlas:fx` e `pnpm atlas:fx --check` passaram. `pnpm exec tsc --noEmit --pretty false` mantém os mesmos diagnósticos da referência (saídas idênticas).
- Vitest após revisão: 809 testes passaram em 87 arquivos (`fx-rig`, `game-fx`, `MordredRigCombatFlow`, `CreatureCombatFlow`, `GraphicsQualityController`, `Ionicspark` e `BattleEndCleanup`). O teste geral de recorte detectou o pico de opacidade cedo demais na primeira versão; a curva de saída agora atinge o pico durante a contração.
