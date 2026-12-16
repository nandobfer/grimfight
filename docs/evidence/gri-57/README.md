# GRI-57 — Arthas no atlas do rig 2D

O atlas usa as cinco ações nas quatro direções. `attacking1` e `attacking2` passam pelo ataque normal da classe e acertam a 60% do clipe (quadro 7 de 10); a folha legada acerta no quadro 4 de 5. Os loops de idle e caminhada seguem o LPC; casting segue o ciclo SVG. O arco dos golpes tem espaço para transbordar, inclusive nas laterais. Na direção para baixo ele varre para os lados, acima da linha dos pés, em vez de cruzá-la como no legado.

## Arte e prévia

- Compare [1×, quadro inicial](preview-arthas-1x.webp), [2×, alinhado no impacto](preview-arthas-impact-2x.webp) e [os quatro atlas em `/preview/creature-pilotos`](preview-pilotos-impact.webp). A rota individual compara 16 células animadas do legado e 20 do rig (a mesma folha legada aparece nas duas linhas de ataque). A linha de casting do legado exibe “sem animação”.
- [Portrait antigo × novo](arthas-portrait-sizes.png) a 64, 48, 35, 30 e 20 px e no recorte circular. O WebP do rig tem fundo transparente e foi exportado com o contorno de 1 px a partir da primeira pose de idle de frente.

## Combate e reversão

- [Combate misto](battle-arthas.webp) com dois Arthas, Iago, Fandral, Zombie, Skeleton e Slime. O segundo Arthas reutiliza uma textura e as 20 animações. O teste força cada variante pelo caminho de ataque do jogo, verifica um impacto e compara origem, dimensões, profundidade e corpo Arcade em cada quadro do golpe.
- [Impacto no jogo](swing.webp) e [o mesmo quadro com brilho de aura](swing-glow.webp). O alcance do recorte aparece no `Light2D` nas duas capturas.
- Frost Strike: o segundo golpe da primeira conjuração saiu 500 ms depois no relógio da cena. Os golpes de gelo das duas primeiras conjurações nasceram no alvo e os três pilares da última nasceram sobre inimigos.
- [Após aplicar o visual anterior](reversal-legacy.webp), as duas folhas LPC voltam ao carregamento e o time, o andar, o ouro, as vidas, o banco e a loja permanecem iguais. O histórico exibe o avatar de 48 px [do rig](atlas-history.webp) antes da troca e [o legado](legacy-history.webp) depois.

## Inventário

Valores do [inventário gerado](../gri-36/inventory.json), sem contar os portraits. Memória estimada como largura × altura × 4 por textura, incluindo a área transparente. “Quadros tocados” conta os ticks das animações disponíveis nas quatro direções, inclusive poses mantidas por mais de um tick. O atlas tem 120 quadros nomeados e 92 recortes únicos.

| Visual | Dimensões das texturas | RGBA | Download | Quadros tocados |
| --- | --- | ---: | ---: | ---: |
| Legado: LPC + folha de ataque | 832×3456 + 1152×768 | 14.688 KiB | 272.175 B | 64 |
| Rig: PNG + JSON | 692×372 | 1.005,6 KiB | 247.410 B | 152 |

O atlas ocupa cerca de 93% menos memória de textura e fica abaixo do orçamento de ~300 KB. No [teste em Chromium](arthas-check.json), a mediana de cinco cargas pelo loader do jogo foi de 373 ms no legado e 307 ms no atlas, com URLs distintas para evitar reaproveitamento do cache. O custo de renderização em desktop com GPU física (critério 7 da GRI-36) continua em aberto: o navegador de evidência roda em WebGL por software.

## Verificações automatizadas

- `pnpm atlas:creatures --check`: atlas e portraits conferem; os três pilotos anteriores preservaram seus arquivos.
- `pnpm test --maxWorkers=4`: 2.437 testes passaram e um foi pulado. Remover temporariamente a checagem da caixa transformada fez os dois testes de limite falharem; voltaram a passar com a checagem restaurada.
- `pnpm exec tsc --noEmit`: mesmos diagnósticos do commit-base, sem diagnóstico novo.

## Reprodução

Com as dependências do checkout já instaladas, use `pnpm atlas:creatures --sheet /tmp/opencode/arthas`, `pnpm atlas:creatures --check` e `pnpm test`. Para reproduzir as capturas e a medição de carga, monte um diretório com Playwright 1.65.1 instalado e um diretório de saída gravável:

```sh
docker run --rm --ipc=host \
  -v "$PWD":/work -v <diretório-playwright>:/pw -v <saída>:/out \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-57/run-in-docker.sh
```
