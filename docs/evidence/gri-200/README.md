# GRI-200 · Moedas, contadores, proteção e Masmorra

Referência: `c1a8172e`. O diretório contém capturas da partida, telemetria de teste e o inventário de exclusões. As imagens de referência são capturas de tela. O exportador não lê imagens deste diretório.

## Comparação visual

| Cena | Antes | Depois |
| --- | --- | --- |
| HUD 1280×720 | [base](before-desktop.png) | [entrega](after-desktop.png) |
| HUD 812×375 | [base](before-compact.png) | [entrega](after-compact.png) |
| Oferta antes da compra · saldo 1 | [base](before-offer.png) | [entrega](after-offer.png) |
| Compra para a taverna · saldo 0 | [base](before-bought.png) | [entrega](after-bought.png) |
| Preço da cópia selecionada | [base](before-copy.png) | [entrega](after-copy.png) |
| Arraste sobre o mercador · SELL 1 | [base](before-selling.png) | [entrega](after-selling.png) |
| Venda concluída · saldo 1 | [base](before-sold.png) | [entrega](after-sold.png) |
| Recompensa e dispersão | [base](before.webm) | [entrega](after.webm) |
| Fumaça e moedas | [base](before-smoke-desktop.png) | [entrega](after-smoke-desktop.png) |
| Masmorra | [5×5](before-dark-dungeon-0.jpg) · [7×7](before-dark-dungeon-1.jpg) · [9×8](before-dark-dungeon-2.jpg) | [5×5](after-dark-dungeon-0.jpg) · [7×7](after-dark-dungeon-1.jpg) · [9×8](after-dark-dungeon-2.jpg) |
| Trono Infernal | [5×5](before-infernal-throne-0.jpg) · [7×7](before-infernal-throne-1.jpg) · [9×8](before-infernal-throne-2.jpg) | [5×5](after-infernal-throne-0.jpg) · [7×7](after-infernal-throne-1.jpg) · [9×8](after-infernal-throne-2.jpg) |

Na Aventura, seed 42, tamanho pequeno: [planta](seed42/Pequena-planta.jpg), [fora do alcance](seed42/Pequena-longe.jpg), [interação](seed42/Pequena-porta.jpg). As capturas vieram da execução com gravação que excedeu o tempo em um deslocamento posterior. A execução sem gravação concluiu o percurso de 63 lajes, a abertura de portas e a repetição da seed.

Na aba de FX: [variantes da fumaça](preview-threshold-smoke.png) e [clipe em loop](preview-fireball.png). A troca pela lista manteve um único canvas. A apresentação individual usa o clipe do atlas. Posições de combate, segmentos de feixe e deslocamento de partículas dependem da partida.

## Reprodução e combate

Para reproduzir a negociação em 1280×720, aponte `PREVIEW_URL` para o Vite de desenvolvimento de `c1a8172e` e rode `pnpm exec node docs/evidence/gri-200/trade.cjs before` a partir da entrega. Repita com o servidor da entrega e `after`. O roteiro arrasta a primeira oferta para a taverna, abre a ficha e arrasta a cópia pelo símbolo ⠿ até o mercador. Confere os saldos no jogo e no contador, sem injetar ouro.

Para testar a prévia em Chromium, execute `PREVIEW_URL=http://127.0.0.1:5187 pnpm exec node --test __tests__/preview/FxPreview.browser.test.cjs` com o build servido nessa porta. O teste observa os recortes do atlas desenhados no canvas, as posições das variantes de fumaça e a repetição de `explosion` após o clique.

No build de produção, a entrada em Torre Infinita → Masmorra registrou 521 requisições de assets em cada passagem, com [cache frio](build-cold.png) e [cache aquecido](build-warm.png). Não houve erro HTTP, erro de página, indicação de quadro ausente ou requisição a arquivo retirado. O número inclui acessos atendidos pelo cache do navegador.

Em Chromium com Playwright Core do lockfile, rode `pnpm exec node docs/evidence/gri-200/capture.cjs after` contra o servidor Vite de desenvolvimento indicado por `PREVIEW_URL`. A captura chama o crédito de ouro da cena e o emissor do pool para mostrar a arte. O tempo entre capturas varia com o renderizador. [Rede anterior](before.json) e [rede atual](after.json): na entrega, 134 PNGs e 134 JSONs de FX, uma requisição por arquivo, nenhum caminho retirado e nenhuma falha registrada. O Phaser pré-carrega a moeda uma vez e o CSS também pede a mesma URL.

`combat.cjs` usa a base em `127.0.0.1:5188` e a entrega em `127.0.0.1:5187`, ambas em desenvolvimento. Injeta entradas controladas e aplica os modificadores reais de Night Edge e Sniper. O terceiro caso combina os modificadores com a reserva e a chegada de Shadow Step. Cada combinação recebe um golpe. Com os dois modificadores, o primeiro limiar limita esse golpe. A comparação inclui vida, dano, duração solicitada de proteção, partículas vivas, velocidades, vidas úteis, contagem de chamadas aleatórias e próximo sorteio. Os dados `results` foram idênticos nos três perfis gráficos:

