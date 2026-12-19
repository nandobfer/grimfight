# GRI-151 · Death Eater, Cleric e Feral

Referência `ff3fcee1` à esquerda, versão nova à direita. Recortes 480 × 384 sem ampliação, uma amostra a cada quatro passos de 60 Hz. O cenário controla ações, deslocamento e mortes no Phaser para repetir a mesma sequência nas duas revisões. A revisão artística final fica para a prévia jogável.

| Arena | Combate | Medições |
| --- | --- | --- |
| Templo claro, Canvas | [Animação](canvas.webp) | [Eventos, amostras e tempos](canvas.json) |
| Masmorra escura, WebGL (SwiftShader) | [Animação](webgl.webp) | [Eventos, amostras e tempos](webgl.json) |

[Morte](death.webp) · [Intervalo](wait.webp) · [Retorno](return.webp) · [Ciclos de Feral](feral.webp)

Folhas de inspeção: caveira [1×](death-skull-1.png) e [4×](death-skull-4.png); Feral [1×](feral-threat-1.png) e [4×](feral-threat-4.png). Na primeira captura os olhos do marcador ficavam sob a barra de vida. A versão final os desloca para as laterais da cabeça. O centro permanece livre.

## Comparação

- Semente 151. A equipe inclui Arthas, Zairon, Melo, Jacrost, Nala, Helyna e Megumin; o inimigo é um esqueleto. `resetTraits()` calcula a composição. A cena alterna Alto, Econômico e Normal e acelera de 1× para 2×. A câmera é a mesma nos dois lados. O dano e a cura usam as rotinas reais, com controle de vida inicial e da IA. `preview-check.mjs` compara os eventos (normalizando a chave da caveira e separando a criação do marcador novo), os atributos, a geometria e o estado final de `Phaser.Math.RND`.
- Arthas morre no passo 4 em (352, 380). A caveira dura seis quadros a 15 FPS. No passo 64 chegam almas e escudo de 142,5; AD/AP passam de 40/50 para 70/87,5 e o alvo fica protegido. A segunda morte, no passo 128, não gera outra caveira. Melo e Jacrost recebem almas em (378, 484) e (506, 462) em ambas as mortes. `DeathEaterTrait.applyModifier`, `scheduleRoundCall`, `gainShield`, `revive`, `removeFromEnemyTarget`, `teleportTo` e `ClericTrait.applyModifier` mantêm a ordem e o código anteriores.
- Nala entra em ameaça nos passos 0, 58 e 130. A cura nos passos 40 e 104 remove o bônus. O corpo Arcade alterna entre 64 × 64 e 69,12 × 69,12 em ambas as versões. O descarte da rodada ocorre no passo 172. Nenhum dos sprites rastreados conserva a cena e `perRoundFx` termina vazio. Os testes de Helyna isolam a cura da transformação para manter a ameaça durante a ascensão e verificam a saída antes e depois do retorno à forma humana.
- `samples`: passo, atividade, escudo, elegibilidade como alvo, AD e AP de Arthas, vida máxima de Melo, AD de Jacrost, vida, X, escala, largura e altura Arcade de Nala, luzes da cena e sprites dos efeitos acompanhados. A contagem anterior exclui o `Graphics` antigo. `timings` mede `game.step` em ms, sem codificação das imagens. É uma execução controlada em navegador sem GPU física; os tempos variam com a carga da máquina.

### Helyna sob ameaça — revisão F1

Dimensões `body.width × body.height` em pixels após um passo de física no Chromium/Canvas. Para repetir, acrescente `geometry` depois de `canvas` no comando abaixo; use `before` na base e `after` nas duas revisões da migração. A conjuração na frente usa multiplicador de cura zero para separar a transformação da saída da ameaça.

| Fase | Base `ff3fcee1` | Primeira versão `44a8093a` | Correção |
| --- | --- | --- | --- |
| Humana | 64 × 64 | 64 × 64 | 64 × 64 |
| Humana ameaçada | 69,12 × 69,12 | 69,12 × 69,12 | 69,12 × 69,12 |
| Urso sob ameaça | 96 × 96 | 103,68 × 103,68 | 96 × 96 |
| Urso após a cura | 64 × 64 | 96 × 96 | 96 × 96 |
| Retorno à forma humana | 64 × 64 | 64 × 64 | 64 × 64 |

