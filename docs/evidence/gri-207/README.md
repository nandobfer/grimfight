# GRI-207 · HUD e economia da Aventura

Base de comparação: `0c98316d`. Os dois modos partem do mesmo menu. Em **Jogar → Aventura**, o baú ou **I** abre a mochila; **Esc** fecha o painel. Aproxime-se do Comerciante e pressione **E** para ver as duas áreas. Para comparar, use **Jogar → Torre Infinita → Masmorra**.

## O que conferir

- **Torre:** [baú](dark-dungeon-bag.png), [loja](dark-dungeon-store.png), [taverna](dark-dungeon-tavern.png). As séries `0/1/2-drag-*.jpg` mostram o arraste em diferentes larguras.
- **Contadores, zoom e reinício:** [vídeo](current/hud.mp4) e [captura em WebGL](current/zoom.png). O teste altera vida e saldo, abre pelo baú, muda o zoom, interrompe um arraste por perda de captura e outro por Esc, visita a loja e reinicia. Confere o descarte do HUD anterior, a âncora única da moeda e o retorno dos três valores iniciais.
- **Loja com a mesma oferta selecionada:** [1280 × 720](current/shop-1280.png), [1920 × 1080](current/shop-1920.png), [390 × 844](current/shop-390.png), [844 × 390](current/shop-844.png). Em retrato, a loja fica acima da grade; em paisagem curta, a ficha fica à esquerda. A rolagem da grade é por linhas inteiras. Apenas linhas visíveis têm sprites e destinos. A ficha é paginada para preservar o acesso às ações.
- **Aventura:** [antes](comparacao.png) e [depois](current/comparacao.png). As imagens da Aventura na raiz registram a interface anterior, exceto `shop.png`, primeira captura da loja Phaser. `current/` reúne capturas de várias passagens de validação. [Equipamento e comparação](current/ficha.png), [saldo insuficiente](current/saldo.png), [mochila cheia](current/cheia.png).
- **Mouse:** [expedição](current/expedicao.mp4). Saque, combinação, efeito no dano, retirada, compra, prévia sobre equipamento, duas recusas e venda. No ensaio de armadura a perda de vida medida foi de 71,71875, caiu para 51,796875 e voltou a 71,71875 após a remoção.
- **Toque:** [arraste e rotação](current/touch.mp4), [prévia da receita](current/touch-preview.png), [venda](current/touch-sale.png), [cura no mapa e no retrato](current/touch-potion.mp4). Eventos de toque enviados pelo Chromium com CDP. A janela de vídeo é fixa; as capturas individuais preservam a resolução do viewport.
- **Companheiros:** [dois Groks](current/gemeos.png), [descida e retorno](current/checkpoint-potion.mp4), [retomada](current/retomada.png), [poções](current/potion.mp4) e [sobreposição com inimigo](current/overlap.mp4). As cópias `i2` e `i1` permanecem em `npc:1` e `npc:2` após descer e recarregar.
- **Cooperativo:** [anfitrião](current/potion-coop.mp4), [convidado](current/potion-coop-j2.mp4) e [estado registrado](current/disputas.json). Cada página começa a gravar ao abrir, por isso os tempos iniciais diferem. O teste retém a requisição do convidado, executa a do anfitrião e libera a primeira. O estoque de poções termina em zero, os saldos em 40 e 70. Após restabelecer o canal e disputar a retirada da espada `i900`, há uma única cópia, na carteira do anfitrião.

- **Compra interrompida:** [anfitrião](current/retorno.mp4) e [comprador](current/retorno-j2.mp4). `AdventureEconomyReconnect` derruba o canal antes da entrega do pedido, confere saldo intacto e oferta disponível, depois interrompe a resposta de uma compra efetivada. Ao reconectar, o cliente recupera a cópia e o estoque oficial, sem segunda cobrança, voo pendente ou confirmação residual.

## Revisão 1 · Chromium com toque em 390 × 568

- [Comerciante e ficha aberta](current/short-shop.png): a faixa de ofertas dispensa o cabeçalho nessa altura. A grade rola por linhas e a ficha fica abaixo dela. `AdventureEconomyTouch` compra por arraste sobre o primeiro ingrediente, confirma a combinação e arrasta o resultado para a oferta vendida.
- [Rei Esqueleto](current/boss-mobile.png): `AdventureBossHud` entra no combate e verifica os três contadores acima dos PV do chefe.
- [Luvas do Ladrão](current/gloves-refused.png): com uma espada equipada, `AdventureEconomyTouch` arrasta as luvas ao segundo espaço, verifica o aviso de incompatibilidade e compara a carteira antes e depois da soltura.

## Revisão 2 · Mochila durante a batalha em 390 × 568

