# GRI-172 — iluminação das arenas

Esquerda: `859272c6`. Direita: mesma formação, encontro e seed após a remoção. Os recortes mostram os quatro cantos da arena clássica. O brilho vertical do Trono Infernal acompanha os canais de lava.

| Recortes em preparação | Canvas | WebGL |
| --- | --- | --- |
| Masmorra | [Cantos](canvas-0-dark-dungeon-corners.webp) | [Cantos](webgl-0-dark-dungeon-corners.webp) |
| Trono Infernal | [Cantos](canvas-0-infernal-throne-corners.webp) | [Cantos](webgl-0-infernal-throne-corners.webp) |

![Masmorra em WebGL](webgl-0-dark-dungeon-corners.webp)
![Trono Infernal em Canvas](canvas-0-infernal-throne-corners.webp)

## Vistas completas em qualidade Normal

| Arena | Canvas | WebGL |
| --- | --- | --- |
| Masmorra 5×5 | [Preparação](canvas-0-dark-dungeon-idle-normal.webp) · [Combate](canvas-0-dark-dungeon-fight-normal.webp) | [Preparação](webgl-0-dark-dungeon-idle-normal.webp) · [Combate](webgl-0-dark-dungeon-fight-normal.webp) |
| Masmorra 7×7 | [Preparação](canvas-1-dark-dungeon-idle-normal.webp) · [Combate](canvas-1-dark-dungeon-fight-normal.webp) | [Preparação](webgl-1-dark-dungeon-idle-normal.webp) · [Combate](webgl-1-dark-dungeon-fight-normal.webp) |
| Masmorra 9×8 | [Preparação](canvas-2-dark-dungeon-idle-normal.webp) · [Combate](canvas-2-dark-dungeon-fight-normal.webp) | [Preparação](webgl-2-dark-dungeon-idle-normal.webp) · [Combate](webgl-2-dark-dungeon-fight-normal.webp) |
| Trono Infernal 5×5 | [Preparação](canvas-0-infernal-throne-idle-normal.webp) · [Combate](canvas-0-infernal-throne-fight-normal.webp) | [Preparação](webgl-0-infernal-throne-idle-normal.webp) · [Combate](webgl-0-infernal-throne-fight-normal.webp) |
| Trono Infernal 7×7 | [Preparação](canvas-1-infernal-throne-idle-normal.webp) · [Combate](canvas-1-infernal-throne-fight-normal.webp) | [Preparação](webgl-1-infernal-throne-idle-normal.webp) · [Combate](webgl-1-infernal-throne-fight-normal.webp) |
| Trono Infernal 9×8 | [Preparação](canvas-2-infernal-throne-idle-normal.webp) · [Combate](canvas-2-infernal-throne-fight-normal.webp) | [Preparação](webgl-2-infernal-throne-idle-normal.webp) · [Combate](webgl-2-infernal-throne-fight-normal.webp) |

## Medição

[Métricas e posições iniciais](metrics.json): 72 pares (dois temas, três tamanhos, dois renderizadores, dois estados e três perfis). Cada par perdeu quatro sprites e quatro luzes registradas. O uso do `LightBudget` e o número de texturas permaneceram iguais. Canvas também registrava luzes, embora não as desenhasse. No 7×7 em WebGL Normal, em preparação, as seis luzes passaram a duas, ambas do orçamento das criaturas. O perfil Alto perdeu quatro tweens em WebGL. A coleta ocorre no primeiro quadro após cada troca de perfil; a contagem de timers ativos pode incluir um timer aguardando remoção pelo Phaser.

Os registros históricos de GRI-24, GRI-25, GRI-109 e GRI-115 incluem a iluminação anterior. O inventário de atlas é regenerado com as imagens. Além da retirada dos gradientes e sprites, foi necessário neutralizar a luz alaranjada presente na pintura dos cantos. A pintura de referência foi preservada. Os dois atlas usam os mesmos recortes de base.

## Banguela

[Orbes](dragon-orbs.webp) · [Lançamento](dragon-launch.webp) · [Impacto](dragon-impact.webp) · [Mana, alvos e perda de vida](dragon.json)

Em um ensaio separado em WebGL, o cenário de demonstração 9×8 recebeu Banguela e parte da equipe foi ao banco para prolongar o encontro. O jogo conduziu o ganho de mana, as duas conjurações e o retorno à preparação. Dois impactos da segunda conjuração reduziram a vida do necromante. Nenhum orbe permaneceu no fim.

## Reprodução

Use `pnpm dev-nolog` nas duas revisões, em portas diferentes. Execute os scripts desta pasta a partir de um diretório vazio para separar capturas brutas e resultados. Disponibilize `playwright-core` pelo `NODE_PATH` e o Chromium correspondente. A coleta usou a imagem Playwright `v1.65.1-noble`, SwiftShader em WebGL e `--disable-webgl` em Canvas. A captura verifica o renderizador real, usa viewport 1280×720, canvas 768×768, seed visual 42 e passos de 1/60 s. A partida inicial ocupa o 5×5 e a formação de demonstração ocupa os demais tamanhos.

```sh
# Na raiz do worktree corrigido, com os dois servidores já disponíveis:
scripts="$PWD/docs/evidence/gri-172"
cd "$(mktemp -d)"
PREVIEW_URL=http://localhost:7510 pnpm exec node "$scripts/capture.cjs" before
PREVIEW_URL=http://localhost:7517 pnpm exec node "$scripts/capture.cjs" after
pnpm exec node "$scripts/compare.cjs"
PREVIEW_URL=http://localhost:7517 pnpm exec node "$scripts/orbs.cjs"
```