A transformação substitui a escala humana, inclusive a contribuição de Feral. O marcador acompanha a escala da forma ativa. Na base, a cura restaurava a escala humana com o urso ainda ativo. A correção preserva o tamanho do urso até o retorno, como previsto no plano.

### Relógio, invocação e custo observado

Após a comparação em Canvas, a cena executa três clipes adicionais com `setGameSpeed`. A caveira terminou em 24 passos a 1×, 12 a 2× e 15 na troca de 1× para 2× (400, 400 e 416,67 ms de combate, respectivamente). O teste pausa a cena por oito passos sem avanço dos dois sprites, descarta o loop diretamente e exige o retorno da contagem de listeners `postupdate` ao valor anterior. Na rodada seguinte, a morte do `skeleton_archer` de Zairon mostrou a caveira sem almas de Cleric; na reativação havia almas, escudo de 105 e proteção contra seleção.

| `game.step` em ms | Mediana antes → depois | p95 antes → depois |
| --- | ---: | ---: |
| Canvas | 0,5 → 0,5 | 1,6 → 1,5 |
| WebGL por software | 1,2 → 1,2 | 6,7 → 10,7 |

Esta amostra mostra aumento no p95 do WebGL. Não permite atribuir a variação ao efeito isolado nem estimar o custo em GPU física.

## Pré-carga e orçamento

| Textura | Antes (bytes RGBA) | Depois | Cargas antes → depois |
| --- | ---: | ---: | --- |
| Atlas do FX Rig, total | 64.475.132 | 65.167.316 | uma por chave |
| `fx-death-skull` (incluído no total) | 0 | 482.232 | 0 → 1 |
| `fx-feral-threat` (incluído no total) | 0 | 209.952 | 0 → 1 |
| `fx-soul-particles` (incluído no total) | inalterada | inalterada | 1 → 1 |
| `death_particles` (fora do total) | 3.686.400 | 0 | 1 → 0 |

O inventário isolado já excedia a referência de 30 MiB (61,49 → 62,15 MiB). Acréscimo bruto de 692.184 bytes; incluindo a retirada da folha RGBA 960 × 960, a pré-carga diminui **2.994.216 bytes**. São dimensões descompactadas, sem estimar sobrecarga do driver. O diff do inventário só acrescenta os dois rigs e atualiza o total.

Busca por `death_particles`, `particles/death_particles.png`, `death_skull`, `x_fx` e `Xfx` em fontes, debug, testes, scripts e inventários: os únicos consumidores eram `DeathSkullFx` e a própria classe `Xfx`, sem chamadas ou importadores. Removidos `src/game/fx/Xfx.ts`, `public/assets/particles/death_particles.png` e a carga do `Preloader`. Referências de capturas históricas foram preservadas. `blood.png` continua atendendo `ParticleBurstPool.smokeBurst`. `FxContracts.test.ts` verifica a carga única, a segunda passagem com cache e a correspondência com os quadros dos atlas.

## Reprodução

1. Com o script desta revisão, sirva primeiro a referência e depois a versão nova em `pnpm dev-nolog --host 127.0.0.1 --port 17151 --strictPort`, uma de cada vez. Instale o Playwright em uma pasta temporária com `pnpm --dir /tmp/opencode/pw151 add playwright@1.65.1` e crie a subpasta `out` gravável pelo contêiner.
2. Na pasta desta revisão, execute o comando abaixo com `LABEL=before` para a referência e `LABEL=after` para a versão nova, uma vez com `MODE=canvas` e outra com `MODE=webgl`.

```sh
docker run --rm --network host -i -v /tmp/opencode/pw151:/pw -w /pw mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - "$LABEL" "$MODE" < docs/evidence/gri-151/combat-check.mjs
```

3. Execute `pnpm exec node docs/evidence/gri-151/preview-check.mjs /tmp/opencode/pw151/out`. Para as folhas, execute `pnpm atlas:fx --only death-skull --sheet docs/evidence/gri-151` e repita com `feral-threat`. Para atualizar o inventário, use `pnpm atlas:fx` sem filtro e depois `pnpm atlas:fx --check`.
4. Na prévia jogável, posicione Arthas na frente com Zairon vivo e Melo e Jacrost separados atrás. Observe a primeira e a segunda morte, a invocação de Zairon e os receptores das almas. Adicione Nala e Helyna com cura, alterne dano e recuperação e confira a forma de urso antes e depois de perder o marcador. Repita com Megumin e efeitos de escudo em velocidade acelerada, encerrando a rodada com Feral ativo.
