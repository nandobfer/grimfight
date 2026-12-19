# GRI-145 · Gravidade de Robilton

Base da branch: `fda22552989dbfa6bb6932671a6e2a543eecc28f`. Esquerda: `main` em `5cc7035c9184173e71698923c2139ff7ebcaaad2` na coleta final. Direita: GRI-145 sobre `fda22552`. A `main` avançou durante o trabalho: o diff de jogo acrescenta FX de Silvia e Rokmora e seus registros, sem mudanças em Robilton. A identificação da referência foi corrigida pelo reflog após a coleta. O orçamento compara exclusivamente a base da branch com a migração. Recorte de 480 × 384 por versão, em pixels do jogo, a cada quatro passos de 60 Hz.

- [Canvas, templo claro sem luz dinâmica](canvas.webp) · [WebGL, masmorra escura](webgl.webp)
- [Impacto, disco e contração em câmera lenta](collapse.webp) · [Interrupção](interruptions.webp) · [Corpos Arcade em verde](bodies.webp)
- [Dados Canvas](canvas.json) · [Dados WebGL](webgl.json) · [Mudanças adicionais de velocidade e pausa](speed.json)

## Reprodução

1. Em duas árvores com dependências instaladas por `pnpm install --frozen-lockfile`, iniciar `pnpm dev-nolog --port 17145 --strictPort` na base e `pnpm dev-nolog --port 17146 --strictPort` nesta revisão.
2. Preparar dois diretórios temporários absolutos `RUNNER` e `OUT`. Instalar o cliente no primeiro com `pnpm --dir "$RUNNER" add playwright@1.65.1`. A partir desta revisão, executar:

```sh
capture() {
  docker run --rm -i --network host -v "$RUNNER:/runner" -v "$OUT:/out" -w /runner \
    mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - "$@" < docs/evidence/gri-145/combat-check.mjs
}
capture before canvas
capture after canvas
capture after canvas speed
capture before webgl
capture after webgl
pnpm exec node docs/evidence/gri-145/preview-check.mjs "$OUT"
```

O cenário usa a cena Game, dois Robiltons com velocidades de ataque distintas, quatro esqueletos e Megumin. A vida foi elevada e a regeneração acelerada para repetir conjurações. Só os Robiltons tomam decisões automaticamente. Um esqueleto recebe velocidade lateral; o ataque e a habilidade de Megumin são chamados no passo seguinte à primeira detonação do Robilton central. O teste fixa a taxa Arcade, o relógio e a sequência aleatória (145). O jogo simula todos os passos e desenha uma vez a cada quatro. Não se mede a cadência do monitor.

## Interpretação

- `events`: passo, índice da vítima, valor enviado, tipo, origem e vida perdida. `casts`: passo, conjurador, mana antes, máximo, mana depois e velocidade de ataque. `motion`: passo, vetores `[x,y,vx,vy]` das zonas e projéteis, depois quatro tuplas `[x,y,marcas do primeiro Robilton]`. `samples` inclui as travas de conjuração, posições e contagem dos sprites da família. `bursts` registra o primeiro quadro e o descarte de cada impacto. O identificador da coleta fica em `id`.
- O comparador exige igualdade de dano, conjurações, RNG final, posições, marcas e velocidades até `idle`. No Canvas foram 28 eventos e 324 passos em combate. Os impactos ficaram visíveis por 20 passos a 1× e dez a 2×, dentro de um passo do clipe. `speed.json` usa `setManualGameSpeed`, pausa e retoma a cena durante a sequência.
- Duas diferenças intencionais: a morte durante a carga libera `casting` imediatamente (na base o tween continuava); o quadro de ataque tardio em `idle` deixou de criar uma zona e um desenho após o descarte. A nova execução termina com zero sprites de Robilton ainda ligados à cena e `perRoundFx` vazio.
- No Canvas, mediana/p95 de `game.step` nos passos desenhados: 1,0/10,1 ms na base e 1,1/49,9 ms na migração. Pico amostrado de 21 sprites de FX da família. As capturas foram concorrentes em servidor compartilhado; as caudas incluem disputa de CPU e não demonstram 60 FPS sustentados. `summary` guarda as medidas por execução; a contagem exclui Graphics da base.
- Em tamanho real, a ponta acompanha a zona, as marcas contornam os alvos, o clarão cobre a área de dano e o centro escuro permanece entre os braços violetas. Dois vórtices sobrepostos e o fogo de Megumin deixam as barras visíveis. Os números se sobrepõem quando os esqueletos convergem.

## Contratos e custo

`landAttack` e `launchGravityArrow` mantêm o alvo original; `addGravityOrb` e `consumeGravityOrbs` mantêm o sorteio inicial e o consumo por alvo. `getCastTarget`, `castAbility`, `playCastingAnimation`, `channelNeutronStar` e `releaseNeutronStar` continuam comandando a carga e o disparo. `detonateNeutronStar` aplica os danos antes da apresentação. `createBlackHole` controla `pullEnemiesToBlackHole` e `pullProjectilesToBlackHole` mesmo com o sprite destruído. O raio desenhado não limita a força. Nenhuma fórmula foi alterada.

No WebGL por software (SwiftShader), a mediana/p95 mudou de 10,3/91,8 ms para 5,6/68 ms. O pico amostrado foi de 21 sprites. As duas comparações passaram em `preview-check.mjs`.

A matriz da GRI-145 passou com 1.083 testes em 116 arquivos. `pnpm exec tsc --noEmit` reportou os mesmos 36 diagnósticos da `main` (símbolos sem uso e `@mui/types` ausente). Sete mutações isoladas quebraram os testes: limitar a atração, aumentar a hitbox, adiar a detonação, manter a marca consumida, sortear na criação do orbe, condicionar a força ao sprite e manter `postupdate` após limpeza.

`pnpm atlas:fx` e `pnpm atlas:fx --check` geraram e conferiram o [inventário](../gri-107/inventory.json). Total RGBA: 48.805.120 → 51.903.008 bytes (+3.097.888). O catálogo completo já excedia a referência de 30 MiB da família de fogo. Nenhum atlas anterior mudou. `FxContracts` cobre uma carga por textura em cena fria e zero com a textura residente.

Após integrar `main` (`5cc7035c`), o inventário preservou os atlas de Silvia e Rokmora: 108 páginas, somando 53.383.356 bytes RGBA. A regeneração não alterou nenhum PNG ou JSON de atlas já versionado em qualquer dos lados.

| Atlas `robilton-` | Bytes RGBA |
|---|---:|
| gravity-arrow | 141232 |
| gravity-orb | 57408 |
| neutron-core | 204304 |
| accretion-ring | 173472 |
| neutron-trail | 104176 |
| neutron-explosion | 1017328 |
| black-hole | 501264 |
| gravity-spiral | 898704 |

Nenhum arquivo removido. A busca pelas quatro chaves avulsas do `Preloader` encontrou consumidores: `blood` em `Creature` e `ParticleBurstPool`, `death_particles` em `Xfx`, `SoulParticles` e `DeathSkullFx`, `deathbolt` em `Deathbolt`, `explosive_pumpkin` em `ExplosivePumpkinFx`.
