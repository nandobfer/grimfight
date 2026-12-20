# GRI-195 · Destaques da loja

[Antes](antes.png) · [Depois](dark-dungeon.png) · [Sem ouro](sem-ouro.png) · [Gravação em Canvas](loja.webm)

Na Masmorra, Frank é novo, Jadis está no campo e Dracula na reserva. Vania completa uma fusão: observe os dois anéis, os ornamentos ascendentes e a seta no preço. O último lugar foi vendido. O vídeo mostra o recolhimento, a volta dos recrutas e a perda do destaque de fusão ao vender uma das duas cópias de Vania.

| Tema | Tela | Renderização |
|---|---|---|
| [Masmorra](dark-dungeon.png) | 1280 × 720 | Canvas |
| [Trono Infernal](infernal-throne.png) | 390 × 844 | WebGL |
| [Catedral Congelada](frozen-cathedral.png) | 844 × 390 | WebGL |
| [Floresta Esquecida](forgotten-forest.png) | 1920 × 1080 | WebGL |
| [Necrópole](necropolis.png) | 800 × 360 | WebGL |
| [Templo Celestial](celestial-temple.png) | 360 × 800 | Canvas |
| [Vazio Abissal](abyssal-void.png) | 640 × 200 | Canvas |
| [Covil do Dragão](dragons-lair.png) | 640 × 140 | Canvas |

## Conferência em movimento

- **Canvas — Masmorra, Templo Celestial, Vazio Abissal e Covil do Dragão:** a gravação inclui os quatro temas. A sequência de recolhimento, retorno e venda está na Masmorra.
- **WebGL — Trono Infernal, Catedral Congelada, Floresta Esquecida e Necrópole:** a conferência visual em movimento permanece pendente em cada um dos quatro temas. Há capturas estáticas e medições automáticas. Falta observar em tamanho real a distinção entre posse e fusão durante todo o pulso e o desaparecimento do destaque durante as caminhadas.

O teste de navegador e o roteiro de captura leem os pixels do canvas em `postrender` com `__tests__/game-arena/offerPixels.cjs`. Em uma oferta possuída, exigem dourado na parte inferior do anel e em cada losango lateral, em regiões separadas. Essa verificação complementa a medição da opacidade da fusão.

## Reprodução

Usar `pnpm dev-nolog --port 7695 --strictPort` e `pnpm exec node docs/evidence/gri-195/capture.cjs` com o Chromium e o FFmpeg do Playwright disponíveis. `PREVIEW_URL` permite apontar para outra prévia. Para reproduzir a referência, executar o roteiro com `BEFORE=1` apontando para a versão anterior (`c6d985bc`).

O roteiro usa sessões isoladas com ofertas controladas e alterna os três tabuleiros. A cada quadro amostrado após a chegada, confere a visibilidade das camadas e mede a variação de opacidade da fusão. A matriz usa Chromium com toque emulado para Canvas e SwiftShader para WebGL. Cada tema tem uma combinação de tela e renderizador. Os testes de interação estão em `__tests__/game-arena/Arena.browser.test.cjs` (filtro `courtyard`).
