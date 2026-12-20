# GRI-212 · Vidas e recursos na Aventura

Referência anterior: [GRI-210](../gri-210/README.md). No [quadro com escudo](shield.png), o coração permanece em `1` e a barra verde mostra `383/638 (60%)`. O trecho dourado representa o escudo. Após a cura e a formação do grupo, o máximo de Maximus muda e as barras acompanham os novos atributos.

Na [gravação da prévia](touch-resources.webm), o grupo tem dois Arthas com HPs distintos. Vania e Grok são passivos. A inscrição “Prévia · Grupo” no canto inferior direito pertence ao painel de testes. A gravação usa uma janela fixa; confira a resolução original nos PNGs:

- Desktop: [1920×1080](group-1920-1080.png), [1366×768](group-1366-768.png), [1280×720](group-1280-720.png), [960×540](group-960-540.png).
- Retrato: [390×844](group-390-844.png), [390×568](group-390-568.png), [390×540](group-390-540.png), [320×568](group-320-568.png).
- Paisagem: [844×390](group-844-390.png), [568×320](group-568-320.png), [524×320](group-524-320.png).
- Rei Esqueleto: [combate](boss-mobile.png), [mochila](boss-inventory.png), [área segura](boss-safe-area.png), [equipamento em retrato](boss-gear-safe-area.png) e [em paisagem](boss-gear-landscape.png).

Na luta com grupo completo, os cinco aliados ficam em uma coluna em [320×447](boss-group-320-447.png) e em duas com retratos acima das barras em [320×400](boss-group-320-400.png). O teste `AdventureBossHud` mede o tamanho efetivo da fonte de cada barra após a escala e exige pelo menos 10 px. Na exploração, Attacker, Colossi e Noble aparecem abaixo do grupo em [390×568](group-390-568.png) e [390×540](group-390-540.png), e ao lado do herói em [524×320](group-524-320.png). `AdventureHudResources` verifica a presença e os limites de cada sinergia ativa em todas as resoluções da matriz.

Em [320×375](boss-group-320-375.png) e [320×320](boss-group-320-320.png), o cabeçalho compacto libera espaço para três linhas com os retratos acima das barras. Na menor altura, os controles também diminuem. O teste de geometria percorre todas as alturas inteiras de 320 a 447 px com largura de 320 px; o navegador verifica a fonte efetiva nas quatro capturas de combate com grupo completo.

Na [vitória em 320×320](victory-group-320-320.png), a recompensa e a indicação da escadaria ficam entre os controles, abaixo da mana de Arthas #5 e acima de Interagir. `AdventureBossHud` aplica dano letal ao Rei Esqueleto em combate, aguarda a vitória e compara os limites do texto renderizado com os cards, sinergias, mapa e controles. A recompensa já incluída na mensagem dispensa o aviso duplicado do inventário.

Na [vitória em 320×310](victory-group-320-310.png), o botão Interagir usa a altura disponível abaixo da mensagem e mantém espaço para o contorno. O teste verifica em 320×310 e 320×320 que toda a área de toque fica dentro do canvas e que a mensagem permanece separada dos cards e controles.

## Reprodução

Com o Chromium e o FFmpeg do Playwright disponíveis, inicie `pnpm dev-nolog --host 127.0.0.1 --port 18212` e execute em outro terminal:

```sh
export PREVIEW_URL=http://127.0.0.1:18212
ADVENTURE_SHOTS=docs/evidence/gri-212 pnpm exec node --test __tests__/game-adventure/AdventureHudResources.browser.test.cjs
```

O teste usa a prévia de grupo, seed 42, com toque habilitado. Verifica dano, escudo, cura, regeneração e consumo de mana, os textos de cada unidade e os limites dos textos renderizados durante as trocas de tamanho. Os valores de mana nas capturas dependem do momento do quadro. Os testes `AdventureBossHud`, `AdventureCharacterCoop` e `AdventurePartyInventoryCoop` cobrem áreas seguras, inspeção remota e uso de poção pelo retrato, inclusive na luta contra o chefe.
