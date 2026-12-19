# Silvia · Correntes da Matriarca (GRI-142)

Base: `965b717e` (origin/main). Revisão comparada: implementação da GRI-142 nesta branch, com as cinco páginas registradas em `silviaVisuals`. O roteiro confere a existência da textura do gancho antes de iniciar a simulação.

## Arena

À esquerda a versão anterior, à direita o FX Rig. Cada painel é um recorte de 400 × 360 pixels em 1×. Os WebP mostram um quadro a cada dois passos, com 50 ms por quadro para facilitar a inspeção. A simulação usa velocidade normal, 60 passos/s.

![Proteção de Megumin e reconjuração](protect-low.webp)

| Cenário | Captura |
| --- | --- |
| Saída, perseguição, engate, puxão | [Mãos](phase-1.png) · [Elos](phase-11.png) · [Contato](phase-13.png) · [Retração](phase-15.png) |
| Canvas, Econômico, sem luz dinâmica | [Cima](protect-low.webp) · [Direita, curta distância](near-low.webp) · [Esquerda](left-low.webp) · [Baixo](down-low.webp) |
| Mudança de posição e perda do alvo | [Em movimento](moving-low.webp) · [Morte em voo](lost-low.webp) |
| Duas Silvias e Megumin | [Canvas](simultaneous-low.webp) · [WebGL Normal](simultaneous-normal.webp) |
| Comparação entre presets da **nova** versão | [Normal à esquerda, Alto à direita](simultaneous-high.webp) |

O par segue as curvas originais, inclusive onde elas se cruzam. O elo vazado e o elo de perfil alternam ao longo do caminho. A quantidade diminui durante o puxão. As pontas ficam no centro das zonas circulares originais, de diâmetro 18 no mundo; os sprites usam a resolução do atlas e pivô central. As zonas permanecem independentes dos recortes. Aliados, invocações e inimigos fora da seleção podem atravessar a curva. O segundo lançamento é da trait Sorcerer, inclusive quando o primeiro alvo foi eliminado.

## Reprodução

1. Em cópias separadas da base e desta revisão, instalar com `pnpm install --frozen-lockfile` e servir com `pnpm dev-nolog --host 127.0.0.1 --port 17443` (base) e `--port 17442` (nova).
2. Copiar [combat.mjs](combat.mjs) para um diretório externo com `playwright@1.65.1` e Chromium disponíveis. Usamos a imagem `mcr.microsoft.com/playwright:v1.65.1-noble`, rede do host, IPC do host e o diretório externo como diretório de trabalho. Executar `node combat.mjs before low` e `node combat.mjs after low` dentro da imagem. Repetir para `normal` e executar `node combat.mjs after high`. O Canvas desabilita WebGL. Os demais usam SwiftShader.
3. Na revisão nova executar `pnpm exec node docs/evidence/gri-142/compare.mjs /caminho/das/capturas low`. Repetir com `normal` e `high`. [compare.mjs](compare.mjs) exige igualdade dos registros de acerto e das amostras de combate antes de montar os WebP. As folhas de autoria podem ser geradas com `pnpm atlas:fx --check --sheet /tmp/opencode/silvia`.

Na Masmorra, o roteiro coloca Silvia, outra Silvia e Megumin em (300,490), (485,490) e (395,490). Posiciona os dois primeiros esqueletos em (360,245) e (505,235); o terceiro parte de (395,250). Megumin começa ferida. As variações de posição estão em `combat.mjs`. A IA das unidades fica suspensa para isolar a habilidade. O teste acelera o preenchimento de mana por `regenMana`, fixa variação de dano e crítico e inicializa `Phaser.Math.RND` com `142` antes da sequência. O motor continua processando colisões, animações, temporizadores, traços e tweens.

## Resultados

