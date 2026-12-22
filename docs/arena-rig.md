# Arena Rig — autoria e integração

### Covil do Dragão na Aventura

`dragons-lair/adventure.ts` compõe a página adicional a partir da arte da Torre. `normals.ts` fornece o relevo. O exportador gera `dragons-lair-adventure.{png,json}`, `dragons-lair-normal.png` e `dragons-lair-adventure-normal.png`. Compare o SHA-256 da página da Torre e do JSON antes e depois. Só a Aventura solicita o complemento e as normais.

Templo Celestial e Vazio Abissal mantêm as páginas originais da Torre. O exportador combina os materiais de cada página com o `adventure.ts` local e produz as normais das duas páginas para a Aventura. Preserve o alfa dos recortes e verifique também `pnpm previews:arenas --check`.

As páginas complementares das masmorras são geradas por `scripts/build-arena-atlases.ts` a partir das fontes difusas de cada tema. Somente a Aventura carrega o complemento e as duas normais correspondentes. Consulte [Dungeon Rig](dungeon-rig.md).

## Relevo para masmorras

O contrato `Relief` de `scripts/arena-rig/normals.ts` recebe o identificador, as coordenadas locais normalizadas e a cobertura alfa da peça. Descreva a altura pelos contornos do material. Preserve juntas e ferragens ao girar ou animar uma peça. Na Dark Dungeon, `normals.ts` compartilha as travessas da porta com `adventure.ts`. A altura de desgaste e fissuras segue a cobertura dos decalques. Cor e sombra pintada não entram no cálculo.

Exporte com `normalPage` a partir do PNG e JSON já empacotados. A diferença horizontal aponta para a direita e a vertical usa o eixo Y do Light2D, positivo para cima. A amostragem termina na borda de cada quadro. Grave `<id>-normal.png` na mesma página lógica, registre o tamanho no inventário, inclua o arquivo em `vite/pwaInventory.mjs` e `scripts/check-asset-inventory.ts` e carregue a imagem versionada na Aventura. Valide com `pnpm atlas:arenas --check` e `pnpm test DungeonNormals`.

## Pátio de preparação

`pnpm exec node assets-src/arenas/shared/preparation.ts` gera `public/assets/ui/courtyard.png`. Acrescente `--check` para comparar a folha. Ela reúne os quadros do estandarte, a oscilação do sino, barris, mercadorias e a placa de navegação. O `Preloader` carrega a folha uma vez. `ArenaPreparationComposition` recorta lajes, fraturas, desgaste e paredes do tema atual para formar o piso e os degraus fora da grade. A textura adicional é descartada ao sair da preparação, mudar de tema ou redimensionar.

## Miniaturas de Torre Infinita

Depois de gerar os atlas, execute `pnpm previews:arenas` com o Chromium da versão instalada de `playwright-core` (`pnpm exec playwright-core install chromium --only-shell`). Para conferir os arquivos versionados use `pnpm previews:arenas --check` no mesmo ambiente. O script inicia Vite em loopback, usa `compose` e `paintArena` em Chromium sem GPU e codifica WebP com Sharp. A seed inicial, os encaixes e os quadros de repouso vêm do jogo. A verificação acusa imagens ausentes, diferentes ou órfãs em `public/assets/arenas/previews/`. A tela solicita apenas as imagens do tamanho atual com a versão do build.

## Covil do Dragão

Em `assets-src/arenas/dragons-lair/`, `lair.ts` combina os grupos de peças verificando colisões de nomes. `floor.ts` produz as lajes, o desgaste e as marcas de garras. `architecture.ts` posiciona o crânio em `crown`, as costelas nas paredes direcionais `w0…3` e `e0…3`, a rocha de apoio em `column`, os arcos de presas em `garland` e o ouro em `riverBed`. Ao mover uma fenda ou gema no leito, acompanhe a alteração em `atmosphere.ts`: `treasureGleam` usa o mesmo recorte de 24 × 96, com pontas transparentes. As brasas de `dust` são independentes.

`interactives.ts` desenha os pratos suspensos nas extremidades da balança, a placa de caneca e a tampa. A escala vertical da tampa é compensada em torno de y=31 para manter a dobradiça. Confira [a abertura no jogo](evidence/gri-158/README.md).

## Pré-carga e seleção

O `Preloader` solicita o PNG e o JSON de cada tema pelo `versionRuntimeAsset`, com a mesma versão do build. Preserve as duas URLs versionadas ao modificar a pré-carga: um JSON anterior pode omitir peças obrigatórias e interromper a criação da cena, e um PNG anterior pode deslocar recortes mesmo com metadados válidos. As chaves das texturas continuam sendo os IDs dos temas.

Em preparação, no console com a instância `game` da cena Game:

```ts
game.applyArenaTheme({ theme: 'infernal-throne', seed: 42 })
```

