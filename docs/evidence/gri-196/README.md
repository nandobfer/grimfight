# GRI-196 — Compra por clique e Detalhes

## Demonstrações

As gravações abaixo são da primeira implementação. Na revisão da rodada 1, os 213 testes do Vitest e os 18 casos de navegador passaram. A [captura atualizada de 640×200](abyssal-void-640x200.png) mostra cinco grupos acessíveis em duas fileiras. O teste de navegador acompanha o doador da loja durante a fusão e confere a permanência do grupo da reserva até a atualização da legenda. Os outros dois casos novos medem o aumento de pixels vermelhos na oferta após clique e arraste recusados, em Canvas e WebGL. Para repetir a captura, defina `RESERVE_SHOT=docs/evidence/gri-196/abyssal-void-640x200.png` no ensaio de navegador.

- [Mouse, Masmorra](mouse.webm): consulta de uma oferta de nível 2 sem ouro, recusa, compra para a última linha, fusão, compra com o campo cheio e arraste para a taverna.
- [Toque emulado, Templo Celestial](toque.webm): consulta, recusa, compra, fusão e envio à reserva com a taverna recolhida.

O roteiro prepara a mesma composição de ofertas e cópias para os dois vídeos. Após a recusa, concede ouro e, depois da fusão, completa o time e recolhe a taverna para demonstrar o redirecionamento. Essas transições são do roteiro de teste. As interações de compra e consulta passam pelo ponteiro do Chromium. O toque foi emulado pelo Playwright; não houve teste em aparelho físico.

## Inspeção das telas

| Captura | Tabuleiro | Renderizador |
|---|---|---|
| [Floresta, 1920×1080](forgotten-forest-1920x1080.png) | Clássico | Canvas |
| [Masmorra, 1280×720](dark-dungeon-1280x720.png) | Clássico | Canvas |
| [Trono Infernal, 390×844](infernal-throne-390x844.png) | Ampliado | Canvas |
| [Templo Celestial, 360×800](celestial-temple-360x800.png) | Retangular | Canvas |
| [Masmorra, 360×670](dark-dungeon-360x670.png) | Retangular | Canvas |
| [Catedral Congelada, 844×390](frozen-cathedral-844x390.png) | Retangular | Canvas |
| [Necrópole, 640×360](necropolis-640x360.png) | Ampliado | WebGL via SwiftShader |
| [Vazio Abissal, 640×200](abyssal-void-640x200.png) | Clássico | Canvas |
| [Covil do Dragão, 640×140](dragons-lair-640x140.png) | Ampliado | Canvas |

Referências anteriores: [desktop](antes-dark-dungeon-1280x720.png), [retrato](antes-celestial-temple-360x800.png) e [paisagem mínima](antes-dragons-lair-640x140.png).

As capturas mostram as cinco placas, os preços, os nomes, os anéis e as setas de fusão. As ofertas ficam em uma fileira em paisagem muito baixa. Em 640×140 a área de toque é menor; o teste confere o limite inferior do gráfico de dano, abre a ficha pela quinta placa e arrasta pela cabeça do mesmo recruta. Em 640×200 também confere os limites da moeda e do preço do sino.

## Verificações reproduzíveis

Passaram 213 testes em nove arquivos do Vitest e os 15 casos selecionados de navegador. O fluxo com mouse e toque inclui seis interrupções de recusa, comparando a contagem de objetos no contêiner do pátio, tweens e ouvintes de atualização. Também exercita atualização da loja, compra pela nova identidade, cancelamento da animação e nova atualização. A entrega permanece na reserva e o ouro é descontado uma vez. As gravações tiveram o carregamento inicial cortado e preservam a velocidade de reprodução; a revisão visual foi feita por amostragem de quadros.

Com `pnpm dev-nolog --port 7696`, use `pnpm exec node docs/evidence/gri-196/capture.cjs` em um ambiente com Chromium do Playwright. `VIDEOS=1` seleciona as gravações e `SHOTS=1` as demais telas. Para o ensaio de navegador:

```sh
PREVIEW_URL=http://localhost:7696 pnpm exec node --test --test-name-pattern='courtyard|640×140|free drag and full board|640×200|640×360' __tests__/game-arena/Arena.browser.test.cjs
```

O roteiro em `__tests__/game-arena/offerFlow.cjs` verifica o nível exibido, o saldo, a posição confirmada, a remoção das zonas da oferta vendida, o nível resultante da fusão e a entrega na reserva. As vendas exercitam a placa, a figura, o lugar vendido, o intervalo e a fachada.

`PlayerTeamBenchFlows` cobre a cobrança e o destino das fusões. `Preparation` exercita a soltura pelo controlador real. Ao remover temporariamente a verificação de índice, uma compra com índice trocado foi aceita. Sem a verificação da ação de origem, três solturas dispararam o callback onde apenas uma deveria passar. Ambos os casos falharam e voltaram a passar com as proteções restauradas.

`RunSceneFlows` enfileira a gravação, compra durante o lote, verifica a pendência, fecha o lote, confere a venda escrita e carrega outra partida pelo fluxo real. O teste compara ouro, identidade e posição ou reserva. Forçar a gravação da oferta como disponível revelou que a recuperação do save corrigia o erro na leitura. A verificação da chave `store` antes da recuperação detectou a mutação nos três casos (clique no campo, clique e arraste redirecionados). Todos passaram depois da restauração.
