# GRI-174 · Pátio da arena

| Formato | Referência v1 | Pátio v2 |
|---|---|---|
| Desktop | [Taverna](../taverna.png) | [Reserva vazia](loja.png) · [Reserva e loja](webgl-0-1280.png) |
| Retrato | [360×800](../toque-360.png) | [360×800](toque-360.png) · [390×844](canvas-1-390.png) |
| Paisagem | [844×390](../canvas-2-844.png) | [844×390](webgl-2-844.png) · [800×360](canvas-4-800.png) |

Na v1, a loja ocupava o rodapé e a reserva sobrepunha uma das laterais. Na v2 a muralha separa a grade dos dois grupos. Os acessos ficam ao lado do estandarte e do sino. A taverna exibe [uma figura por grupo](taverna.png); com oito grupos, há [outra página](pagina.png). A [loja recolhida](recolhida.png) mantém a fachada como destino.

## Em movimento

- [Compras, cópias, venda, invocação e movimento pelas portas](patio.webm). [Ficha de loja](ficha-loja.png) · [Campo](ficha-campo.png) · [Reserva](ficha-taverna.png).
- [Início, combate e retorno](rodada.webm). [Combate](combate.png) · [Preparação seguinte](retorno.png). A retomada pelo menu verifica os IDs em campo antes de iniciar por Espaço.
- [Toque emulado no Chromium](toque.json) · [Ficha com B selecionada](toque-ficha.png). O roteiro percorre as quatro operações, seleciona B pelo texto, cancela C sobre o mercador, vende C, invoca B e verifica A. Durante o recolhimento, rejeita a pressão no sino e a chamada tardia. O arraste da reserva sobrevive ao recolhimento e é cancelado ao redimensionar antes da soltura.
- [Fusões](fusoes.json): duas cópias na taverna e trio misto, cada um com destino no campo e na reserva. [Estabilidade](estabilidade.json): contagens antes e depois de vinte alternâncias da taverna.

## Reprodução

Com `playwright-core` e Chromium disponíveis, execute desta pasta `PREVIEW_URL=http://localhost:7614 CONTINUE_RUN=1 RECORD=1 pnpm exec node ../capture.cjs` contra o Vite local. O vídeo bruto `operacoes.webm` inclui carregamento e espera; os vídeos acima são recortes. O roteiro espera o fim das transições e observa um clipe de caminhada em curso ao chamar os recrutas.

Para os demais casos, substitua `CONTINUE_RUN=1 RECORD=1` por `TOUCH=1`, `MERGES=1`, `MATRIX=1` ou `MATRIX=1 WEBGL=1`. Os arquivos `canvas-índice-largura.png` e `webgl-índice-largura.png` seguem a ordem de `ArenaThemeRegistry`. A amostra alterna os três tabuleiros e os seis formatos entre os oito temas por renderizador. A verificação geométrica cruza os três tabuleiros com os seis formatos. Não houve teste em dispositivo físico.
