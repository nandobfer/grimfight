# GRI-107 · FX Rig no tabuleiro

Referência `b6e6a51b` à esquerda; FX Rig à direita. Abra os WebP no navegador em 100%. O recorte do combate usa um pixel de imagem por pixel do canvas.

![Voo, contato, explosões simultâneas e dissipação](combat.webp)

[Emenda do voo em câmera lenta](loop.webp) · [Corpo Arcade em verde](bounds.webp) · [Tochas e orbes](orbs.webp)

## Prévia jogável

Com `pnpm dev-nolog`, inicie **Nova Masmorra**. No primeiro andar, use o debug para colocar duas Megumins na parte inferior e quatro esqueletos na superior, dois próximos e os outros separados. Inicie a rodada. Confira a leitura do voo, do contato e da primeira conjuração em tamanho real. Para repetir exatamente as posições e manter os alvos vivos, use o roteiro automatizado abaixo. A aprovação artística final cabe à revisão da prévia.

## Reprodução e escopo

Linux, Chromium 159 headless, Canvas sem WebGL, viewport 1152×768, canvas 768×768, DPR 1, frequência estimada 60 Hz, preset normal, velocidade 1×. O script de evidência precisa de Playwright e Chromium, externos ao jogo. Sirva Vite na porta 7318 para a referência e 7317 para a implementação. Em ambiente de captura com Playwright 1.65.1, monte o diretório destas evidências em `/out` e execute pelo stdin a partir de `/pw` (pasta gravável com Playwright resolvível):

```sh
pnpm exec node --input-type=module - before < /out/combat-check.mjs
pnpm exec node --input-type=module - after < /out/combat-check.mjs
pnpm exec node --input-type=module - before probes < /out/combat-check.mjs
pnpm exec node --input-type=module - after probes < /out/combat-check.mjs
```

Na raiz do projeto rode `pnpm exec node docs/evidence/gri-107/preview-check.mjs <diretório-correspondente-a-/pw>`. O comparador exige igualdade dos acertos e da trajetória amostrada, verifica os probes e gera os WebP. As capturas intermediárias ficam fora do repositório.

- Repita o par `before`/`after` trocando `probes` por `edge`, depois `canvas` e `webgl`, uma execução por vez, antes de rodar o comparador.
- `edge-*.json`: dois inimigos cruzam a borda por velocidade Arcade a partir de 0,5 px fora. Com deltas de 20, 1000/60 e 25 ms, o primeiro perde vida nas atualizações 30, 35 e 24 respectivamente, com FireHit e ambas as camadas do número visíveis. O segundo entra na atualização seguinte sem dano. Posições, perdas e feedback coincidem. A janela consome nove intervalos de 1000/15 ms por subtração como o Phaser; 600 ms é a duração nominal.
- `performance-*.json`: Normal, 1×, Canvas sem luz e WebGL via ANGLE/SwiftShader. Após preparação e 120 quadros de aquecimento, duas janelas de 120 quadros. O callback do Phaser recebe 1000/60 ms de simulação por quadro; o monitor lê `rawDelta` real. Megumins em (280,530) e (480,530), alvos em y=290 e secundários deslocados (−42,−39). Uma maga em `combat`, duas em `burst`; ataques nos quadros 4 e 26 e conjuração no 46. O registro por identidade inclui a conjuração automática. O comparador exige igualdade de quadro, textura e posição de cada evento.
- `combat-*.json`: rodada controlada separada com a mesma composição, relógio avançado a 60 passos/s, sorteios reproduzíveis e alvos móveis. Chama `landAttack()` e `castAbility()` para sincronizar as duas versões. Duas Megumins em (300,565) e (500,530), inimigos em (300,210), (251,195), (440,236), (480,242). Captura o voo vertical por passo e, a cada `takeDamage`, exige perda de vida, texto novo visível nas duas camadas e FireHit novo visível no alvo. Os oito acertos coincidiram, incluindo dois diretos e um secundário no passo 67. Os overlaps da primeira explosão estavam presentes após os passos 68–102 nas duas versões. A dissipação adicional não reabre a janela.
- `probes-*.json`: oito ângulos, velocidade após atração do Robilton, colisão com parede, interceptação por escudo do Edno sem dano, 18 consultas de overlap com zona de 1 px (lados, cantos e centro), quatro tochas, cinco orbes e zero sprites dos pilotos após reset. A rotação após atração acompanha o novo vetor (400,150). A posição dos orbes é sorteada; comparam-se escala, origem e rotação inicial. Para observar o loop, o corpo do projétil fica parado e o recorte mostra a passagem pelo quadro 48. No pico da Explosion o teste de máscara mede a frente opaca nos quatro eixos do corpo; brilho, onda e faíscas podem ultrapassá-lo.

## Coleta com GPU física

