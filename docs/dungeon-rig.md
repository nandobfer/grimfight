# Dungeon Rig · Masmorras da Aventura

### Covil do Dragão

`DragonsLairLayout` recorta os cantos e desloca a passagem antes da porta. Preserve a sobreposição de duas células na curva. O teste `widePaths` percorre interseções de quatro ladrilhos livres até o centro de cada sala. O desenho usa a malha final para posicionar garras, ouro e reflexos. O crânio ocupa uma única imagem no perímetro da câmara. Confira a reserva na seed `186`, tamanho Pequena.

No Templo Celestial, as colunas usam a máscara de pilar isolado. As galerias abrem vistas para as nuvens. No Vazio Abissal, `channels` marca as bordas recortadas e os vãos das pontes. O material dessas células depende do tema: estrelas e corrente violeta no Vazio, lava no Trono. A animação nunca abre uma passagem na grade.

`DungeonThemeRegistry` limita a seleção às arenas jogáveis. A Catedral possui galerias alinhadas, pilares e uma nave central livre. A Floresta alterna trechos estreitos e clareiras com contornos recortados. O inspetor desenha as células escavadas. Ao alterar uma câmara, preserve o espaço da formação nas duas orientações de entrada e a passagem até a escada.

O piso com diamante acompanha a reserva opcional de `DungeonTreasure`. O baú especial usa os quadros do baú comum com gema turquesa e borda dourada em `DungeonEconomyVisuals`. A gema acompanha a visibilidade do objeto e perde intensidade quando saqueado. O minimapa só desenha o losango após descobrir a célula. A retomada salta para o último quadro do baú já aberto.

O centro da sala `chefe` ancora a decoração desenhada em `ExpeditionRuntime.room`. A escada ao norte se torna interativa após a vitória. O portão usa os quadros existentes e mantém colisão até a abertura.

Toque no minimapa ou use **M** ou **Tab** para consultar o andar explorado. A movimentação e a mira continuam ativas. O mapa não aceita comandos de interação com o cenário. Feche pelo **×**, **Esc** ou por qualquer um dos dois atalhos.

No [cooperativo](adventure-multiplayer.md) o anfitrião configura a planta no lobby. A visão dos vivos é compartilhada e o minimapa mostra os aliados em azul. As opções de inspeção, salto e mudança de planta durante a partida são exclusivas do solo.

Em **Jogar → Aventura**, escolha um tamanho e informe uma seed para repetir uma planta. A geração v1 usa lajes de 64 px. Em **Pausa → Inspecionar planta**, consulte a distância ortogonal até o portão, altere os parâmetros e aplique a seed para reiniciar. O círculo azul marca o herói. As espadas marcam a antessala e a coroa identifica a sala vazia além do portão. O salto de inspeção usa uma posição livre na área escolhida.

## Exploração

O ponto verde na antessala descoberta indica um aliado disponível. Aproxime-se e pressione **E** ou clique no personagem. O recruta usa a animação de espera do atlas e só ganha corpo físico após a contratação. A equipe automática atravessa portas abertas. A visão e a descoberta de salas dependem dos humanos.

**E** ou clique interage com o objeto próximo. A loja aparece em verde no minimapa, os baús disponíveis em dourado e os saqueados em cinza, após a descoberta. Os ícones de itens só aparecem no mundo sob visão. `DungeonEconomyVisuals` sobrepõe base e quadros do Arena Rig pelo pivô do tema. O baú fica no último quadro após abrir. A reposição integral aplica o estado final imediatamente. Veja [capturas](evidence/gri-180/README.md).

Durante a exploração, a luz acompanha o herói e a névoa cobre o que ele ainda não viu. O minimapa mantém o norte para cima. A seta dourada indica sua direção, pontos vermelhos indicam inimigos à vista e o cobre marca portas fechadas. Uma passagem aberta fica marcada em verde. A descoberta dura até reiniciar. Para despistar uma patrulha, passe por uma esquina e continue andando enquanto os monstros investigam a última posição conhecida.

## Produção de arte

Para a Catedral e a Floresta, `assets-src/arenas/shared/sanctuary.ts` compõe as paredes sobre os recortes direcionais da arena selecionada, com portas e ornamentos de gelo ou madeira. O exportador gera `<tema>-adventure` e as normais das duas páginas. `DungeonRig` resolve coluna, guirlanda, fachada e luz animada pela arena. Veja [validação](evidence/gri-186/README.md).

Edite `assets-src/arenas/dark-dungeon/adventure.ts`. `pnpm atlas:arenas` gera a página `dark-dungeon-adventure` e o inventário de GRI-109. Confira com `pnpm previews:arenas --check` e `pnpm atlas:arenas --check`. O complemento é carregado apenas na Aventura. Os quadros das portas mostram as duas folhas deslizando até os batentes; o sufixo `v` indica passagem no sentido leste-oeste. As máscaras de parede usam os bits norte, leste, sul e oeste em ordem crescente, indicando os lados voltados ao piso.

## Composição

Cada chamada a `material()` seleciona as peças das duas texturas. O compositor desenha a normal no mesmo recorte que o difuso e associa a tela auxiliar ao `CanvasTexture` com `setDataSource`. Portas usam a página normal do complemento, inclusive durante a abertura. O filtro de vizinho mais próximo mantém a pixel art. A memória usa a cópia estática de `recall()` e nunca armazena o resultado iluminado.

## Luz e descoberta

Em WebGL Normal e Alto, `AdventureLight2D` estende o shader do Phaser. Cada luz consulta a própria região do atlas de sombras antes da soma. Para atualizar o Phaser, confira o trecho substituído em `DungeonLightShader` e rode `AdventureLightPixels.browser.test.cjs` contra o servidor de desenvolvimento. O teste mede os dois lados de uma porta fechada e aberta. Em Canvas e Econômico os gradientes de cada humano são recortados pela mesma cobertura. Veja o [roteiro de validação](evidence/gri-206/README.md).

`DungeonRig` desenha blocos de 8 × 8 lajes em duas camadas de 512 px. O alcance fica entre piso e alvenaria. A decoração depende da coordenada global e da seed artística; poeira e portas são sprites separados. A câmera mantém uma margem de antecipação; regiões antigas saem do cache por ordem de uso. As texturas são descartadas no reinício e na saída. O índice físico independe do cache. Veja [contratos](../aicontext/game-dungeon.md) e [evidências](evidence/gri-177/README.md).

As máscaras de paredes usam os cursos direcionais do basalto da [Masmorra](arena-rig.md), gerados junto com a arena por `pnpm atlas:arenas`.


## Trono Infernal e Necrópole · GRI-187

`DungeonLayout.bridges` identifica piso transitável, `channels` identifica células sólidas de lava e `horizontalChannels` orienta sua animação. A escavação das criptas recorta a sala antes da validação. Navegação, visão, minimapa e colisão consultam a mesma grade. Lava e almas são decoração sem dano.
