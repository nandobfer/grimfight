# GRI-53: Zairon no atlas do rig 2D

O atlas mantém o cabelo e a barba escuros, os olhos azuis, a túnica roxa de um ombro só e o punhal das linhas de ataque LPC. O primeiro ataque concentra a magia em uma mão; o segundo usa as duas. A canalização acende uma aura violeta. O sprite e o retrato legados continuam disponíveis para a reversão.

## Prévia e combate

Capturas do Vite em Chromium headless com WebGL (SwiftShader):

- [`/preview/creature-zairon` a 1×](preview-zairon-1x.webp), [a 2×](preview-zairon-2x.webp) e [alinhado no impacto](preview-zairon-impact.webp): 16 animações LPC e 20 do atlas. Nos dois visuais, o impacto cai no quadro 5 de 8 do primeiro ataque e no quadro 5 de 6 do segundo. O LPC aparece como “Sem animação” em `casting`. Pausa, passo a passo e realinhamento exercitados em Phaser.
- [`/preview/creature-pilotos`](preview-pilotos-1x.webp): 80 animações, com Zairon ao lado de Dranho, Iago e Zombie.
- [Combate misto e Arise](battle-arise.webp): Zairon e outros personagens com atlas e legado contra Zombie, esqueletos e Slime. Cada ataque controlado de Zairon acertou uma vez no impacto. A invocação controlada foi criada no ponto solicitado, a uma curta distância à frente de Zairon. O atlas manteve uma textura e 20 definições de animação após criar mais cópias.

## Retrato e reversão

O exportador usa a pose frontal `idle_0`, com recorte de 36 px em `(14, 8)`: os braços preenchiam os cantos inferiores do recorte padrão. O resultado é um WebP transparente de 64×64, com os quatro cantos livres.

[Comparação de retratos](zairon-portrait-sizes.png): legado em cima, rig embaixo, a 64, 48, 35, 30 e 20 px e no avatar circular de 48 px. [Retrato do rig a 4×](zairon-portrait-4x.png).

| Estado | Tabuleiro | HUD (tooltip de Deatheater) | Histórico de runs |
| --- | --- | --- | --- |
| Atlas | [Sprite do rig](atlas-board.webp) | [Retrato do rig](atlas-traits.webp) | [Retrato do rig](atlas-history.webp) |
| LPC pelo menu de debug | [Sprite legado](legacy-board.webp) | [Retrato legado](legacy-traits.webp) | [Retrato legado](legacy-history.webp) |

O caminho foi “zairon (LPC)” → “aplicar e recarregar” → “Continuar”. Iago continuou com o retrato do rig no histórico e Rodolfo com o retrato usual. Desmarcar a opção e recarregar [restaurou o retrato do rig](restored-traits.webp).

## Inventário

Fonte: [inventário gerado](../gri-36/inventory.json). O tempo de carga foi medido entre o início do carregamento e o evento `complete` do loader Phaser, usando a própria definição do jogo e URLs com cache busting. São cinco amostras por visual via Vite local, em Chromium 159 headless; os tempos variaram e não representam um benchmark de produção.

| Métrica | LPC | Atlas |
| --- | ---: | ---: |
| Página de textura | 832×3456 | 803×265 |
| Memória RGBA | 11.501.568 B | 851.180 B (−92,6%) |
| Quadros reproduzidos | 100 | 136 (112 imagens únicas) |
| Tamanho dos arquivos | 279.509 B (PNG) | 248.906 B (PNG + JSON) |
| Mediana de carga na prévia | 4.910,1 ms | 6.000,3 ms |

O atlas está abaixo do orçamento de aproximadamente 300 KB. O tamanho acima conta os arquivos uma vez; no jogo, o metadado JSON também é solicitado para o cache de animações. A medição de custo em combate em um desktop com GPU continua fora deste recorte.

## Testes

- `pnpm atlas:creatures --check`: atlas e retrato conferem com o exportador.
- `pnpm test`: 2.437 testes passaram, 1 ignorado.
- Mutações em cópia isolada: apontar o loader para o PNG LPC falhou no teste de caminho; omitir os metadados de Zairon no cache do teste falhou no combate misto. Ambos passam com o código da entrega.
