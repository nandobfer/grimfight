# GRI-152 — passivas em combate

Referência `ff3fcee1` de `origin/main`, contra a mesma cena com os dois atlas. Nos WebP animados, o desenho anterior fica à esquerda e o atlas à direita. Recorte de 420 × 360 por lado, sem redimensionamento. Simulação de 60 Hz, amostras a cada dois passos e pausa no fim da repetição.

| Cena | Canvas, Templo Celestial | WebGL, Masmorra |
| --- | --- | --- |
| Mana de Lizwan | [Explosão](canvas-mana.webp) | [Explosão](webgl-mana.webp) |
| Impacto de Laherce | [Cone](canvas-cone.webp) | [Cone](webgl-cone.webp) |
| Mesmo ataque completa a mana | [Sobreposição](canvas-both.webp) | [Sobreposição](webgl-both.webp) |
| Barras no pico da sobreposição | [HUD](canvas-hud.webp) | [HUD](webgl-hud.webp) |
| Dois portadores, troca para 2× | [Dois cones](canvas-double.webp) | [Dois cones](webgl-double.webp) |
| Bônus letal no início da preparação | [Captura](canvas-final.webp) | [Captura](webgl-final.webp) |
| Flecha letal e rotações | [Sequência](canvas-angles.webp) | [Sequência](webgl-angles.webp) |
| Setor inclinado | [Geometria](canvas-geometry-0.webp) | [Geometria](webgl-geometry-0.webp) |
| Setor horizontal e círculo | [Geometria](canvas-geometry-1.webp) | [Geometria](webgl-geometry-1.webp) |

O traço branco marca a consulta do cone, o ciano marca o raio do Ludens. Verde indica centro atingido pela Hydra, vermelho indica centro fora dela. O esqueleto no extremo direito recebe apenas o Ludens. A espessura de um contorno ou o tamanho do corpo podem tocar uma unidade cujo centro ficou fora. O teste de pixels tolera 1,5 px lógicos de antialiasing. O teste do combate usa os limites originais. A opacidade máxima no núcleo e a média na silhueta são avaliadas depois de compor as camadas. A primeira versão encobria em média 71% da silhueta na sobreposição; o limite de 62% motivou a redução do preenchimento e da largura dos fios laterais.

## Comparação de combate

[Canvas](canvas.json) e [WebGL](webgl.json): cada dano registra passo, índice da vítima, origem, tipo, crítico, perda, vida e chamadas acumuladas de `Math.random`. Os eventos de conjuração registram passo, portador, `cast` e mana observada. A semente do Phaser também é fixada. Os índices 0 e 1 são Lizwan e Laherce; as vítimas começam no índice 2. Os passos 0, 35 e 87 são de Lizwan; 61 e 140 de Laherce; em 113 atacam Laherce e depois Lizwan. `counts` registra sprites ativos de mana e cone por captura; o desenho anterior era `Graphics` e portanto não entra no contador. O pico é de dois sprites e o descarte deixa zero. A tolerância temporal é de uma amostra (33,3 ms). WebGL começa em Normal, muda para Alto durante o golpe duplo e termina em Econômico. Canvas usa Econômico sem luz dinâmica.

As comparações isolam a apresentação: IA e deslocamento automático suspensos, alvos e relógio controlados. O caso comparativo chama o contato do ataque e o último bônus diretamente. A execução `angles` dispara a flecha real, espera o contato Arcade, verifica a morte pelo ataque básico e testa o descarte entre rotações. Em combate manual, equipe Lizwan com os dois itens, mantenha um inimigo envenenado até o ataque completar a mana e observe a borda da onda atrás dele. Para o golpe final, equipe Laherce com Hydra e use uma vítima que sobreviva ao ataque por menos do que o bônus.

Preservados: `LudensTempest.applyModifier`, `TitanicHydra.applyModifier`, `TitanicHydraCone` e `contains`, `isWithinRange`, `Creature.gainMana/regenMana/startCastingAbility/publishCast/calculateDamage`, `CreatureCombat.onHit/takeDamage`, `CreatureGroup.getChildren` e `Game.onHitFx`. Os testes também interrompem a reprodução imediatamente e variam FPS e recorte sem mudar o resultado.

As duas execuções coincidiram nos 31 eventos por renderizador e nas chamadas de `Math.random` (1.998 em Canvas, 2.046 em WebGL). A captura `hud` reposiciona explicitamente as barras de `CreatureHud` depois do teleporte, pois o cenário congelou a atualização das unidades. `ProgressBar` fica acima dos dois sprites. O reset com os dois ativos deixou zero sprites dos artefatos. Em testes temporários, tornar os pixels opacos, deslocar o pivô, mover o alvo de fronteira e inverter a sequência registrada, ou tratar o golpe final como um golpe comum provocaram falhas nas verificações. As mutações foram retiradas.

## Texturas

| Página | Dimensões | Bytes RGBA | Pré-carga inicial / residente |
| --- | ---: | ---: | ---: |
| `fx-ludens-tempest` | 390 × 1360 | 2.121.600 | 1 / 0 |
| `fx-titanic-hydra` | 412 × 234 | 385.632 | 1 / 0 |

Inventário global: 64.475.132 → 66.982.364 bytes (+2.507.232, 2,39 MiB). O conjunto global já ultrapassava 30 MiB; os dez atlas de `fireVisuals` continuam em 11.440.224 bytes. Nenhum outro PNG ou JSON de atlas mudou. `Preloader` delega ao registro. As duas passivas não tinham arquivos próprios de partículas. As buscas pelas chaves e caminhos das imagens avulsas encontraram `blood.png` no material de fumaça de `ParticleBurstPool` e `death_particles.png` em `DeathSkullFx` e `Xfx`. Nenhum arquivo legado removido. Ícones preservados.

## Reprodução

Execute `pnpm dev-nolog --port 18152 --strictPort` com a revisão correspondente a cada captura. Guarde o script desta versão separado da árvore de referência. No exemplo, `$OUT` é um diretório temporário absoluto com `playwright@1.65.1` instalado via `pnpm --dir "$OUT" add playwright@1.65.1`. Execute o comando Docker com `REV=before` na base e depois com `REV=after`, `REV=angles` e `REV=hud` nesta revisão. Execute os outros comandos uma vez ao final.

```sh
docker run --rm -i --network host --shm-size=1g -v "$OUT:/out" -w /out mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - "$REV" < docs/evidence/gri-152/combat-check.mjs
pnpm exec node docs/evidence/gri-152/preview-check.mjs "$OUT"
pnpm atlas:fx --check
pnpm test __tests__/fx-rig __tests__/game-fx __tests__/game-items CombatSpeedParity BattleEndCleanup --maxWorkers=3 --testTimeout=60000
```