- [Econômico](low.json), [Normal](normal.json) e [Alto](high.json): `hits` guarda cenário, passo, índices de atacante e alvo, dano enviado e vida perdida. Os índices seguem a ordem da composição acima. Os passos vão de 0 a 51. O índice 52 agrupa chamadas entre janelas; `null` indica ataque de preparação antes do primeiro passo. `finalPosition` contém x/y dos dois primeiros esqueletos no passo 51.
- Proteção: impacto no passo 26, perda de 96,1875 e número 96 nas duas imagens. Alvo próximo: passo 7. Alvo móvel: passo 24. O inimigo eliminado no passo 13 perde as duas correntes naquele passo. Na simultaneidade as duas Silvias acertam nos passos 26 e 27. As comparações conferem a canalização e o alvo da primeira Silvia, as posições dos dois esqueletos e os registros de dano de todos os combatentes.
- No descarte direto em WebGL com outra conjuração em voo, a base falhou em `Zone.removeFromDisplayList` e deixou três objetos no grupo. A revisão nova libera as zonas pelo `onRoundDispose` antes de `Group.clear`. O contador final de `perRoundFx` foi zero. Os testes verificam à parte a destruição dos sprites gerenciados pelo `Lifetime`, a restauração de movimento e a remoção das colisões e listeners.
- Pico no cenário simultâneo em Canvas: 157 peças visíveis de Silvia, incluindo sobreposição dos lançamentos. Mediana de `game.step` nas sete janelas em Canvas: 0,7 ms antes e 1,1 ms depois. A medição exclui a codificação dos PNG. É uma amostra de simulação controlada em servidor compartilhado; não mede FPS em hardware do jogador. Não há luz, tween ou emissor por elo. A composição reaproveita os sprites e os buffers durante a conjuração.

## Verificação

`pnpm atlas:fx --check` passou. As suítes `__tests__/fx-rig`, `__tests__/game-fx`, `__tests__/game-creatures/Silvia`, `__tests__/creature-rig/SilviaRig.test.ts` e `__tests__/game-scene/GameSceneContracts.test.ts` passaram: 916 testes em 105 arquivos. `pnpm exec tsc --noEmit --pretty false` ainda apresenta os mesmos diagnósticos da revisão base, comparados linha a linha.

Em cópia descartável, cada mutação produziu falha na suíte correspondente: zerar a curvatura, escalar o elo pelo comprimento, usar `Phaser.Math.RND.pick`, destruir as correntes no início do puxão, duplicar `onHit`, registrar colisão contra o time inteiro e retirar a interrupção por morte do alvo. As mutações foram revertidas. A aprovação artística na prévia fica com o responsável pela revisão.

## Texturas e contratos

| Atlas `silvia-chain-…` | Bytes RGBA | Pré-cargas |
| --- | ---: | ---: |
| source | 129.200 | 1 |
| link | 6.384 | 1 |
| hook | 84.224 | 1 |
| contact | 379.320 | 1 |
| pulse | 88.160 | 1 |

O [inventário](../gri-107/inventory.json) passou de 40.998.204 para 41.685.492 bytes (+687.288, cerca de 0,66 MiB). A base já ultrapassava globalmente a referência de 30 MiB dos atlas de fogo. Nenhum atlas anterior mudou. Nenhuma remoção: a versão anterior usava `Graphics`. A busca pelas chaves de partículas ainda no `Preloader` confirmou consumidores de `blood` em `Creature` e `ParticleBurstPool`, `death_particles` em `SoulParticles`, `Xfx` e `DeathSkullFx`, `deathbolt` em `Deathbolt` e `explosive_pumpkin` em `ExplosivePumpkinFx`.

`SilviaChains.ts` mantém as fórmulas, `getSilviaChainPoint` e `getSilviaPullDestination`. `getSilviaCastTarget`, `getLowestHealthThreatenedAlly`, `getClosestEnemyTargeting` e `getFarthestEnemy` continuam selecionando o alvo. `hitTarget` resolve dano sombrio e `onHit` uma única vez. `pullTargetToFront` conserva o deslocamento e a provocação. A apresentação acompanha os dois progressos e não consome sorteios de combate.
