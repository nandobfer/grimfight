# GRI-144 — Círculo das Estrelas

Referência `965b717e` à esquerda e migração à direita, em escala de jogo. Capturas de Chromium com Phaser, física Arcade e as classes reais. A simulação fixa posições e chama os golpes em passos definidos para reproduzir as fronteiras. O teste `RokmoraRigAtlas` verifica separadamente o impacto nas duas animações corporais.

![Ciclo](cycle.webp)

[Três fases em ampliação 4×](figures-4x.png)

[Arqueiro](archer.webp) · [Transição com disparos](transition.webp) · [Dragão](dragon.webp) · [Cálice](chalice.webp) · [Efeitos simultâneos](combined.webp) · [Descarte durante preparação](cleanup.webp) · [Canvas](canvas.webp) · [WebGL](webgl.webp)

## Resultados

- [Canvas](canvas.json) e [WebGL](webgl.json): 23 eventos em cada execução, mesmos passos e valores de dano, escudo e cura. Tolerância de 1e-8 px só nas coordenadas de lançamento. Cada passo da simulação representa 1/60 s. Lançamentos nos passos 41, 167 e 191; dano sagrado nos passos 59, 185 e 209. A preparação do último atravessa a mudança para Dragão. Escudo nos passos 224, 280 e 325. Nos passos 419 e 479 cada um dos três aliados recebe a mesma parcela, inclusive o mais distante.
- `flights` contém passo, centro visual e raio físico. O roteiro compara o centro com `body.center` em cada passo com estrela ativa, tolerância 0,001 px. Pico de 15 sprites ativos da família (inclui ocultos reutilizáveis); a referência usava Graphics. Pico de luzes da cena: zero em Canvas e três em WebGL nas duas revisões. Nenhuma onda ou estrela em voo após o fim da rodada. O ciclo em preparação permanece visível.
- A inspeção em escala de jogo motivou deslocar a figura para a esquerda dentro da órbita, liberando espaço para o rosto e o nível. A leitura artística final cabe à revisão da prévia.

## Controles negativos

Em uma execução temporária conjunta, dez casos falharam. As asserções detectaram o deslocamento do círculo, o deslocamento do primeiro ponto de cada conexão, uma chamada extra a `weightedPick`, o overlap contra o time inteiro e o listener residual de `postupdate`. As cinco mutações foram revertidas.

## Orçamento e pré-carga

O inventário da base atual soma 40.998.204 bytes RGBA (39,10 MiB); o final soma 41.724.736 (39,79 MiB). Aumento de 726.532 bytes. O total global já excedia 30 MiB. Nenhum atlas anterior mudou. `FxContracts` verifica uma carga por textura para `fx-rokmora-archer`, `-dragon`, `-chalice`, `-star`, `-star-flight` e `-chalice-wave`, e nenhuma recarga se residente.

Auditoria de `Preloader.loadParticles` pelas chaves e caminhos em `src/game`: `blood` é usado por `Creature` e `ParticleBurstPool`; `death_particles` por `DeathSkullFx` e `SoulParticles`; `deathbolt` por `Deathbolt`; `explosive_pumpkin` por `ExplosivePumpkinFx`. `parry` é gerado localmente. Rokmora usava desenho procedural. Nenhum arquivo removido.

## Reprodução

Em cada revisão, servir `pnpm dev-nolog --host 127.0.0.1 --port 18144 --strictPort`. Usar a cópia dos scripts desta entrega nas duas execuções. Preparar uma pasta externa gravável em `$OUT` com `pnpm --dir "$OUT" add playwright@1.65.1`. Definir `LABEL=before` na base e `LABEL=after` na revisão atual. Executar para `MODE=canvas` e `MODE=webgl`:

```sh
docker run --rm -i --network host -v "$OUT:/out" -w /out mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - "$LABEL" "$MODE" < docs/evidence/gri-144/combat-check.mjs
```

Na revisão atual, depois de ambas as capturas por modo:

```sh
pnpm exec node docs/evidence/gri-144/compare.mjs "$OUT" "$MODE"
pnpm atlas:fx --sheet "$OUT/sheets"
pnpm atlas:fx --check
pnpm test __tests__/fx-rig __tests__/game-fx RokmoraRigAtlas RokmoraConstellations CombatSpeedParity BattleEndCleanup --maxWorkers=2 --testTimeout=30000
```
