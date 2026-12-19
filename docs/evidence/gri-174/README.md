# GRI-174 — preparação da rodada

## Revisão 2 — solturas após o recolhimento

O mesmo roteiro `TOUCH=1` passa para 844×390 com a reserva aberta. Durante a descida do balcão, pressiona Atualizar loja e solta após a placa desaparecer. Confere que a pressão foi recusada, que um callback anterior também é recusado e que ouro e IDs das ofertas permanecem iguais. Em outro recolhimento, arrasta A até uma casa livre, aguarda o reenquadramento e solta sem mover o dedo. Verifica que a sessão já foi cancelada antes da soltura e que a formação, a reserva e o saldo permanecem intactos.

## Revisão 1 — toque em retrato

Execute `TOUCH=1 pnpm exec node capture.cjs` nesta pasta com a prévia e `playwright-core` configurados como abaixo. O [roteiro](touch.cjs) usa `Input.dispatchTouchEvent` no Chromium em 360×800, com toque emulado. [Balcão corrigido](toque-360.png) · [Ficha com B selecionada](toque-ficha.png) · [Estados por ID, coordenadas e saldo](toque.json). As capturas e os vídeos da seção original são anteriores à mudança de posição do recolhedor.

O teste consulta o alto da quinta oferta, compra para a casa escolhida e para a taverna e prepara o grupo A/B/C (3/2/2). Seleciona B pelo texto com o clique de compatibilidade suprimido, fecha pelo X e verifica a reabertura em A. Após selecionar B de novo, cancela C sobre o mercador, vende C e invoca B pelas alças, verificando a seleção restante e os estados completos a cada operação. O roteiro também segura os dois controles, bloqueia a área das ofertas nas duas transições e toca em Lutar durante o recolhimento. O tween é pausado nos testes de transição para manter o quadro durante a entrega dos eventos.

## Evidência visual

- [Balcão e compra para campo e reserva](compras.webm) · [Taverna, venda e invocação pela ficha](reserva.webm). Os vídeos são trechos da captura contínua, com movimentos do mouse no Chromium.
- [Loja](loja.png) · [Taverna](taverna.png) · fichas de [oferta](ficha-loja.png), [unidade em campo](ficha-campo.png) e [cópia B](ficha-taverna.png).
- Os arquivos `canvas-índice-largura.png` e `webgl-índice-largura.png` percorrem os oito temas na ordem do registro. O roteiro alterna os três tabuleiros, com 1280×720, 390×844, 844×390, 1920×1080, 800×360 e 360×800. É uma amostra por tema e renderizador, sem cruzar todas as combinações. O toque nos testes de arena é emulado, sem dispositivo físico.

## Resultados

- A compra na última casa livre marcou a primeira posição como vendida. A segunda compra foi para a taverna com espaço no campo. A ficha abriu nas três origens.
- A (nível 3), B e C (nível 2) apareceram no mesmo grupo. Com B selecionada, a perda de foco sobre o mercador preservou o saldo. Vender C creditou o valor do seu nível uma vez. B continuou selecionada até a invocação. A assumiu a seleção e sua saída fechou a ficha.
- [Fusões](fusoes.json): antes de cada compra, a mesma oferta foi recusada sem saldo e sobre casa ocupada. Com saldo exato, o trio da reserva ficou na taverna ou ocupou a posição escolhida. Nos dois casos com sobrevivente em campo, as coordenadas permaneceram iguais. Coordenadas em pixels de tela.
- [Estabilidade](estabilidade.json): as contagens antes e depois de vinte alternâncias da taverna coincidiram. O total de clipes pode variar entre partidas conforme as ofertas sorteadas.
- `Lutar` iniciou o combate. Após a resolução, sair pelo menu e continuar recuperou os IDs do tabuleiro. Espaço iniciou o combate seguinte.

## Reprodução

Executar `pnpm dev-nolog --port 7614 --strictPort` na raiz. O roteiro usa os módulos do Vite e uma sessão nova, com dados controlados para cópias, saldo e fusões. Em um diretório de saída separado, com `playwright-core` e o Chromium correspondente disponíveis, executar o arquivo [capture.cjs](capture.cjs) pelo caminho absoluto com `pnpm exec node`. Na coleta foi usada a imagem `mcr.microsoft.com/playwright:v1.65.1-noble` com a pasta `node_modules` do Playwright montada em `/node_modules`.

| Ambiente | Roteiro |
|---|---|
| `PREVIEW_URL=http://localhost:7614` | Endereço padrão da prévia |
| `RECORD=1` | Capturas de interação e `operacoes.webm` integral |
| `CONTINUE_RUN=1` | Inclui a resolução, o menu, a retomada e o atalho |
| `MERGES=1` | Quatro cenários de fusão, com verificações de saldo e destino |
| `MATRIX=1` | Capturas por tema com emulação de dispositivo com toque |
| `MATRIX=1 WEBGL=1` | Mesma amostra em WebGL com SwiftShader |

Para os testes de integração da arena, usar `node --test --test-name-pattern='new game bypasses|touch deposits|dark-dungeon: bag|dark-dungeon: drag|frozen-cathedral 9×8' Arena.browser.test.cjs` na pasta `__tests__/game-arena` da imagem, com `PREVIEW_URL` definido. Os seis casos passaram, incluindo troca após redimensionamento e depósitos por toque.
