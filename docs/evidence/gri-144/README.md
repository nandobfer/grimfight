# GRI-144 — Círculo das Estrelas

Referência `965b717e` à esquerda e migração à direita, em escala de jogo. Capturas de Chromium com Phaser, física Arcade e as classes reais. A simulação fixa posições e chama os golpes em passos definidos para reproduzir as fronteiras. O teste `RokmoraRigAtlas` verifica separadamente o impacto nas duas animações corporais.

![Ciclo](cycle.webp)

[Três fases em ampliação 4×](figures-4x.png)

[Arqueiro](archer.webp) · [Transição com disparos](transition.webp) · [Dragão](dragon.webp) · [Cálice](chalice.webp) · [Efeitos simultâneos](combined.webp) · [Descarte durante preparação](cleanup.webp) · [Canvas](canvas.webp) · [WebGL](webgl.webp)

## Resultados

- [Canvas](canvas.json) e [WebGL](webgl.json): 23 eventos em cada execução, mesmos passos e valores de dano, escudo e cura. Tolerância de 1e-8 px só nas coordenadas de lançamento. Cada passo da simulação representa 1/60 s. Lançamentos nos passos 41, 167 e 191; dano sagrado nos passos 59, 185 e 209. A preparação do último atravessa a mudança para Dragão. Escudo nos passos 224, 280 e 325. Nos passos 419 e 479 cada um dos três aliados recebe a mesma parcela, inclusive o mais distante.
- `flights` contém passo, centro visual e raio físico. O roteiro compara o centro com `body.center` em cada passo com estrela ativa, tolerância 0,001 px. Pico de 15 sprites ativos da família (inclui ocultos reutilizáveis); a referência usava Graphics. Pico de luzes da cena: zero em Canvas e três em WebGL nas duas revisões. Nenhuma onda ou estrela em voo após o fim da rodada. O ciclo em preparação permanece visível.
- A inspeção em escala de jogo motivou deslocar a figura para a esquerda dentro da órbita, liberando espaço para o rosto e o nível. A leitura artística final cabe à revisão da prévia.

## Revisão 1 — testes com a cena real

- **F1:** os pixels do próprio atlas dão cor aos halos. No Canvas sem luz, a estrela em preparação tem anel violeta até o disparo. Veja [a saída da órbita em 1×](archer.webp) e [as paletas em 4×](figures-4x.png). O teste de rasterização compara os canais ponderados pelo alfa e a cobertura adicional do anel.
- **F2:** em uma batalha separada, o [teste de navegador](../../../__tests__/game-fx/Rokmora.browser.mjs) troca o alvo após o ataque e posiciona outro esqueleto no trajeto. O Arcade detectou a passagem pelo segundo corpo. Desde a soltura, o alvo original perdeu 530 de vida, o outro perdeu zero. Houve um `onHit`, `HolyHit` na posição do alvo e descarte da Zone e do sprite.
- **F3:** o relógio avança em passos de 20 ms. A onda chegou a 120 ms (quadro 1, raio 54,32 px), permaneceu igual por 900 ms de pausa e passou para 320 ms em 100 ms a 2× (quadro 4, raio 118,27 px). Antes da correção, o quadro ainda era 3: o Phaser atualiza o progresso do tween pai depois do callback do valor.
- **F4:** de volta a 1×, `finishRound()` interrompeu a onda real aos 380 ms (quadro 5, raio 133,16 px). Após mais 40 passos não houve avanço, sprite, tween ativo nem ouvintes residuais de morte, destruição, encerramento da cena ou mudança de estado.

Para repetir os testes F2–F4, use o comando Docker abaixo com `LABEL=checks` e `MODE=canvas` na revisão atual. O roteiro falha se qualquer asserção falhar e grava as medições em `$OUT/checks-canvas.json`. Esse cenário é independente da comparação do ciclo completo.

## Revisão 2 — regressões na execução padrão do Vitest

`pnpm test RokmoraStarArcade RokmoraCombatFlow` executa os cenários em Node, sem servidor ou navegador. Os sprites de apresentação usam os doubles da arena de testes.

- `RokmoraStarArcade` usa `World`, `Factory` e `Zone` do Phaser. O Arcade move a estrela e dispara o contato registrado pela habilidade. O teste mede a vida dos dois inimigos, verifica o `HolyHit` e o `onHit` único e interrompe a apresentação em uma das duas trajetórias.
- `RokmoraCombatFlow` usa `headlessStep`, `pause`, `resume` e `TweenManager` do Phaser. A cena altera a velocidade e encerra a rodada por `finishRound()` com a onda em expansão. O teste acompanha quadro e raio, confere a remoção do contador e dos ouvintes e avança mais 40 passos para detectar atualizações tardias.
- Controles temporários: desativar o impacto manteve a vida do alvo intacta e falhou nas duas trajetórias; fixar os tweens em 1× produziu o quadro 3 em vez do 4; omitir a remoção do ouvinte de morte falhou na conferência após `finishRound()`. As três alterações foram revertidas.

## Controles negativos

Em uma execução temporária conjunta, dez casos falharam. As asserções detectaram o deslocamento do círculo, o deslocamento do primeiro ponto de cada conexão, uma chamada extra a `weightedPick`, o overlap contra o time inteiro e o listener residual de `postupdate`. As cinco mutações foram revertidas.

## Orçamento e pré-carga

O inventário da base soma 40.998.204 bytes RGBA (39,10 MiB); o final soma 41.791.264 (39,86 MiB). Aumento de 793.060 bytes, incluindo 66.528 bytes nesta revisão. O total global já excedia 30 MiB. Nenhum atlas de outra família mudou. `FxContracts` verifica uma carga por textura para `fx-rokmora-archer`, `-dragon`, `-chalice`, `-star`, `-star-flight`, `-chalice-wave` e as variantes novas `-star-dragon`, `-star-chalice` e `-star-charge`, e nenhuma recarga se residente. `pnpm atlas:fx --check` confirmou atlas e inventário; 902 testes passaram em 106 arquivos.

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
