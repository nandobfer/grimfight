# Indicadores e moeda

O coração da Aventura (`hud-health`) é a textura do contador de vidas (`lives`). Até existir consumo de vidas, mostra sempre `1`. Os pontos de vida e a mana ficam nas barras de cada personagem.

Na Aventura, `Preloader` carrega coração, caveira e retratos para o canvas. `AdventureHud` utiliza `AdventurePanel.coin` com a animação global de `GoldCoinVisual`. A Torre mantém os contadores React e a âncora de `GoldCoinFx`.

`pnpm atlas:ui` rasteriza os desenhos de `assets-src/ui/` com Sharp e exporta para `public/assets/ui/`. `pnpm atlas:ui --check` valida transparência, margens e equivalência dos PNGs. O índice do quadro determina perspectiva, face, espessura e reflexo da moeda.

`CounterAssets` fornece caminhos e cadência ao exportador, ao React e ao Phaser. `GoldCoinVisual` reutiliza uma animação global. `GoldCoinFx` resolve o centro do contador no mundo e cancela os recursos de cada moeda quando o sprite é destruído. O saldo é atualizado pela cena antes do voo. `GoldCoin` usa passos CSS sobre a mesma folha.
