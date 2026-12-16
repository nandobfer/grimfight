# GRI-51 — Jadis em rig 2D

Jadis usa o atlas por padrão. O retrato vem da pose frontal do mesmo rig, com um recorte mais fechado para manter o rosto legível no avatar circular. A ponta do chapéu fica parcialmente fora desse recorte. O menu de debug restaura a folha LPC e o portrait anteriores na mesma recarga.

## Tamanho e quadros

| Visual | Página | Textura RGBA | Arquivos | Quadros | Carga mediana |
| --- | ---: | ---: | ---: | --- | ---: |
| LPC | 832 × 3456 | 11.232 KiB | 339.770 B | 120 quadros distintos usados | 1.932,5 ms |
| Atlas | 1450 × 177 | 1.002,5 KiB | 270.432 B (PNG + JSON) | 120 imagens distintas, 248 instâncias na reprodução | 2.777,3 ms |

O atlas reduz em **91,1%** a memória RGBA da página e fica abaixo do orçamento de 300 KB. A carga foi medida com cinco amostras por visual em Chromium headless com SwiftShader e Vite local, do início do loader até o evento `complete`, com URLs únicas por amostra. Nesse ambiente, o atlas carregou mais devagar. O custo de GPU em hardware real (critério 7 da GRI-36) continua em aberto.

## Validação

- `pnpm atlas:creatures --check` verifica o atlas, os portraits e o inventário. Os assets de Dranho, Iago e Zombie continuam iguais.
- `pnpm test`: 2.440 aprovados, 1 pulado. Os testes de regressão falharam nas duas mutações isoladas (retirar o sufixo `-rig` do caminho do atlas ou retirar as linhas LPC do manifesto) e voltaram a passar após restaurar o código.
- A prévia no Chromium mostra [Jadis a 1×](preview-jadis-1x.webp) e [2×](preview-jadis-2x.webp), e todos os pilotos juntos a [1×](preview-pilotos-1x.webp) e [2×](preview-pilotos-2x.webp). Foram exercitados pausa, passo a passo, alinhamento e salto para o impacto. Os dois ataques LPC usam a mesma linha de spellcast; o atlas mostra dois gestos distintos e o mesmo ponto relativo de impacto.
- [Combate](battle.webp): Jadis ao lado de Dranho, Iago, Melo e Arthas, contra Zombie e Skeleton. A verificação usa o loader real e observa o lançamento de IceShard no impacto de cada ataque, a Blizzard na posição do alvo e a contagem de texturas/animações antes e depois de criar outra Jadis.
- O menu de debug alternou [atlas](reversal-atlas.webp) → [LPC](reversal-legacy.webp) → atlas, com as chaves da run idênticas depois de cada recarga. O histórico mostrou o portrait circular de 48 px correspondente em cada visual ([rig](history-atlas.webp), [legado](history-legacy.webp)).
- [Comparação dos portraits](portraits.webp): legado acima e rig abaixo, a 64, 48, 35, 30 e 20 px, mais a máscara circular.

Para repetir a verificação visual: `pnpm atlas:creatures --only jadis --sheet /tmp/opencode/jadis` gera as folhas de contato e de portrait. `jadis-check.mjs` usa Playwright 1.65.1 contra o servidor Vite deste checkout (`GF_URL`, padrão `http://127.0.0.1:7156/`) e grava as capturas e medições em `GF_OUT`. As medições observadas estão em [browser-check.json](browser-check.json). Em Docker use a imagem `mcr.microsoft.com/playwright:v1.65.1-noble`, com o servidor e o script acessíveis no mesmo container, como na [GRI-36](../gri-36/run-in-docker.sh).
