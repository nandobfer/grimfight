# GRI-217 · HUD minimalista e unificado da Aventura

Referência anterior: [GRI-212](../gri-212/README.md). O HUD agora tem o mesmo desenho no desktop e no mobile. `hudScale` (em `AdventureHudLayout`) calcula um único fator a partir do menor lado da tela, e os cantos são fixos. O tamanho dos cards e da pílula de traits não depende do número de aliados nem de traits.

## Combate com grupo completo e nove traits ativos

`AdventureHudCombat` compõe Megumin com Lizwan, Frank, Fandral, Lucio e Silvia (nove traits ativos), entra na luta contra o Rei Esqueleto e, em cada formato, verifica:

- cinco cards de tamanho único;
- grupo, pílula e minimapa com a opacidade de combate;
- herói e chefe opacos;
- todas as áreas dentro da tela e sem sobreposição.

| Formato | Capturas |
|---|---|
| Retrato | [390×844](combat-retrato-390-844.png), [320×568](combat-retrato-320-568.png) |
| Paisagem | [844×390](combat-paisagem-844-390.png), [568×320](combat-paisagem-568-320.png) |
| Tablet | [768×1024](combat-tablet-768-1024.png), [1024×768](combat-tablet-1024-768.png) |
| Desktop | [1366×768](combat-desktop-1366-768.png), [1920×1080](combat-desktop-1920-1080.png) |

O chefe aparece só com o nome e uma barra fina, com a marca da fase 2 no meio. A cor da barra muda com a fase. Durante a luta não aparecem números, "Fase", "Dano do chefe" nem o nome do golpe. Em 320 px de largura (D1), a barra fica na faixa livre à direita do herói. Nos demais formatos, fica centralizada abaixo dos contadores.

- **Lista aberta:** a [primeira página](combat-traits-open-390-844.png) mostra a lista em opacidade total sobre o grupo esmaecido. A [segunda página](combat-traits-page-2-390-844.png) aparece pela paginação ‹ ›. A lista fica à esquerda do minimapa: o teste confirma que nenhum controle dela cruza a zona do mapa e que o × fecha a lista sem expandir o mapa. Um efeito maior que a página continua na seguinte com "(cont.)"; `AdventureHudTraitList.test.ts` confere o texto inteiro de cada trait ativo do grupo acima em 320 × 310 a 447.
- **Ganho de XP:** em [combat-xp-gain-390-844](combat-xp-gain-390-844.png), o aviso aparece na área de mensagens com os cinco aliados no grupo; o teste confirma que ele não cruza herói, cards, contadores, pílula, mapa nem outro texto. Em [combat-xp-gain-bag-390-540](combat-xp-gain-bag-390-540.png), com a mochila e o inspetor Atributos abertos, o aviso sobe para a faixa livre acima da mochila; o teste confirma que ele não cruza `inventory`, `info` nem os elementos do HUD. Em seguida o teste fecha a mochila (o aviso fica no mesmo ponto, que continua livre) e inicia um toque exatamente sobre o aviso: o direcional flutuante nasce ali e o aviso se afasta, sem cruzar os limites reais do direcional (`touch.bounds`). Com o código anterior, o aviso continuava sob o direcional.
- **Aviso repetido:** `AdventureHudWarning.browser.test.cjs` faz duas tentativas reais de usar o portão com o participante sem conexão. O aviso some depois da duração, continua oculto em redesenhos e volta na segunda tentativa; sem o contador `warned` do `ExpeditionRuntime`, o teste falha.
- **Piscar:** na [captura do piscar](trait-blink-390-844.png), um companheiro sai e volta, o trait sobe de estágio e a pílula acende por instantes.
- **Gravação:** [touch-hud-combat.webm](touch-hud-combat.webm) mostra a sequência inteira numa janela fixa. Confira a resolução original nos PNGs.
- **Aliado caído:** em [fallen-390-844](fallen-390-844.png), o terceiro card tem o retrato em cinza e nenhum texto de estado. O cinza vem de uma textura derivada, que também funciona no renderizador Canvas.

## Recursos, traits e chefe

- **`AdventureHudResources`:** [escudo](shield.png) e grupo em toda a matriz da GRI-212 ([390×844](group-390-844.png), [320×568](group-320-568.png), [844×390](group-844-390.png), [1366×768](group-1366-768.png) e outras). Inclui a lista de traits aberta por [toque](traits-390-568.png) e por [clique](traits-1366-768.png).
- **`AdventureBossHud`:** [derrota com o dano do chefe](boss-damage-defeat.png) e grupo completo em 320 × [310](boss-group-320-310.png), [320](boss-group-320-320.png), [375](boss-group-320-375.png), [400](boss-group-320-400.png) e [447](boss-group-320-447.png). Inclui a vitória com o dano do chefe por [mouse](victory-group-320-310-mouse.png) e por [toque](victory-group-320-310-touch.png), e as capturas de mochila e área segura ([boss-mobile](boss-mobile.png), [boss-inventory](boss-inventory.png), [boss-safe-area](boss-safe-area.png), [boss-gear-safe-area](boss-gear-safe-area.png) e [boss-gear-landscape](boss-gear-landscape.png)).

## Reprodução

Inicie `pnpm dev-nolog --host 127.0.0.1 --port 18217` e execute em outro terminal:

```sh
export PREVIEW_URL=http://127.0.0.1:18217
ADVENTURE_SHOTS=docs/evidence/gri-217 pnpm exec node --test __tests__/game-adventure/AdventureHudCombat.browser.test.cjs
ADVENTURE_SHOTS=docs/evidence/gri-217 pnpm exec node --test __tests__/game-adventure/AdventureHudResources.browser.test.cjs
ADVENTURE_SHOTS=docs/evidence/gri-217 pnpm exec node --test __tests__/game-adventure/AdventureBossHud.browser.test.cjs
```

Com o container do Playwright, use um nome único (`docker run --rm --name gri217-…`) e pare somente esse container.

## Conferido e pendente

- **Conferido na tela renderizada (Canvas, Chromium):** 320, 390, 568, 768, 844, 1024, 1366 e 1920 px de largura, com e sem combate. Em 360 px, a conferência foi feita pela matriz geométrica do Vitest (360×640), sem captura.
- **Pendente:** a dica de mouse (hover) de cada elemento no desktop não tem captura. O teste cobre o texto das dicas pelas zonas, mas a aparência do balão não foi conferida.
- **Pendente:** o renderizador WebGL do desktop real não foi conferido visualmente. As capturas usam a prévia de toque (Canvas). No WebGL, o tint funciona, mas o código usa a mesma textura cinza nos dois renderizadores.
- **Pendente:** aparelhos físicos (iOS e Android) não foram testados. As medidas da escala partem de `hudScale` e ainda podem ser ajustadas.