- Canvas: [antes](canvas-before.json) e [depois](canvas-after.json).
- WebGL: [antes](webgl-before.json) e [depois](webgl-after.json).

Os testes de navegador da arena cobriram compra, detalhes, venda e devolução de itens por mouse e toque, preço do sino na tela de 640×200 e ausência de tochas fixas nos dois renderizadores. O teste de fumaça temporária verifica o cancelamento do timer e a orientação dos impactos continua sob os testes de sangue e ossos. Não houve sessão cooperativa externa.

## Inventário e memória

[Caminhos e SHA-256](removed.json): 38 arquivos públicos, 61 arquivos de autoria de itens e 132 do pacote de fogo. A revisão cruzou os nomes e chaves com cenas, pré-carga, registries, exportadores, prévia, mocks e scripts de evidência. As sequências CraftPix foram retiradas com o arquivo que apontava para sua licença. O empacotador e o recorte em `scripts/fire-atlas` são compartilhados com os rigs atuais.

- `dragonclaw` é uma chave de item registrada. A folha do pátio é gerada por `preparation.ts`. A marca pública e o retrato de Lizwan continuam no jogo e no HTML.
- `explosion` resolve o atlas registrado. `blood` segue como estilo lógico do emissor. Os corpos invisíveis, os conversores de geometria e `LegacyFrameWindow` mantêm os contratos de combate. As negativas de regressão e os relatórios anteriores podem citar recursos retirados.
- `pnpm check:assets` e `pnpm check:assets --dist` verificam hashes, chaves, pares, arquivos extras, pré-carga e inventários. A distribuição inclui o manifesto do HTML com nome versionado e conteúdo idêntico ao da raiz.

| Memória RGBA em bytes | Base | Entrega |
| --- | ---: | ---: |
| Catálogo FX | 72.436.968 | 73.309.128 |
| Família `fireVisuals`, já incluída | 11.440.224 | 11.440.224 |
| `threshold-smoke`, já incluído | 0 | 872.160 |
| Textura avulsa de 301×200 | 240.800 | 0 |
| Catálogo + textura avulsa | 72.677.768 | 73.309.128 |

O acréscimo líquido é de 631.360 bytes. A família de fogo permanece abaixo de 30 MiB. O catálogo completo já excedia essa referência histórica. A medição contabiliza as páginas RGBA, sem estimar buffers auxiliares da GPU.

## Geração

Em cópia isolada das fontes e com as dependências do worktree, foram apagadas as saídas de UI, itens, FX, arenas e miniaturas antes da geração. A comparação binária confirmou 373 arquivos idênticos: 3 indicadores, 60 itens, 268 arquivos de FX, 18 arquivos de arenas e 24 miniaturas. Os verificadores de criaturas e do pátio rodaram separadamente. O diff das arenas limita-se ao PNG dos três consumidores do basalto e às seis miniaturas da Masmorra e do Trono Infernal. As composições, a geometria e os demais temas permaneceram intactos.

## Validação e limites

- `atlas:ui`, `atlas:items`, `atlas:fx`, `atlas:arenas`, `atlas:creatures`, preparação e miniaturas passaram em modo de conferência. As miniaturas foram geradas e conferidas pelo script de `previews:arenas` dentro do container Playwright com Chromium.
- A execução integral exercitou o exportador de todos os retratos e revelou uma asserção que exigia ao menos uma chave literal de animação. O teste agora confere colisões com o registro real. A reexecução com `RIG_PORTRAIT_SAMPLE=dranho pnpm test --maxWorkers=4 --testTimeout=60000` passou em 6.249 testes, com 58 ignorados. Os dois testes adicionais de React e de voo após redimensionamento passaram à parte.
- `pnpm build-nolog` e os inventários público e de distribuição passaram. A abertura direta em produção revelou URLs de bundle relativas à rota e um favicon sem arquivo. O HTML agora resolve os recursos a partir de `/` e usa o WebP do rig. Após o ajuste, Chromium abriu `/`, `/preview/fx-threshold-smoke`, `/preview/fx/fireball`, `/preview/portrait-lizwan-rig` e `/preview/creature-arthas` sem erros.
- `pnpm exec tsc --noEmit`: a base tinha 29 diagnósticos; os 27 restantes já estavam na base. `pnpm exec eslint .` exige configuração plana com o ESLint 9. Com `ESLINT_USE_FLAT_CONFIG=false` e extensões TS e TSX, a configuração versionada reportou 300 ocorrências contra 301 na base, sem novas ocorrências por arquivo, regra e mensagem. As duas suítes adicionais passaram no lint.
- Busca por nomes de classes retiradas, `authoredTiming`, `fxPreviewFrameCount`, origens de itens e fogo, comandos e URLs antigas: zero uso ativo. Os 231 hashes de `removed.json` foram confrontados com a revisão base. Nenhuma cópia de imagem foi encontrada em `src`, `public`, `assets-src`, `scripts`, `__tests__` ou nas evidências novas.
