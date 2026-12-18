# GRI-111 — conferência dos equipamentos

![Comparação de Sword, Deathblade e Trinity Force](contact.png)

Linhas: originais reduzidos para comparação, novos PNGs nativos, simulação da fileira equipada, Bow/Warmog/Manazane normalizados e ampliação dos novos pixels. A folha é apenas evidência.

## Reproduzir na prévia

1. Em preparação, posicione três personagens vizinhos. Abra o menu de debug (`<>`), selecione a chave no campo `item` e clique em `spawn` para cada cópia: `sword` três vezes, depois `deathblade`, `trinityforce`, `bow`, `vest`, `warmog` e `manazane`.
2. Abra a mochila. Arraste uma Sword sobre outra. Confira a prévia de Death Blade e solte: o slot apenas reordena. Arraste uma Sword para o personagem central e solte. Leve a segunda ao mesmo personagem. Confira a prévia e solte para obter uma única Deathblade. A Deathblade criada pelo debug continua na mochila.
3. Equipe Trinity Force e a Sword restante. Confira os três ícones sobre as barras. Abra a ficha, clique na Sword e confira a volta à mochila. Equipe novamente. Inicie o combate.
4. Para verificar rolagem, adicione mais componentes até exceder três linhas. Use roda ou arraste o fundo do painel. Teste um slot parcialmente coberto no limite superior; a parte sob o cabeçalho não deve responder.

## Capturas do navegador

`check.mjs` roda contra `pnpm dev-nolog --port 7111` a partir desta pasta, com Playwright disponível no ambiente externo. `GF_URL` substitui a URL. Usa Chromium em desktop WebGL e emulação móvel Canvas com eventos de toque via CDP. O cenário prepara as unidades e chama `spawnItem` como o debug. Histórico usa um registro local de teste e a bigorna recebe uma oferta controlada pelo EventBus. As interações de arraste são feitas sobre o canvas. O script mede imagens React e sprites equipados; o canvas inteiro acompanha a escala FIT.

Com `REVIEW=1`, o roteiro confere [as oito receitas ao toque em 360×390](touch-recipe-360x390.jpg), incluindo os limites de cada imagem. No desktop, coloca duas unidades na mesma coluna em fileiras consecutivas e enche os slots da unidade de trás. Verifica a [recusa de Trinity Force](desktop-refused.jpg) e a [fusão válida de Sword](desktop-preview-adjacent.jpg), medindo o ícone contra as unidades e o contador visível.

Na revisão móvel (`REVIEW=1 MODE=touch`), use `HEIGHT=200` para verificar [as oito receitas em 360×200](touch-recipe-360x200.jpg). O roteiro mede cada ícone contra a janela e o painel. Com `HEIGHT=160`, a [lista excede a altura disponível](touch-recipe-360x160.jpg): solte o toque, deslize a dica para cima até [a última receita](touch-recipe-360x160-end.jpg) e toque fora para fechar. O roteiro reproduz esses gestos no Chromium e verifica a última linha completa.

Ainda em 360×160, fixe a dica da Sword novamente e pressione Espaço sem tocar fora. O roteiro confirma que a mochila fecha e que o painel interativo sai do DOM [ao entrar em combate](touch-battle-360x160.jpg).

Com `RELOAD=1`, após a fusão, o roteiro salva, recarrega, continua a partida e verifica a Deathblade equipada e a Sword restante. Em seguida preenche a mochila para testar a roda do mouse e o arraste da barra por toque.

| Estado | [Desktop](desktop.json) | [Toque](touch.json) |
|---|---|---|
| Mochila | [abrir](desktop-bag.jpg) | [abrir](touch-bag.jpg) |
| Receitas | [abrir](desktop-recipe.jpg) | [abrir](touch-recipe.jpg) |
| Prévia na mochila | [abrir](desktop-preview-bag.jpg) | [abrir](touch-preview-bag.jpg) |
| Prévia sobre a unidade | [abrir](desktop-preview-hero.jpg) | [abrir](touch-preview-hero.jpg) |
| Fusão | [abrir](desktop-merged.jpg) | [abrir](touch-merged.jpg) |
| Após recarregar | [abrir](desktop-reload.jpg) | [abrir](touch-reload.jpg) |
| Rolagem | [abrir](desktop-scroll.jpg) | [abrir](touch-scroll.jpg) |
| Equipados | [abrir](desktop-equipped.jpg) | [abrir](touch-equipped.jpg) |
| Ficha | [abrir](desktop-sheet.jpg) | [abrir](touch-sheet.jpg) |
| Histórico | [abrir](desktop-history.jpg) | [abrir](touch-history.jpg) |
| Bigorna | [abrir](desktop-anvil.jpg) | [abrir](touch-anvil.jpg) |
| Combate | [abrir](desktop-battle.jpg) | [abrir](touch-battle.jpg) |
