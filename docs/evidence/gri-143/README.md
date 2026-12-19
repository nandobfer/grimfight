# GRI-143 · Arcane Communion

Compare `965b717e` à esquerda com a migração à direita. Cada metade mostra 480 × 384 pixels do canvas em 1×. Siga as pontas dos cristais azuis até o glifo e as lanças brancas até o esqueleto.

| Ambiente | Comparação animada | Dados de combate |
| --- | --- | --- |
| Templo Celestial, Canvas sem luz dinâmica | [Antes e depois](canvas.webp) | [Medições](canvas.json) |
| Masmorra, WebGL via SwiftShader | [Antes e depois](webgl.webp) | [Medições](webgl.json) |

## Roteiro

[Troca de vítima, morte de aliado e saída de alcance em câmera lenta](interruptions.webp) · passos 104 a 164.

Na prévia, monte uma equipe com Dranho e Megumin, posicione Dranho ao alcance de dois inimigos e comece o combate. Confira a convergência durante a explosão e o contato do feixe quando a vítima muda. Repita com Dranho sozinho e alterne os níveis gráficos. No Econômico ficam glifo, feixe, pulso e receptor. As trilhas dos aliados reaparecem no Normal e no Alto. Ao voltar à preparação, confira que não há fios nem peças flutuantes.

No cenário automatizado a cena roda em `fighting`, com passo controlado de 1/60 s e seed 143. Apenas Dranho executa sua IA normal. Os demais participantes mantêm a UI e seguem comandos do cenário. O ataque e a explosão da Megumin são acionados para conferir sobreposição. Os alvos têm vida ampliada para sobreviver ao ensaio.

| Passo | Ação |
| ---: | --- |
| 0 | Dranho sozinho, Alto |
| 36 | Entram cinco aliados; Iago e a vítima começam a se mover |
| 86 | Fireball e Explosion; a bola atinge o alvo durante o canal |
| 112 | Troca direta para o segundo esqueleto |
| 132 | Morte de Iago |
| 144 / 160 | Saída de alcance e retorno |
| 168 / 184 | Econômico e Normal |
| 200 | Velocidade manual dobrada |
| 220 / 228 | Morte de Dranho e descarte da rodada |

Cada JSON traz as execuções `before` e `after`. `events` registra passo, índice da vítima, dano entregue, tipo, origem e vida perdida; `samples` registra passo, canal ativo, índice da vítima, x/y de Dranho, x do aliado, x da primeira vítima, x/y da segunda, sprites visíveis de Dranho e total acumulado de sprites do canal. A cada quatro passos é salvo um quadro. O receptor é verificado em todos os passos. O comparador exige os mesmos eventos, posições, estado do canal e estado final do RNG do Phaser.

`timings` mede `game.step` em ms nos passos 60–111 com equipe cheia. `summary` inclui mediana e p95. A medição exclui a cópia da captura e não aguarda apresentação na GPU. Chromium headless em servidor compartilhado com renderização por software limita a comparação de desempenho com um desktop. O pico passou de dois gráficos para dois gráficos e 27 sprites. Nenhum sprite foi alocado durante a janela estabilizada. A troca de vítima encerra o conjunto anterior. O script exige zero sprites vinculados à cena e zero objetos no grupo de FX após o descarte.

| Ambiente | Mediana antes → depois | p95 antes → depois |
| --- | ---: | ---: |
| Canvas | 1,8 → 2,7 ms | 58,7 → 53,6 ms |
| WebGL | 8,4 → 7,5 ms | 71,4 → 63,7 ms |

Os dois ambientes repetiram os quatro pulsos de Dranho nos passos 38, 77, 198 e 218, com a mesma perda de vida por alvo. Os dois eventos da Megumin também coincidiram. Os picos de tempo nas duas versões impedem concluir que a execução mantém 60 FPS neste servidor.

## Texturas

| Chave | Pré-cargas (fria / residente) | RGBA, bytes |
| --- | ---: | ---: |
| `fx-dranho-ally-flow` | 1 / 0 | 65.160 |
| `fx-dranho-arcane-core` | 1 / 0 | 479.960 |
| `fx-dranho-arcane-mote` | 1 / 0 | 21.904 |
| `fx-dranho-beam-pulse` | 1 / 0 | 160.016 |
| `fx-dranho-beam-receiver` | 1 / 0 | 169.740 |

O [inventário](../gri-107/inventory.json) passou de 40.998.204 para 41.894.984 bytes (+896.780). O catálogo já superava a antiga referência de 30 MiB. Nenhum atlas anterior mudou. A implementação substituída desenhava primitivas. Nenhum arquivo removido: os PNGs avulsos do `Preloader` ainda têm consumidores (`blood` em `Creature` e `ParticleBurstPool`, `death_particles` em `DeathSkullFx`, `deathbolt` em `Deathbolt`, `explosive_pumpkin` em `ExplosivePumpkinFx`). `parry` é uma textura gerada em memória, fora do catálogo. `FxContracts.test.ts` confere a carga centralizada.

## Reprodução automatizada

Em duas cópias com dependências instaladas via `pnpm install --frozen-lockfile`, execute `pnpm dev-nolog --port 17144 --strictPort` na base e `pnpm dev-nolog --port 17143 --strictPort` nesta versão. Em Linux, a partir da versão nova:

```sh
out=$(mktemp -d)
pnpm --dir "$out" add playwright@1.65.1
for mode in canvas webgl; do
    for revision in before after; do
        docker run --rm -i --network host -v "$out:/out" -w /out \
            mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - "$revision" "$mode" \
            < docs/evidence/gri-143/combat-check.mjs
    done
done
pnpm exec node docs/evidence/gri-143/preview-check.mjs "$out"
pnpm atlas:fx --check
pnpm test __tests__/fx-rig __tests__/game-fx __tests__/game-creatures/Dranho \
    __tests__/game-systems/CombatSpeedParity.test.ts __tests__/game-systems/GraphicsQuality.test.ts \
    __tests__/game-systems/GraphicsQualityController.test.ts __tests__/game-scene/BattleEndCleanup.test.ts \
    __tests__/game-scene/GameSceneContracts.test.ts --maxWorkers=3 --testTimeout=60000
```

Em cópia temporária, cada mutação foi revertida após o teste. `DranhoArcaneChannelLifecycle` falhou ao inverter a progressão dos cristais, prender o receptor ao lançador, congelar o destino da curva, consumir `Phaser.Math.RND`, ocultar sprites sem destruí-los e deixar `postupdate` inscrito. `DranhoCombatFlow` falhou ao limitar a média de AP aos cinco primeiros aliados e ao trocar a cadência pelo período do atlas. A verificação TypeScript global apresentou os mesmos 36 diagnósticos na base e nesta versão (declarações sem uso e resolução de `@mui/types`).
