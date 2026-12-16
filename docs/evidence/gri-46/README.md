# GRI-46 — Demonic no atlas do rig 2D

- [Inventário gerado](../gri-36/inventory.json), entrada `demonic`.
- [Roteiro de verificação em Chromium](demonic-check.mjs), adaptado do roteiro da GRI-36.
- [Resultados e medições brutas](demonic-check.json).

## Arte e tempo

O rig mantém a pele verde, os chifres escuros, os olhos ciano e as asas de morcego. De costas, as asas cobrem o tronco. O passo é firme, com pouco balanço vertical. No primeiro ataque, uma mão reúne a brasa, recua e arremessa; no segundo, as duas mãos erguem a bola de fogo antes do arremesso. As duas poses de preparação antecedem o clarão e o acompanhamento. A arte se mantém dentro do quadro 64x64, com o mesmo pivô dos pés.

Os dois ataques mantêm 13 quadros de reprodução, com o disparo no quadro 9. No visual antigo, ambos usam a mesma linha de tiro LPC. O lado antigo mostra “sem animação” em `casting`; o atlas mostra o ciclo de conjuração usado na prévia. O lançamento das cinco bolas de fogo da habilidade continua pelo agendamento da classe.

- [Comparação a 1x](preview-demonic-1x.webp) e [impacto a 2x](preview-demonic-impact.webp): cinco ações nas quatro direções, com pausa, avanço quadro a quadro e alinhamento no impacto.
- [Pilotos a 1x](preview-pilotos-1x.webp): Demonic ao lado de Dranho, Iago e Zombie. Os nomes e contadores ficam em linhas separadas em escala real.
- [Combate com atlas e chefe](battle-demonic-atlas.webp) e [combate no LPC](battle-demonic-legacy.webp): unidades antigas e migradas compartilham a luta. Cópias do Demonic usam a mesma textura e as animações já criadas; o chefe cresce por escala.
- [Antes](reversal-atlas.webp) e [depois](reversal-legacy.webp) de usar “visual anterior”: a partida reabre com os mesmos dados salvos. Remover a entrada de Demonic de `RIG_ATLAS_MIGRATIONS` também faz o registro voltar ao LPC por padrão.

## Inventário

| Medida | LPC | Atlas |
| --- | ---: | ---: |
| Página de textura | 832 × 3456 | 400 × 540 |
| Textura RGBA | 11.232 KiB | 843,8 KiB |
| Tamanho dos arquivos | 271.355 B (PNG) | 302.990 B (PNG + JSON) |
| Quadros | 96 quadros usados na folha | 184 ticks, 116 quadros nomeados, 100 recortes únicos |
| Carga mediana (7 amostras por visual) | 1.159,1 ms | 1.320,5 ms |

O total fica cerca de 1% acima de 300 KB decimais (296 KiB). O atlas reaproveita o repouso nos dois ataques, os recortes idênticos são compartilhados e a conjuração usa poses sustentadas para manter o ciclo com menos recortes. O download ligeiramente maior preserva as duas variações e a legibilidade do fogo, com redução de aproximadamente 92,5% da memória da textura.

O tempo de carga foi medido no carregador do Phaser, com URLs que evitam reaproveitar o cache, da solicitação ao evento `complete`, incluindo a leitura dos metadados do atlas. Nesse ambiente a mediana do atlas foi 161,4 ms maior; as amostras oscilaram entre 604,4 e 1.417,1 ms no LPC e entre 245,3 e 1.683,7 ms no atlas. Isso registra o custo observado em desenvolvimento, sem extrapolar para produção.

O roteiro validou 36 animações na comparação (mais quatro células vazias de conjuração no LPC), 16 ataques alinhados no impacto e 80 animações na tela dos pilotos. No combate registrou oito ataques com atlas e doze no LPC, todos com uma bola de fogo na origem do Demonic no quadro 9. As verificações de quadro, origem, hitbox, profundidade e reutilização passaram, assim como a comparação das chaves persistidas antes e depois da troca.

## Regressões automatizadas

O Vitest executa os dois ataques da classe com cada visual, confere um único lançamento na origem do Demonic no quadro de impacto e verifica a sequência da habilidade. O exportador recusou um impacto deslocado um quadro antes e `--check` apontou divergência quando `meta.legacy.attacks` foi renomeado temporariamente. As duas mutações foram desfeitas e a verificação dos artefatos passou de novo.

## Reprodução

```sh
pnpm atlas:creatures --check
pnpm test
docker run --rm --ipc=host \
  -v "$PWD:/work" -v <diretório-com-playwright-1.65.1>:/pw:ro -v <saída>:/out \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-46/run-in-docker.sh
```

A medição de custo em navegador desktop com GPU física (critério 7 da GRI-36) segue aberta. O Chromium headless com SwiftShader serve para validar carga e integração, sem representar o custo numa GPU de desktop.