A API é síncrona. A seed é um inteiro sem sinal de 32 bits. Uma configuração inválida lança um erro; a composição anterior continua ativa. Reaplicar a mesma seleção reutiliza a imagem. Para mudar tamanho e tema juntos use `game.applyArena(arenas[1], false, { theme: 'dark-dungeon', seed: 9 })`. A geometria nova só entra após validar a formação. A seleção vive na sessão e não altera o save. A progressão por andar poderá chamar a primeira API na preparação.

## Produção

### Vazio Abissal

`assets-src/arenas/abyssal-void/void.ts` reúne as lajes, desgaste e veios de `floor.ts`, os recortes de `architecture.ts`, as três sequências de `atmosphere.ts` e as peças funcionais de `interactives.ts`. As estrelas, as faces quebradas e a fenda ficam nas bordas e na fachada fixas. `starfield` acrescenta estrelas no encaixe de `voidCurrent`, cujos extremos transparentes permitem combinar fases independentes. `riftLight` usa metade da resolução da fachada. Preserve o espaço escuro do relógio no primeiro segmento norte.

`paint` recebe o gesto do mercador e da balança, o movimento da caneca e o deslocamento das duas placas em `slide`. O fecho acompanha a placa esquerda. Mantenha a chegada de itens no centro da boca, livre ao final da abertura. [Conferência no tabuleiro](evidence/gri-157/README.md).

### Contrato compartilhado

