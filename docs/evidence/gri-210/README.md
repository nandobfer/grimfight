# GRI-210 · Interface da Aventura

Base `7aa6b700`. Chrome for Testing 159.0.8154.6 em Linux, via Playwright. As prévias usam Dark Dungeon e as ferramentas de preparação de cenário do projeto. Teclado, mouse e toque passam pelo navegador. O toque é emulado.

## Comparação visual

| Percurso | Antes | Depois |
| --- | --- | --- |
| Porta, vida parcial, escudo, recrutamento e grupo completo | [vídeo](before/touch-route.webm) · [grupo](before/group.png) | [vídeo](after/touch-route.webm) · [grupo](after/group.png) |
| Oferta de Grok | [recrutamento](before/recruit.png) | [recrutamento](after/recruit.png) |
| Rei Esqueleto e mochila | [390×568](before/boss-mobile.png) · [568×320](before/boss-gear-landscape.png) | [390×568](after/boss-mobile.png) · [568×320](after/boss-gear-landscape.png) |
| Recortes de tela e equipamento | [área segura](before/boss-gear-safe-area.png) · [vídeo](before/touch-boss.webm) | [área segura](after/boss-gear-safe-area.png) · [vídeo](after/touch-boss.webm) |

- [Character e mapa por toque](after/touch-character.webm): em `after/`, pares `sheet-` e `map-` para 1920×1080, 1280×720, 960×540, 844×390, 568×320, 390×844, 390×568 e 390×540. [Grok](after/grok.png) e [loja](after/shop-844.png).
- [Desktop WebGL](map/map-desktop.webm): [minimapa](map/compact.png), [porta fechada](map/closed.png), [exploração depois da abertura](map/open.png), [ficha](map/character.png). O teste bloqueia interação no mapa, volta ao mundo para abrir a porta e avança com o mapa expandido. O teste de pixels em Canvas verifica que o terreno desenhado corresponde a células exploradas.
- [Convidado](coop/character-coop-j2.webm) e [anfitrião](coop/character-coop.webm): o convidado abre C diretamente, observa [Grok equipado](coop/equipped.png), recebe mudanças de atributos e volta ao herói quando Grok sai. [Mapa do convidado](coop/map-guest.png). Canais WebRTC reais, sinalização local de teste. A expedição passou por votação, dois chefes, retomada no terceiro andar, reanimação e derrota. Em três clientes, J2 recuperou o controle após a saída de J3 na descida.

## Custo e ciclo de vida

`AdventureHudPerformance.cjs`, seed 42, Canvas, 1366×768, preset baixo, 90 intervalos de `requestAnimationFrame`, sem gravação e em execução isolada:

| Versão | FPS | Mediana | p95 | >33,4 ms | Texturas | Filhos da cena | Ouvintes postupdate |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Base | 57,9 | 15,9 ms | 32,4 ms | 2 | 291 | 388 | 3 |
| HUD Phaser | 59,7 | 16,7 ms | 24,2 ms | 0 | 309 | 392 | 4 |

Amostras curtas, sensíveis à carga do host: com tarefas concorrentes houve uma execução a 47,6 FPS. Em `AdventureCharacter.browser.test.cjs`, após aquecimento e 20 ciclos de cada consulta, permaneceram 356 texturas, 71 filhos do painel e 4 ouvintes de postupdate. Medianas de abrir e fechar no mesmo turno de JS: 1,3 ms para C e 0,3 ms para M, sem medir a exibição do quadro.

Remover a publicação inicial no reinício deixou os três contadores vazios em `game-ready` e falhou em `AdventureInventoryHud.browser.test.cjs`. Restaurada a publicação, andar, vida e ouro conferiram no primeiro quadro. As mutações de identidade de ponteiro, captura, supressão de clique e prioridade de Tab também falharam nos testes direcionados. A regressão Torre → Aventura → Continuar preservou o save e jogou a rodada seguinte.

## Reprodução

Com `pnpm dev-nolog` e `PREVIEW_URL` apontando para a origem local, defina `CHROME_PATH` se necessário. `ADVENTURE_SHOTS` seleciona a pasta de gravação. Para medir, deixe essa variável vazia.

```sh
pnpm test __tests__/game-adventure __tests__/game-arena __tests__/ui-rig
pnpm exec node --test --test-concurrency=1 __tests__/game-adventure/Adventure{Character,BossHud,InventoryHud}.browser.test.cjs
pnpm exec node --test __tests__/game-adventure/AdventureHudPerformance.cjs
WEBGL=1 pnpm exec node --test __tests__/game-adventure/AdventureMap.browser.test.cjs
LOCAL_SIGNAL=1 CHROMIUM_GUEST=1 pnpm exec node --test __tests__/game-adventure/AdventureCharacterCoop.browser.test.cjs
LOCAL_SIGNAL=1 CHROMIUM_GUEST=1 pnpm exec node --test --test-name-pattern='Coop|J2' __tests__/game-adventure/{expeditionBrowser,expeditionLoading}.cjs
```

O jogo seleciona Canvas com ponteiro primário de toque. Forçar a asserção de WebGL nesses roteiros falha na seleção do renderizador; o roteiro de desktop valida WebGL com SwiftShader. Não houve medição em celular físico ou em rede externa.
