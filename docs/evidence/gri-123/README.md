# GRI-123 · SoulKnife de Freud

Referência `31d60d73` à esquerda; atlas à direita. Recortes em pixels do canvas original, sem redimensionamento. Chromium do Playwright 1.65.1 em Linux, viewport 1152 × 768, Canvas sem WebGL e WebGL via SwiftShader.

| Situação | Comparação animada |
| --- | --- |
| Ataque distante, desde a preparação | [Canvas](canvas-normal.webp) · [WebGL](webgl-normal.webp) |
| Crítico com Mente Afiada | [Canvas](canvas-critical.webp) |
| Inimigo entra em alcance corpo a corpo durante outro disparo | [Mente Ágil](canvas-near.webp) |
| Dois Freuds, Megumin e Laherce | [Canvas](canvas-mixed.webp) · [WebGL](webgl-mixed.webp) |
| Alto, velocidade 2× | [Disparo acelerado](canvas-fast.webp) |
| Oito direções, contato destacado em verde | [Corpo Arcade](canvas-bounds.webp) |
| Ciclo com velocidade zerada para inspeção | [Câmera lenta](canvas-loop.webp) |
| Contato de parede induzido por `onHitWall` | [Repouso e fade](canvas-wall.webp) |

Folhas do exportador: [1×](soul-knife-1.png) e [4×](soul-knife-4.png). A ponta clara e o fio se distinguem sobre o piso escuro sem luz dinâmica. No cruzamento em WebGL, a sobreposição das duas luzes clareia o núcleo por alguns quadros. A intensidade e o orçamento seguem o legado.

## Método e resultados

Cena Game com unidades posicionadas pelo roteiro, IA de deslocamento suspensa, crítico controlado e multiplicador de variação de dano fixado em 1. O primeiro ataque usa `startAttack`; disparos adicionais usam `landAttack` para controlar o instante. Passos de 1/60 s, Econômico nos primeiros tiros, Normal no combate misto, Alto no trecho acelerado e nas sondagens finais. Canvas continua sem luzes dinâmicas. A reprodução amostra a cada um ou dois passos em Canvas e a cada oito em WebGL. O contato de parede foi chamado em posição fixa para observar a transição inteira. A interceptação pela Edno usa o escudo real.

`preview-check.mjs` compara os dados brutos antes de arredondar e gravar os [valores comuns](measurements.json). Em cada renderizador, coincidiram 398 amostras de posição, rotação e corpo (tolerância 1e-9), oito lançamentos direcionados e os mesmos alvos, passos de contato, danos, escudo e contagens de recursos. O primeiro passo mediu diâmetro 0,2, meia largura 0 e topo em (x, y − 8). O marcador verde amplia a posição para facilitar a leitura. A sonda de 1 × 1 acertou no centro e a ±0,49 px, falhou a ±0,51 px. Após a limpeza restaram zero projéteis e zero lâminas na cena.

- `paths`: passo, x/y do sprite, x/y do corpo, largura, altura, meia largura, rotação em radianos. `edges`: sondagens de cima para baixo.
- `shots`: passo, atacante e alvo (índices em `units`). `hits`: passo, alvo, origem, crítico e dano retornado, incluindo Sniper. `gained`: escudo após o primeiro crítico. O ataque comum aplicou 15; o crítico aplicou 30 e mais 30 de Mente Afiada, com 30 de escudo neste cenário.
- `resources`: passo, membros de `projectiles`, lâminas na cena, colisores ativos do mundo, luzes totais e ouvintes de `update`. `old` e `requests`: requisições das duas armas antes e depois.

Preservados `Freud.landAttack`, `handleGameState`, `tryMindAgileRetarget`, callback de acerto, `Projectile.fire`, `fireAtAngle`, `handleOverlap`, `onHitWall`, `stickInWall`, `ProjectileLifecycle` e `Game.disposeRoundResources`. O rig de Freud e os atlas anteriores permaneceram intactos. `arrow.webp` saiu do preload e dos assets; o atlas físico `fx-arrow` continua carregado uma vez. O inventário com tocha passou de 24.519.500 para 24.758.428 bytes RGBA, abaixo de 30 MiB. O WebP aposentado ocupava mais 819.200 bytes decodificados fora desse inventário.

## Verificação

`pnpm atlas:fx --check` aprovado. A matriz do plano passou com 321 testes em 43 arquivos, mais oito de `ProjectileContracts`. Onze mutações temporárias na transformação do Vitest provocaram falhas: deslocamento, diâmetro, espelhamento, rotação fixa, dano condicionado à animação, dano extra duplicado, escudo duplicado, luz retida, timer retido, sorteio de gameplay e carregamento do WebP. A execução final usou os módulos originais, sem injeção.

## Reprodução

Use a versão atual dos dois roteiros para ambas as revisões. Sirva uma revisão por vez com `pnpm dev-nolog --host 127.0.0.1 --port 17423 --strictPort` na respectiva raiz. Em outro terminal, execute a partir da raiz da GRI-123. Troque `before` por `after` ao mudar o servidor para a versão nova. O diretório temporário deve conter a instalação local do Playwright (incluindo os destinos dos links de `node_modules`).

```bash
PW=$(mktemp -d /tmp/opencode/knife.XXXXXX)
pnpm --dir "$PW" add --ignore-workspace playwright@1.65.1
revision=before
for mode in canvas webgl; do
  docker run --rm --network host -i -v "$PW:/pw" -w /pw mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - "$revision" "$mode" < docs/evidence/gri-123/combat-check.mjs
done
```

Com os quatro arquivos no mesmo `$PW`, execute `pnpm exec node docs/evidence/gri-123/preview-check.mjs "$PW"`. O comparador exige a imagem antiga na referência e o PNG/JSON de cada atlas uma única vez na versão nova. Refaça as folhas com `pnpm atlas:fx --only soul-knife --sheet docs/evidence/gri-123` e confira o catálogo com `pnpm atlas:fx --check`.