O roteiro fixa o passo Arcade em 60 Hz desde o aquecimento, zerando o tempo residual da preparação. A estimativa da frequência de tela e o `rawDelta` do monitor continuam livres. Assim, inclusive a 75 Hz, os disparos percorrem a mesma distância por passo que na referência. O comparador exige física a 60 Hz nas duas janelas.

Na máquina com GPU, sirva as duas versões nas portas indicadas acima. Use o mesmo monitor e navegador, com a janela visível, sem outras cargas pesadas. Na raiz do worktree, com Playwright e seu Chromium instalados em `/pw`, rode em sequência:

```sh
export GRI_OUTPUT="$PWD/docs/evidence/gri-107"
pnpm --dir /pw exec node --input-type=module - before hardware < "$GRI_OUTPUT/combat-check.mjs"
pnpm --dir /pw exec node --input-type=module - after hardware < "$GRI_OUTPUT/combat-check.mjs"
pnpm exec node docs/evidence/gri-107/preview-check.mjs --hardware
```

`hardware` abre o Chromium com janela por padrão, sem forçar SwiftShader. `GRI_HEADLESS=1` permite testar um host sem janela. A captura exige WebGL acelerado no Chromium e identificação do renderizador no canvas do jogo. Os arquivos `performance-hardware-{before,after}.json` ficam separados dos controles por software. O comparador exige os mesmos eventos, GPU, ambiente, preset Normal e picos de luzes e imprime FPS, média, P95 e P99 para combate e pico. Repita o par com a ordem invertida, arquivando os JSON anteriores para avaliar a variação.

**Pendente neste servidor:** sem dispositivo gráfico exposto (`/dev/dri`, NVIDIA ou DXG), sem controladora de vídeo PCI e sem sessão gráfica. A tentativa com Chromium 159 em `hardware` retornou `Hardware WebGL unavailable: disabled_off` antes da carga do jogo. Não há amostra física válida para avaliar 60 FPS aqui.

## Medições

| Janela | Fireball / FireHit / Explosion criados | Picos por tipo base → rig | Pico conjunto | Luzes Canvas / WebGL |
| --- | --- | --- | ---: | --- |
| Combate | 2 / 4 / 1 | 2 / 4 / 1 → 2 / 3 / 1 | 5 | 0 / 5 |
| Pico | 4 / 10 / 3 | 4 / 10 / 3 → 4 / 8 / 3 | 13 | 0 / 6 |

A duração menor do FireHit reduz a simultaneidade desse efeito. Segunda coleta, tempos em ms. O monitor não estimou a frequência de tela no WebGL.

| Modo e janela | Versão | FPS | Média | P95 | P99 | CPU lógica / física / render | Perdidos |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Canvas combate | base | 51,43 | 19,44 | 33,3 | 99,9 | 0,21 / 0,07 / 0,53 | 8 |
| Canvas combate | rig | 51,80 | 19,30 | 33,4 | 66,7 | 0,20 / 0,07 / 0,52 | 8 |
| Canvas pico | base | 29,03 | 34,44 | 116,6 | 216,7 | 0,42 / 0,21 / 0,78 | 37 |
| Canvas pico | rig | 55,82 | 17,92 | 16,8 | 50,0 | 0,24 / 0,10 / 0,56 | 4 |
| WebGL combate | base | 4,65 | 214,85 | 400,0 | 583,3 | 0,35 / 0,17 / 1,56 | — |
| WebGL combate | rig | 2,96 | 338,04 | 799,9 | 1283,3 | 0,38 / 0,18 / 1,23 | — |
| WebGL pico | base | 3,06 | 327,21 | 766,7 | 1183,2 | 0,89 / 0,24 / 1,64 | — |
| WebGL pico | rig | 2,17 | 460,40 | 1016,6 | 1200,0 | 0,93 / 0,62 / 2,48 | — |

Servidor compartilhado, sem isolamento de CPU (kernel descartou `cpuset`). Na primeira coleta, com os mesmos eventos, o pico Canvas foi 54,55 → 52,95 FPS e o WebGL 2,54 → 1,45 FPS. O rig ficou mais lento em SwiftShader nas duas coletas. A variação entre execuções impede atribuir a diferença só ao rig. A meta de 60 FPS continua pendente em máquina estável com GPU física.

| Indicador | Referência | FX Rig |
| --- | ---: | ---: |
| RGBA estimado, todas as texturas (bytes) | 157.543.900 | 156.385.328 |
| RGBA dos três pilotos (bytes) | 4.488.816 | 3.330.228 |
| PNG + JSON dos pilotos, sem compressão HTTP (bytes) | 885.817 | 687.600 |

Com a tocha, 5.885.044 bytes RGBA, abaixo de 30 MiB. [Inventário por página](inventory.json). Em `combat-after.json`, o navegador pede seis arquivos do rig e apenas o par da tocha no diretório legado.
