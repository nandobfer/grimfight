# GRI-176 · Treinamento da Aventura

## Indicador de alcance · versão 2

Capturas da prévia local em Chromium/Canvas. Os vídeos da seção seguinte documentam a versão anterior ao anel.

| Captura | Observação |
| --- | --- |
| [Maximus](alcance-maximus.webp) | Escudo no quadro 4, 7330 ms de combate, 545 de vida no HUD. O traço dourado externo marca o alcance do ataque básico. |
| [Laherce](alcance-laherce.webp) | Rajada com dez flechas, 11831 ms, 285 de vida no HUD. O círculo continua abaixo da mira e dos inimigos. |
| [Megumin](alcance-megumin.webp) | Explosão no quadro 5, 330 de vida no HUD. O anel permanece centrado na heroína. |
| [Cobertura](alcance-cobertura.jpg) | Perfil Econômico, 1366 × 768. A parede inferior oculta o trecho sobreposto do círculo de Laherce. |

As três capturas de habilidades são de 1920 × 1080. `Adventure.browser` compara o traço com `calculateAttackRange()` no `postupdate`, inclusive durante mudança de escala e alcance, deslocamento, teleporte e redimensionamento. Verifica também pausa, retomada, resultados, descarte e reinício. `AdventureRules` cobre o limite inclusivo do alcance e um ponto imediatamente além dele.

Nesta rodada passaram 175 testes (`game-adventure PilotsCombatFlow BattleEndCleanup SceneRestartListeners`), os três roteiros de `Adventure.browser` e o retorno à Torre. Seis mutações temporárias nas respostas do Vite foram detectadas: raio fixo, escala duplicada, centro deslocado, sincronização antes da física, dependência de alvo e omissão da destruição no reinício. Com a sincronização antecipada, o teste registrou o anel em (480, 800) e o herói em (483, 800) no mesmo quadro.

## Gravações

| Vídeo | O que observar |
| --- | --- |
| [Entrada](entrada.mp4) | Jogar, Aventura, portraits e seleção dos pilotos. |
| [Maximus](maximus.mp4) | Primeiro contato, recuo, nova aquisição e escudo. |
| [Laherce](laherce.mp4) | Flecha, rajada, mudança de alvo e cobertura. |
| [Megumin](megumin.mp4) | Bola de fogo e explosão no grupo. |
| [Reinício](reinicio.mp4) | Pausa, derrota, nova tentativa, vitória e troca. |
| [Torre](torre.mp4) | Limites da sala, redimensionamento, retorno e combate na Catedral Congelada. |

Chromium com Canvas no Vite. As quatro primeiras capturas usam 1920 × 1080. As demais usam 1366 × 768, com mudança de janela durante o teste. A gravação inclui o tempo de carregamento e pausas para inspecionar o quadro do efeito. A execução em software com captura de vídeo não mede a fluidez de uma GPU de desktop.

## Reprodução

Na raiz, com Chromium do Playwright instalado, iniciar `pnpm dev-nolog --port 6193`. Se a porta for diferente, definir `PREVIEW_URL`. Em outro terminal:

```sh
pnpm test game-adventure PilotsCombatFlow MagicShieldCombatFlow CreatureAnimationSharing ArrowArcade FirePilotLifecycle CombatSpeedSceneFlow BattleEndCleanup SceneRestartListeners RunSceneFlows RunPersistence game-movement TargetDistance PlayerTeam EnemyTeam BoardPlacement GraphicsQualityUi PerformanceMonitorUi SoakTwoTabs TweenClockResync GameSceneContracts ArenaComposition ProjectileLifecycle --maxWorkers 2
ADVENTURE_SHOTS=/tmp/combate pnpm exec node --test __tests__/game-adventure/Adventure.browser.test.cjs
ADVENTURE_SHOTS=/tmp/efeitos pnpm exec node --test __tests__/game-adventure/AdventureEvidence.browser.test.cjs
ADVENTURE_SHOTS=/tmp/torre pnpm exec node --test __tests__/game-adventure/AdventureTower.browser.test.cjs
pnpm exec node --test __tests__/ui/MainMenu.browser.test.cjs
```

`Adventure.browser` usa entradas reais e reposiciona as unidades entre cenários. Para testar os dois finais, reduz a vida do piloto e depois a dos inimigos na nova tentativa; o golpe final passa pelo combate real. `AdventureEvidence` percorre a sala pelo teclado. `AdventureTower` fotografa os dados da partida ampliada, monitora as operações no armazenamento, reinicia com cada herói, compara a partida restaurada e exige uma nova escrita de progresso após lutar.

## Medições

Os arquivos de cada piloto registram `time` em ms de combate e `step` em ms acumulados de física. `impact` marca o callback do rig, inclusive quando o golpe falha. `contact` registra a pose do tiro e da vítima dentro de `onHit`, antes da destruição. `damage` registra vida e `[x, y, alfa, escala]` do texto. As leituras são amostras desta execução, sujeitas a crítico, variação de dano e cadência dos quadros.

- [Maximus](Maximus.json): início 4170,70 ms, impacto 4812,34 e fim 5145,65. Vida do primeiro esqueleto de 150 para 96,47. Na gravação Full HD, escudo de 138,75 e avanço dos quadros 1 → 3 → 4.
- [Laherce](Laherce.json): início 1615,65 ms, soltura 2213,96, contato 2398,95 e fim 2583,94. No passo de 2366,67 ms a flecha estava ativa e visível em (778, 800), corpo em (778, 792), alfa 1, escala 0,5. Vida de 150 para 111,59.
- [Megumin](Megumin.json): soltura em 3757,44 ms, contato em 3839,11 no passo de 3783,33 ms. Fireball ativa e visível em (720,87; 803,20), corpo em (720,50; 802,39), alfa e escala 1. O ataque reduziu a vida de 150 para 124,35 e a explosão consumiu a barra cheia. Na gravação Full HD, em uma partida separada, Explosion iniciou em 5758,64 ms, em (1202,51; 767,37), contra o grupo.
- Mouse imóvel em (900, 400) após resize: a projeção da Aventura e `camera.getWorldPoint` coincidiram em (785,45; 349,09), com erro abaixo de uma unidade. Herói no limite superior esquerdo em (129, 141).

Vitest: 570 testes passaram, incluindo 31 da Aventura; `CrowdEvidence` ficou pulado. Os sete casos do menu, os três ciclos de combate e o teste Torre → Aventura → Continuar passaram. As quatro gravações Full HD foram verificadas por cenário, repetindo Laherce após ajustar a espera para o corpo inteiro ultrapassar a borda da parede.

A suíte de regras cobre `movement`, `unit`, `velocity`, `cameraView`, `project`, `freeSpawn`, `obstructed`, `clearLine`, `selectTarget`, `flightPosition` e o ciclo de comandos. A suíte de combate exercita os kits, os callbacks do rig e o bloqueio de tiros que cruzam uma parede entre passos de física.

Oito alterações temporárias injetadas individualmente na transformação do Vitest produziram falhas: diagonal sem normalização, projeção sem deslocamento, remoção da cobertura, remoção da estabilidade, zerar o acumulador ao girar, duplicar o impacto, gastar mana sem autorização e perseguir automaticamente o alvo. Os testes voltaram a passar sem as alterações.