O `Preloader` percorre `themes` e aplica `versionRuntimeAsset` ao PNG e ao JSON de cada arena. Os dois usam a mesma versão do build, mantendo o ID da textura. Assim o navegador pode reutilizar o par no mesmo build e busca as novas peças após uma publicação, mesmo quando o endereço da prévia é reutilizado. A validação de quadros e dimensões permanece obrigatória. Veja as reproduções com cache antigo na [GRI-129](evidence/gri-129/README.md#cache-das-arenas) e na [GRI-133](evidence/gri-133/README.md#cache-das-arenas).

Cada tema declara `interactives` e fornece `interactives.ts` em `assets-src/arenas/<tema>`. A função compartilhada `paint` recebe a arquitetura, o comerciante, a ferramenta, a decoração animada e as partes do baú. O atlas usa recortes transparentes no dobro do tamanho lógico. Mantenha a mesma tela e o mesmo pivô em todas as poses: a área de entrada cobre a tela lógica inteira. `compose` assenta as bases na textura estática. `ArenaEstablishment` e `InventoryBag` exibem só a camada móvel, com as mesmas coordenadas e sem física. O baú percorre a sequência de abertura em ambos os sentidos.

`validatePieces` verifica os recursos na exportação e antes da troca em jogo. Para acrescentar um tema, inclua suas fontes no mapa do exportador, execute `pnpm atlas:arenas` e `pnpm atlas:arenas --check`. Confira a leitura das três peças no tabuleiro conforme o [roteiro da GRI-173](evidence/gri-173/README.md).

- `assets-src/arenas/dark-dungeon/stone.ts` monta lajes de `floor.ts` e paredes e cantos de `masonry.ts` sobre o basalto de `materials.ts`. Índices locais determinam lascas e veios. A iluminação pertence à composição da sala. Trono Infernal, Aventura e pátio utilizam as mesmas peças.
- `pnpm atlas:arenas` rasteriza com Sharp, usa o empacotador e o verificador de `scripts/fire-atlas` e escreve uma página por tema em `public/assets/arenas/`. Versione PNG, JSON e [inventário](evidence/gri-109/inventory.json). `pnpm atlas:arenas --check` compara os arquivos sem regravá-los.
- O ID do tema é a chave da textura e o nome dos dois arquivos. `stone0…` são lajes opacas com as juntas pintadas; `n`, `s`, `e`, `w` levam índice de segmento e os cantos combinam duas letras (ex.: `nw`). `wear` e `crack0…3` são camadas transparentes. `dust` e o canal opcional recebem sufixos de 0 a 15, sem repetir a ponta do ciclo. O padding fica fora do recorte.
- `ArenaComposition` emite `Piece` em pixels do mundo: pivô superior esquerdo `(x,y)`, ocupação `w × h`. Cada laje ocupa uma casa. As margens continuam a mesma malha sob as paredes. O eixo do trono passa pelo centro da base, convertido para o pivô do recorte. Respeite `bounds` para os volumes, a área dos NPCs e a reserva do relógio. Nenhuma peça tem corpo ou interação.
- A sequência da seed é dividida entre material, desgaste, fissuras, ornamentos e atmosfera. Não use aleatoriedade da partida. Bordas cumulativas são arredondadas na textura local. A composição opaca inclui o sombreamento e a luz própria do tema, como o brilho dos canais de lava, inclusive em Canvas. A camada comum não acrescenta tochas, luzes pontuais ou halos fixos.
- `ArenaRig` descarta a textura gerada e os sprites da atmosfera após substituição ou saída da cena, mantendo os atlas globais. Qualidade altera a velocidade e a quantidade de partículas da atmosfera sem redesenhar o piso.

### Catedral Congelada

`assets-src/arenas/frozen-cathedral/cathedral.ts` reúne ardósia, arquitetura e atmosfera. O exportador só completa as chaves de `dust` e `crack` ausentes. Forneça a sequência inteira para substituir o material padrão. `riverGlow` controla a cor CSS com alfa do reflexo estático do canal; omiti-la mantém o brilho da lava. As extremidades do canal devem coincidir em RGBA em qualquer fase.

`crownLight` exige `crown` e nomeia uma sequência de 16 quadros transparentes alinhados à fachada. A composição sorteia a fase por último para preservar a sequência dos outros elementos. O Econômico pausa essa camada e o canal e oculta a neve. Veja [as capturas](evidence/gri-153/README.md).

### Floresta Esquecida

`assets-src/arenas/forgotten-forest/forest.ts` reúne o piso, as ruínas e os três ciclos da [clareira](evidence/gri-154/README.md). `dust` traz folhas; `river` encaixa raízes com vaga-lumes e recebe o reflexo verde-dourado de `riverGlow`. As pontas de `rootGlow` têm a mesma seção em todos os quadros. `crownLight` mantém os fachos sobre o portal, inclusive quando o Econômico pausa as animações. A luz dos insetos vem dos pixels do atlas. A arte dos quatro cantos é própria, sem fundo legado.

## Exercício: uma laje lascada

Em `assets-src/arenas/dark-dungeon/floor.ts`, edite a variante `stone3` em `slab()`. Logo antes de `return basalt(`, defina a lasca nas coordenadas locais da laje:

```ts
const notch = i === 3 ? '<path d="M0 0H27L16 4 12 12 0 14Z" fill="#121116" stroke="#383036"/>' : ''
```

No SVG passado a `basalt`, substitua `${facets}</g>` por `${facets}${notch}</g>`. A lasca gira com a pedra. `stones()` já chama `slab()` para esse índice; mantenha a contagem atual. Execute `pnpm atlas:arenas`, `pnpm atlas:arenas --check` e `pnpm test game-arena`. Recarregue o jogo e alterne seeds no painel. Confira também o Trono Infernal e a Aventura, que compartilham o material.

Para outro tema siga `themes/InfernalThrone.ts`: exporte a definição tipada, declare as chaves opcionais `crown`, `column`, `garland`, `river`, adicione a definição à lista de `ArenaThemeRegistry.ts` e a fonte ao mapa de `scripts/build-arena-atlases.ts`. Preloader e painel percorrem a mesma lista. Confira todos os tamanhos com e sem efeitos, em preparação e combate, como nas [evidências](evidence/gri-109/README.md).
## Autoria do Templo Celestial

`assets-src/arenas/celestial-temple/temple.ts` reúne mármore, fissuras e desgaste, colunatas, frisos e peças funcionais. Em `architecture.ts`, o centro do disco fica em (89, 36) na fachada de 178 × 77. `sunbeams` usa meia resolução para a luz difusa, com as coordenadas da fachada reduzidas em conjunto. `skyGallery` mantém céu e parapeitos na camada fixa. O recorte de `clouds` reserva quatro pixels lógicos de cada lado e extremidades transparentes para unir fases diferentes. `dust` e `crack` vêm das fontes locais.

`paint` compõe o balcão, o pavilhão e o relicário. As correntes da balança seguem a inclinação do braço. A tampa projeta a borda frontal em torno da dobradiça fixa na linha 31; confira a abertura, o contador e a entrega em [GRI-156](evidence/gri-156/README.md).

## Autoria da Necrópole

`assets-src/arenas/necropolis/necropolis.ts` reúne o piso, as quatro direções de alvenaria, o mausoléu e os ciclos de névoa e almas. O campo opcional `riverBed` coloca a peça estática `soulNiche` (cavidade e moldura) no mesmo retângulo de cada segmento de `souls`. Os quadros transparentes animam apenas a luz e os fios. Mantenha as pontas do canal invariáveis em RGBA e a cor do reflexo em `Necropolis.ts`. Os cantos recebem alvenaria sem halos; a luz das peças vem dos recortes funcionais. O portal faz parte da fachada estática.

Na autoria offline, `paint` aceita gradientes (`materials`), balcão (`counter`), acessórios (`accessories`) e funções de desenho (`gesture`, `entrance`, `slide`). As duas primeiras recebem fase em radianos e o estado de destaque. `slide` recebe a tampa e a abertura normalizada; na Necrópole só a translação vertical varia. Omissão preserva os padrões da GRI-173. Tamanho, pivô, nomes, sombra e sequência continuam compartilhados. [Conferência no jogo](evidence/gri-155/README.md).

## Aventura

O [Dungeon Rig da Aventura](dungeon-rig.md) reutiliza os materiais da Dark Dungeon e exporta sua arquitetura em página separada.


## Trono Infernal e Necrópole · GRI-187

Trono Infernal e Necrópole reutilizam a página difusa da Torre e acrescentam páginas `-adventure` e normais de ambas as páginas. `ArenaAtmosphere` posiciona os efeitos de parede acima da alvenaria e abaixo das portas. O manifesto de referência para comparar os difusos anteriores está em `docs/evidence/gri-187/arenas.sha256`.
