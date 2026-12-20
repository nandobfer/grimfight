# GRI-177 · Dark Dungeon

## Geração v1

`Dungeon.test.ts` percorre 1.000 configurações por escala (seeds 0 a 998 e 4294967295; andares alternados de 1 a 11). A assinatura considera entrada, chefe e conjunto de conexões. As verificações incluem desvio que reencontra a rota, chefe isolado com o portão fechado, aproximação dos dois lados, reconstrução da malha a partir das paredes físicas e passagem de uma caixa de 64 × 64. A contingência é exercitada com zero tentativas aleatórias.

| Escala | Assinaturas distintas | Distância mín.–máx. em lajes | Média |
|---|---:|---:|---:|
| Pequena | 954 | 60–81 | 68,215 |
| Média | 1000 | 96–132 | 108,911 |
| Grande | 1000 | 144–192 | 164,192 |

## Travessia

Chromium, Canvas, 1366 × 768, Maximus, andar 1, seed 42. O roteiro `Dungeon.browser.test.cjs` usa WASD, congela os adversários para isolar a navegação e passa pelos centros das salas. No primeiro acesso tenta um clique distante, aproxima-se, abre por clique e alterna com E. Atravessa o portão, reaplica 42 e depois aplica 43. O teste compara as células e exige todas as portas fechadas a cada reinício.

| Vídeo | Planta inicial → nova | Mínimo em lajes | Mínimo a 180 px/s | Roteiro até abrir o portão (física / parede) | Quadros |
|---|---|---:|---:|---:|---:|
| [Pequena](pequena.mp4) | [42](Pequena-planta.jpg) → [43](Pequena-outra.jpg) | 63 | 22,4 s | 32,68 / 34,92 s | 746 |
| [Média](media.mp4) | [42](Média-planta.jpg) → [43](Média-outra.jpg) | 112 | 39,8 s | 51,78 / 55,52 s | 1324 |
| [Grande](grande.mp4) | [42](Grande-planta.jpg) → [43](Grande-outra.jpg) | 168 | 59,7 s | 84,62 / 87,82 s | 1526 |

Os mínimos são estimativas sobre a malha ortogonal. Os tempos medidos incluem ajustes de direção, abertura das portas e capturas. A gravação em navegador sem GPU, em paralelo com outras suítes, registrou médias de 21,4, 23,8 e 17,4 quadros por segundo, respectivamente. Esses ensaios não comprovam 60 FPS em hardware de jogo. Os MP4 são versões compactadas; alguns removem quadros repetidos. Use a tabela para os tempos originais.

O pico medido após cada atualização foi de 16 regiões por escala. Cada uma mantém duas texturas de 512 × 512 (32 MiB RGBA no total das 16, sem contar cópias do navegador ou buffers transitórios). A página adicional tem 782 × 1816, 5.680.448 bytes RGBA. Os 16 hashes SHA-256 dos PNG e JSON de arena originais coincidiram antes e depois de `pnpm atlas:arenas`. `pnpm atlas:arenas --check` e `pnpm previews:arenas --check` passaram, incluindo as 24 miniaturas.

## Combate e persistência

[Maximus](maximus.mp4), [Laherce](laherce.mp4) e [Megumin](megumin.mp4) em 1920 × 1080. `AdventureEvidence.browser.test.cjs` posiciona os oponentes na sala ampla e enche a mana após o primeiro ataque para registrar as habilidades. [Derrota, reinício e movimentação após a última eliminação](continuidade.mp4): `Adventure.browser.test.cjs` deixa os quatro adversários com um ponto de vida na segunda tentativa, registra o projétil em voo na eliminação e verifica o deslocamento para a esquerda. [Retorno à Torre](torre.mp4): `AdventureTower.browser.test.cjs` verifica os dados persistidos e a ausência de escritas durante a exploração, retoma a run e joga a rodada seguinte.

Relógio do Arcade em ms, seed 42, escala média, encontros posicionados pelo teste de combate:

| Ataque | Soltura | Primeiro passo (centro físico) | Contato e vida do alvo |
|---|---:|---|---|
| [Maximus](Maximus.json) | 5283,33 | Corpo a corpo | 5283,33 · 150 → 125,71 |
| [Laherce](Laherce.json) | 3100,00 | 3116,67 (4082,33; 1176) | 3250,00 · 150 → 109,08 |
| [Megumin](Megumin.json) | 4416,67 | 4433,33 (4089,28; 1183,66) | 4466,67 · 150 → 135,29 |

`Adventure.browser.test.cjs` zera a mana de Megumin no início da medição do ataque básico para evitar que Explosion elimine o alvo antes do impacto. No contato, o centro físico da flecha estava em (4157,33; 1176) e o da bola de fogo em (4109,23; 1185,08). Os tiros de controle contra a porta fechada mostraram impacto em (1792; 320) nos dois casos.

### Porta e cobertura

[Vídeo em Canvas](cobertura.mp4) · [Destaque em Canvas](hover.jpg) · [Destaque em WebGL](hover-webgl.jpg) · [Colisões no inspetor](colisoes.jpg) · [Clique distante](Pequena-longe.jpg) · [Portão](Pequena-portao.jpg).

`DungeonCoverage.browser.test.cjs` posiciona um esqueleto atrás da porta e congela os inimigos. Três flechas instrumentadas, uma central e duas inclinadas, saem contra a porta fechada. No primeiro passo em Canvas estavam em (1718,20; 310,51), (1718,33; 312) e (1718,20; 313,49). Todas foram interceptadas, sem dano. Após E, o ataque automático acertou o esqueleto e a heroína atravessou nos dois sentidos. O teste também salta para a sala do chefe pelo inspetor.

## Reprodução

`pnpm test game-adventure game-arena PilotsCombatFlow ProjectileLifecycle BattleEndCleanup SceneRestartListeners RunPersistence --maxWorkers 2`: 538 testes em 29 arquivos. No Chromium passaram as três travessias, os três ciclos de combate, as quatro capturas Full HD, o retorno à Torre, os sete cenários do menu e o teste de cobertura no perfil Econômico em Canvas e WebGL. A execução WebGL usou SwiftShader sem gravação para completar a verificação após o limite inicial de tempo. Para repetir, use `WEBGL=1` no roteiro `DungeonCoverage.browser.test.cjs`.

`pnpm exec tsc --noEmit` aponta declarações sem uso (TS6133) em arquivos fora da alteração. Com `--noUnusedLocals false --noUnusedParameters false` a verificação de tipos passa.

Inicie `pnpm dev-nolog --port 6193 --strictPort`. Aponte `PREVIEW_URL` para `http://localhost:6193`. Para gravar novamente, use `ADVENTURE_SHOTS` em diretórios separados por suíte, pois as capturas dos pilotos usam os mesmos nomes. Execute com `pnpm exec node --test` seguido do caminho do roteiro em `__tests__/game-adventure/`. Para a regressão de entrada use `__tests__/ui/MainMenu.browser.test.cjs`.
