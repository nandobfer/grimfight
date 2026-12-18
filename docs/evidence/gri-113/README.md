# GRI-113 · Statikk — histórico da versão 1

**[Versão 2: cadeia instantânea compartilhada entre Statikk e Rodolfo](v2/README.md).** Os scripts e medições abaixo descrevem a primeira prévia, anterior à retirada do projétil.

À esquerda, a base `b4d8e2d2`; à direita, os atlas. Abra as imagens em tamanho real.

![Um Statikk contra cinco inimigos](chain.webp)

[Alvo isolado](isolated.webp) · [Dois Statikks e Megumin](combat.webp) · [Econômico](unlit.webp) · [Loop em câmera lenta](loop.webp) · [Corpo Arcade em verde](bounds.webp)

## Comparação

Chromium headless, Playwright 1.65.1, Linux, Canvas sem WebGL, viewport 1152×768. Cada lado do combate é um recorte 420×420 sem escala, capturado a cada dois passos de 1/60 s. O cenário controla as posições e chama `landAttack` nos passos 4, 54 e 104, com sorteios de dano reproduzíveis por atacante. O teste `StatikkRigAtlas` cobre a animação até o quadro de ataque; a captura começa na resolução dos ataques. O loop isolado tem o corpo parado de propósito. A aprovação artística em jogo fica para a revisão da prévia.

`preview-check.mjs` compara `combat-before.json` e `combat-after.json`: mesmo passo, atacante, vítima, tipo e perda de vida em todos os eventos. Os registros `flight` trazem passo, atacante, x, y, vx, vy, largura, altura e deslocamento do canto superior esquerdo do corpo; tolerância absoluta de 0,000001. Foram 196 amostras de voo. Corpo de 8,96 × 4,48 centrado na ponta. O halo e a cauda ficam fora da colisão. Parede e escudo do Edno encerraram o voo nas mesmas posições; o escudo impediu o dano.

| Cenário | Contatos elétricos | Pico de sprites antes → depois | FPS antes → depois | p95 de quadro (ms) antes → depois |
|---|---:|---:|---:|---:|
| Isolado | 1 | 1 → 1 | 27,1 → 39,5 | 83 → 67 |
| Grupo | 5 | 5 → 3 | 30,8 → 26,3 | 67 → 83 |
| Simultâneo | 10 | 10 → 6 | 13,8 → 28,2 | 383 → 67 |
| Simultâneo econômico | 10 | 10 → 6 | 16,0 → 27,6 | 200 → 83 |

`performance-*.json` separa os intervalos de `requestAnimationFrame` de uma passagem sem capturas (80 quadros, lançamento direto) do custo síncrono de `game.step` nos três ataques. O host compartilhado apresentou grande variação de carga. Essas medições por software não comprovam desempenho em GPU ou 60 FPS. O gerenciador contabilizou quatro luzes de cena; Canvas não renderiza a iluminação dinâmica. Os quatro cenários terminaram sem sprites elétricos ativos. Cada atlas requisitou um PNG e um JSON uma única vez. As páginas elétricas caíram de 1.179.648 para 485.272 bytes RGBA; inventário total com a tocha: 6.370.316 bytes.

## Casos de borda

`edges-canvas.json` e `edges-webgl.json` registram os quatro lados e quatro cantos do corpo com uma sonda dentro e fora de cada limite. Todas as consultas internas colidiram, nenhuma externa colidiu. A atração do Robilton mudou o vetor para (1000, 150) e a rotação acompanhou o vetor. No grupo próximo com o primeiro alvo móvel, a aceleração e a troca de Alto para Normal preservaram os cinco contatos. Em Canvas, o cenário também volta à velocidade inicial e ao Econômico durante a cadeia; na captura WebGL a cadeia terminou ainda acelerada. Os dois cenários descartaram voo e impacto ativos via `disposeRoundResources()` seguido de `clearFloor()`. WebGL rodou em SwiftShader (software).

## Revisão da propagação, do impacto e da velocidade

`review-canvas.json` e `review-webgl.json` registram os mesmos resultados nos dois renderizadores:

- **Cauda:** depois da aproximação vertical até (270, 330), a sonda redireciona o projétil para (400, 380) e, em outra passagem, para (220, 330). A cada render, mede a extensão visível atrás da âncora e compara com a distância percorrida. No trecho curto de 50 px, foram 16, 33 e 49 px de cauda. O corpo mediu 8,96 × 4,48 nos dois casos. O loop isolado usa um trecho já percorrido para mostrar a cauda completa.
- **Rodolfo:** a sonda força apenas o sorteio de Chain Lightning. O primeiro dano real no alvo em (468, 384) produziu um único `fx-lightninghit` na mesma posição. O `Graphics` da cadeia própria também desenhou. O roteiro histórico da GRI-83 agora consulta o registry; os registros anteriores permanecem como referência da época.
- **Cadência:** `game.headlessStep` avança o Phaser em passos de 5 ms. A sonda confere o índice dos dois clipes a cada passo, observa o `animationcomplete` natural do clarão e detecta o retorno ao início do voo. A tolerância de término é de um passo em relação à duração do atlas ajustada pela velocidade.

| Velocidade (troca aos 50 ms) | Fim do clarão | Primeiro loop do voo |
|---|---:|---:|
| 1× | 225 ms | 805 ms |
| 2× | 115 ms | 405 ms |
| 1× → 2× | 140 ms | 430 ms |
| 2× → 1× | 175 ms | 755 ms |

## Reprodução

1. Em cópias separadas, sirva a base com `pnpm dev-nolog --port 7414 --strictPort` e esta versão com `pnpm dev-nolog --port 7413 --strictPort`.
2. Copie `combat-check.mjs` para um diretório temporário com `playwright@1.65.1` e Chromium instalados. Execute nele `pnpm exec node combat-check.mjs before` e `pnpm exec node combat-check.mjs after`. No container `mcr.microsoft.com/playwright:v1.65.1-noble`, use rede do host e monte o diretório temporário com as dependências. O script grava os JSON e quadros PNG no diretório corrente.
3. Na raiz desta versão, rode `pnpm exec node docs/evidence/gri-113/preview-check.mjs /caminho/do/diretorio-temporario`. O script valida as séries antes de gerar os WebPs e copiar os JSON. `pnpm atlas:fx --check` confere os atlas e o inventário.
4. No diretório temporário, use `pnpm exec node combat-check.mjs edges` e `pnpm exec node combat-check.mjs edges webgl` para as sondas adicionais. A versão atual antecipa o retorno à velocidade inicial ao passo 4 também no WebGL.
5. Para reproduzir os três achados na versão atual, rode `pnpm exec node combat-check.mjs review` e `pnpm exec node combat-check.mjs review webgl` no mesmo diretório.
