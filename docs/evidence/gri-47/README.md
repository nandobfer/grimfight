# GRI-47 — Mordred no atlas do rig 2D

O jogo carrega `characters/mordred-rig.{png,json}` e o avatar usa `portraits/mordred-rig.webp`,
exportado da pose frontal do mesmo rig (recorte de 36 px em `14,9`). O PNG LPC e o portrait
antigo continuam disponíveis para a reversão pelo menu de debug. O save continua identificando o
personagem como `mordred`.

## Prévia

- [`/preview/creature-mordred` a 1×](preview-mordred-1x.png): LPC à esquerda e atlas à direita.
  O LPC não tem casting; o atlas tem o loop nas quatro direções, sem alterar o Shadow Step.
- [Quadro de impacto](preview-mordred-impact.png): a estocada acerta em 5/8 e o corte em 5/6 em
  ambos os visuais. O arco branco marca o corte; o rastro estreito marca a estocada. De costas
  (coluna up), os dois efeitos passam acima do capuz e ao lado dele, em vez de ficarem escondidos
  atrás da silhueta.
- `/preview/creature-pilotos`: [1×](preview-pilotos-1x.png) e [2×](preview-pilotos-2x.png),
  com Dranho, Iago, Mordred e Zombie lado a lado.

## Combate e reversão

- [Shadow Step em combate](battle-shadow-step.png): Mordred no alto, à direita do Zombie. No
  [relatório de combate](battle-check.json), ele atingiu o alvo mais distante, virou em direção a
  ele e passou da profundidade da linha 3 para a da linha 2 no mesmo passo. O teste Vitest também
  confirma a fumaça na origem e no destino.
- [Arena com dois Mordreds](battle-pilots.png): unidades com atlas e spritesheets convivem.
  As cópias de Mordred usam a mesma textura e as mesmas vinte definições de animação.
- O menu de debug troca o sprite [para o LPC](reversal-legacy.png) e [de volta para o atlas](reversal-atlas.png).
  As chaves do save e a run restaurada foram iguais antes e depois de cada troca.

## Inventário

Dados de exportação: [`../gri-36/inventory.json`](../gri-36/inventory.json).

| Medida | LPC | Atlas |
| --- | ---: | ---: |
| Página de textura | 832 × 3456 | 418 × 469 |
| Memória RGBA | 11.232 KiB | 765,8 KiB (−93,2%) |
| Arquivos da animação | 288.107 bytes | 253.573 bytes (−12,0%; PNG + JSON) |
| Quadros reproduzidos | 100 | 136 |
| Quadros nomeados / regiões de textura únicas | — | 116 / 108 |
| Mediana de carga (7 amostras por visual) | 612,5 ms | 529,1 ms |

As medidas de carga, combate e reversão foram feitas na primeira versão do atlas (página 735 × 259);
a revisão mudou só a arte dos efeitos de costas e a altura das pernas nos ataques.

O atlas fica abaixo do orçamento de ~300 KB. A medida de memória é uma estimativa da página
descomprimida, sem contar buffers do navegador ou custo de renderização. A carga foi medida em
Chromium headless, com Vite local e URLs sem reaproveitamento de cache: todas as 14 amostras
terminaram com o visual pronto. O [relatório bruto](load-and-cost-check.json) inclui a tentativa
de medir custo por quadro, que ficou abaixo do mínimo de amostras e não permite comparar FPS.

## Portrait

[Comparação nos tamanhos da interface](mordred-portrait-sizes.png): primeira linha com o retrato
LPC, segunda com o export do rig. Colunas de 64, 48, 35, 30 e 20 px, e o recorte circular de 48 px.
No histórico do jogo, o menu alternou entre [o avatar do rig](atlas-history.png) e
[o avatar LPC](legacy-history.png), com Iago e Rodolfo como controles. O
[relatório](portraits-check.json) confirma que os avatares carregaram e que Mordred voltou ao
portrait do rig na segunda troca.

## Revisão (rodada 1)

- Remover a entrada de Mordred de `RIG_ATLAS_MIGRATIONS` (reversão definitiva) carrega o catálogo
  com a sheet LPC e o portrait antigo (`migratedCreatureVisualIfListed`).
- Pousar na primeira linha do tabuleiro (linha 0) atualiza a profundidade na hora.
- O Shadow Step vira a animação em curso (caminhada ou golpe) para o alvo no mesmo quadro, antes
  do dano; um golpe em andamento mantém velocidade, impacto único e fim.
- Os efeitos de costas ficaram visíveis (ver o quadro de impacto acima).
- A descida da pelve nos ataques não empurra mais as solas abaixo da linha dos pés: na linha 56 do
  atlas, o quadro de preparação do corte (up/down) volta a ter a mesma cobertura do idle.

Cada correção tem teste que fica vermelho quando ela é desfeita.

## Revisão (rodada 2)

- Virar o golpe no Shadow Step preserva o relógio de quadro do Phaser (tempo já passado no quadro),
  também quando a virada acontece dentro do `animationupdate` do impacto. Com o `AnimationState`
  real do Phaser, o impacto e o fim do golpe virado caem no mesmo tempo de jogo do golpe sem
  teleporte, com o cast antes do impacto e dentro dele.

## Reprodução

```sh
pnpm atlas:creatures --sheet /tmp/opencode/mordred
pnpm atlas:creatures --check
pnpm test
```

Para repetir a verificação em Chromium, execute [`run-in-docker.sh`](run-in-docker.sh) conforme
o comando no cabeçalho. A medição em desktop com GPU física, critério 7 da GRI-36, continua em aberto;
Chromium headless usa SwiftShader. O teste de custo por quadro é opcional (`GF_MEASURE_COST=1`).
