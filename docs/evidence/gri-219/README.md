# GRI-219 · Aplicativo desktop

Pacote Linux x64 aberto em container Ubuntu 24.04 com WebGL por software, em 22/12/2026. [Uso e reprodução](../../desktop.md).

| Cena | Captura |
| --- | --- |
| Menu | [1280×800](menu-1280x800.jpg) · [3840×2160](menu-3840x2160.jpg) |
| Torre | [1280×800](torre-1280x800.jpg) · [3840×2160](torre-3840x2160.jpg) |
| Lobby sem rede, com as oito miniaturas | [captura](lobby.jpg) |
| Aventura solo sem rede | [andar 1](aventura.jpg) · [chefe](chefe.jpg) |
| Atualização pronta | [captura](atualizacao.jpg) |
| Cooperativo com o navegador | [sala do aplicativo](cooperativo-desktop.jpg) · [sala do navegador](cooperativo-browser.jpg) |

As capturas de menu e Torre são da tela do sistema, reduzidas para 1600 pixels de largura.

## Verificado no pacote

- `App.package`: andar da Torre vencido sem rede e mantido após fechar; Aventura fechada no meio, retomada no mesmo lugar e levada ao andar 2; atualização, reversão de uma versão quebrada e segunda abertura. O teste da Aventura encurta o caminho até o chefe e fortalece o herói.
- Nenhum arquivo pedido pelo jogo nesses roteiros ficou fora do pacote.
- `Window.package`: 1280×800, 1920×1080, 2560×1440 e 3840×2160, com teclas reais do sistema.
- `Coop.package`: sala criada no aplicativo e no Chromium, com Soketi e WebRTC reais na mesma máquina.
- Gravação da Aventura (22 KB, 200 repetições): mediana de 0,3 ms, máximo de 3,1 ms.
- Dois ciclos completos do mesmo commit, em clones separados e com `SOURCE_DATE_EPOCH` na data dele, produziram pacotes de Windows e Linux com os mesmos SHA-256. O segundo incluiu instalação e reconstrução do `dist/`.
- Migração interrompida depois de um arquivo e retomada na abertura seguinte; save ilegível com o `.bak` no lugar e o original preservado.

## Não verificado

- O pacote Windows foi gerado, mas ainda não foi aberto. O workflow `Desktop` faz isso no GitHub.
- Steam Deck, placa de vídeo real e cooperativo entre redes diferentes.
- O teste da PWA `Offline.browser.test.cjs` para na linha 207 (golpe em um inimigo após abrir a porta) também em `ada41148`, a base desta tarefa. O trecho seguinte, da atualização da PWA, não foi exercitado.