[Atributos durante a luta](current/boss-inventory.png). O teste `AdventureBossHud` falhou antes da correção por sobreposição do herói com a mochila. Após o ajuste, abriu a mochila com **I**, verificou os dois painéis acima dela, tocou em **Atributos**, conferiu a ficha e fechou pelo **X** com a batalha ainda em curso.

## Revisão 3 · Área segura durante a batalha

[Mochila em 390 × 600](current/boss-safe-area.png). O teste `AdventureBossHud` simula margens superior de 44 px e inferior de 34 px e confirma os 522 px úteis no Phaser. Antes do ajuste, `elementFromPoint` encontrava uma `DIV` no centro do baú aberto. Depois, encontrou o canvas e o toque fechou a mochila durante a luta. O CSS acompanha a disposição escolhida pelo Phaser. Sem o Comerciante, a mochila pode usar a faixa abaixo dos painéis a partir de 460 px úteis.

## Revisão 4 · Equipamento durante a batalha em 447 px úteis

[Death Blade selecionada por toque](current/boss-gear-safe-area.png). `AdventureBossHud` usa 390 × 540 com margens de 59 e 34 px. Antes da correção, tocar no centro do primeiro equipamento deixava a seleção vazia. Com os painéis do chefe e do herói na lateral esquerda, o teste seleciona a cópia `blade`, verifica a abertura da ficha abaixo da grade e fecha a mochila pelo baú durante a batalha.

## Revisão 5 · Equipamento em paisagem curta

[Ficha em 568 × 320](current/boss-gear-landscape.png). Durante a luta, `AdventureBossHud` gira a tela, abre a mochila e toca na Death Blade equipada. Antes do ajuste, a linha de dano ocupava y=333–347. O teste agora verifica que a linha inteira cabe no canvas e que a ficha fica à esquerda da mochila, abaixo dos dois painéis de combate.

## Reprodução

Use `pnpm install --frozen-lockfile` e `pnpm dev-nolog --port 18207 --host 127.0.0.1` em um terminal. Com Chromium e os binários do Playwright disponíveis, execute em outro terminal, na raiz do projeto:

```sh
export PREVIEW_URL=http://127.0.0.1:18207
export LOCAL_SIGNAL=1 CHROMIUM_GUEST=1 COOP=1
export ADVENTURE_SHOTS=/tmp/opencode/gri207-shots
mkdir -p "$ADVENTURE_SHOTS"
pnpm exec node --test --test-concurrency=1 __tests__/game-adventure/Adventure{Economy,EconomyTouch,BossHud,EconomyReconnect,PartyInventory,PartyInventoryCoop,CompanionGear,Debug,DebugTouch,Tower,InventoryHud}.browser.test.cjs
WEBGL=1 pnpm exec node --test __tests__/game-adventure/AdventureInventoryHud.browser.test.cjs
INVENTORY_SHOTS="$ADVENTURE_SHOTS" ARENA_SHOTS="$ADVENTURE_SHOTS" pnpm exec node --test --test-name-pattern='dark-dungeon: bag, shopkeeper|frozen-cathedral: drag to the last cell' __tests__/game-arena/Arena.browser.test.cjs
```

`inventoryCanvas.cjs` lê os retângulos do HUD e projeta seus centros para coordenadas do navegador. As operações usam mouse, teclado ou toque. Os testes preparam os itens e os encontros diretamente para isolar os cenários. `partySignal.cjs` substitui a sinalização externa; os dados trafegam por WebRTC real. O ensaio local não mede latência de internet, TURN ou toque em aparelho físico.

Ambiente de gravação: Chromium Linux headless da imagem Playwright `v1.65.1-noble` (revisão 1255), com `playwright-core` do lockfile. O caminho do Chromium foi indicado pelo ambiente do contêiner. Os vídeos são conversões H.264 dos arquivos WebM do Playwright.

## Verificações locais

- `pnpm test __tests__/game-adventure __tests__/game-items __tests__/game-ui __tests__/ui __tests__/game-arena`: 1.249 testes em 91 arquivos.
- `pnpm exec vitest run --changed origin/main`: 2.100 testes em 161 arquivos. Há sobreposição entre as duas execuções.
- `pnpm build-nolog` e `pnpm check:assets`: passaram.
- `pnpm exec tsc --noEmit`: 25 diagnósticos TS6133. A execução sobre a árvore original `0c98316d` produziu os mesmos 25 diagnósticos, com comparação integral após normalizar o prefixo do caminho. `pnpm exec tsc --noEmit --noUnusedLocals false --noUnusedParameters false` passou.
- Playwright: Torre e retorno à partida existente, debug, combate com equipamento, loja, toque, personagens repetidos, poções, checkpoint, cooperação, reconexão e ciclo de vida do HUD. A inspeção visual local usou capturas e amostras de quadros dos vídeos. A avaliação na prévia continua a cargo da mesa.
