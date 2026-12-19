# GRI-190 — compra e arraste na Catedral Congelada

Capturas de Chromium durante o gesto, antes da soltura. O teste usa mouse no desktop e `Input.dispatchTouchEvent` (`touchStart`, `touchMove`, `touchEnd` e `touchCancel`) no toque emulado.

| Tela | Fora da arena | Casa livre com o campo cheio |
|---|---|---|
| Mouse, 1920×1080 | [À direita](free-1920.webp) | [Taverna aberta](redirect-1920.webp) |
| Toque, 390×844 | [Acima](free-390.webp) | [Taverna aberta](redirect-390.webp) |
| Toque, 844×390 | [À direita](free-844.webp) | [Taverna recolhida](redirect-844.webp) |

Em 1920×1080, antes da correção, o ponto pressionado no personagem parou em x=1368 com o ponteiro em x=1574. A oferta permaneceu disponível e o ouro não mudou. Após a correção, a distância medida entre esse ponto e o ponteiro ficou abaixo de um pixel nas três telas acima e em 1280×720. As barras e o selo mantiveram seus deslocamentos após a renderização. Nas quatro compras, o saldo passou de 100 para 99, a oferta foi marcada como vendida e o mesmo ID apareceu na reserva.

`Arena.browser.test.cjs` também verifica a última casa em 5×5, 7×7 e 9×8, troca entre bordas, guarda, venda, bloqueios, cancelamento e início de combate durante o arraste. O teste de persistência em `RunSceneFlows.test.ts` enfileira as gravações, compra antes de concluir o lote, confere a escrita única por chave e recarrega outra cena. Uma nova tentativa de comprar a mesma oferta é recusada.

Em uma cópia isolada, os casos falharam individualmente ao retirar o redirecionamento, a validação de ocupação, a suspensão da física, sua restauração e a proteção contra soltura tardia. Ao gravar a primeira captura pendente em vez do estado atualizado, a reserva recarregada veio vazia e o teste falhou. Os casos passaram novamente com o código final.
