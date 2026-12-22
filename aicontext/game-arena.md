# Arena

`ArenaPreparationLayout` parte do perímetro e projeta as entradas no enquadramento combinado. `Game.reframe` usa a mesma câmera para campo, fachadas e pátio. Nas telas amplas, os grupos ocupam as laterais; em retrato, o piso avança abaixo da muralha. A profundidade do piso compacto e a escala das figuras são calculadas separadamente a partir da mesma referência. As ofertas ocupam duas fileiras. Abrir ou recolher grupos preserva a projeção. A extensão usa a paleta e as peças do tema ativo e não participa da física. Ver [preparação](game-preparation-ui.md).

Covil do Dragão (`dragons-lair`): o crânio, as presas, as costelas e o tesouro são fixos. `ArenaAtmosphere` sobrepõe `treasureGleam` às fendas de `treasureBed` e distribui brasas em `dust`. `DragonsLair.ts` declara o reflexo dourado e os encaixes dos controles comuns. A tampa gira em torno da dobradiça sem deslocar o destino da entrega.

Vazio Abissal (`abyssal-void`) usa um perímetro estrelado com plataforma de basalto, `shatteredRing`, `floatingMonolith` e `orbitingShards`. `ArenaAtmosphere` anima `dust`, `voidCurrent` sobre `starfield` e `riftLight`. O reflexo do canal e os encaixes vêm de `AbyssalVoid.ts`. As placas do cofre se afastam nos quadros exportados; `ChestAnimation` conduz a abertura reversível e `InventoryBag` mantém a entrega na boca fixa.

O `Preloader` percorre o catálogo e aplica `versionRuntimeAsset` ao PNG e ao JSON de cada arena. Ambos usam a versão do build para que uma publicação renove o par e a mesma publicação possa reutilizar o cache. `ArenaRig` mantém a validação das peças antes de compor o cenário.

Templo Celestial (`celestial-temple`) mantém `sunDisc`, `marbleColumn`, `blueDrape` e `skyGallery` na camada fixa. `ArenaAtmosphere` controla `clouds`, `dust` dourado e `sunbeams`. `CelestialTemple.ts` declara o reflexo azul, as placas e os encaixes do relicário. Loja, taverna e bolsa reutilizam os controladores comuns; a tampa gira nos quadros exportados, com o destino `mouth` fixo durante o voo.

Necrópole (`necropolis`) declara `mausoleum`, `ossuary` e `fetters` na composição fixa. `dust` reproduz a névoa e `river` anima `souls` sobre o reflexo verde de `riverGlow`. O mercador, a cripta e o sarcófago usam os controladores comuns; a translação rígida da tampa já está nos quadros exportados. O destino do voo é o ponto `mouth` da base, independente da posição da tampa.

A Floresta Esquecida (`forgotten-forest`) usa `dust` para folhas, `river` para raízes com vaga-lumes, `riverGlow` para os reflexos e `crownLight` para a luz da copa. `ArenaAtmosphere` controla as fases e o descarte. A decoração fica no perímetro e não cria luzes individuais, corpos ou áreas de interação.

A Catedral Congelada (`frozen-cathedral`) usa o catálogo compartilhado, neve em `dust`, cristais em `river` e luz filtrada em `crownLight`. A luz acompanha o recorte de `crown` e o ciclo de qualidade e descarte de `ArenaAtmosphere`. `riverGlow` afeta a composição estática.

`Game` resolve `towerArena` a partir de `progress.configuration` antes de montar `ArenaGeometry`. `ArenaRig`, loja, taverna e baú usam a aparência efetiva da cena. `Game.applyArenaTheme` valida e vincula os quadros antes de liberar a composição anterior. Durante o debug a aparência pode variar sem alterar a configuração persistida. O RNG visual é independente da simulação.

`Game.update` avança os quadros decorativos conforme o perfil e mantém os gestos e a tampa independentes da atmosfera. O tamanho controla o contador. O tema determina o espaço reservado ao cronômetro. Encaixes vêm de `ArenaAnchors` e `ArenaInteractiveLayout`. `ArenaCanvas` compartilha a pintura do cenário com o exportador de [miniaturas](../docs/arena-rig.md).

`systems/Arena/ArenaDefinition` separa aparência, dimensões e política de capacidade. A divisão horizontal `enemyRows` é exclusiva: as primeiras linhas são inimigas, todas as outras são aliadas. `ArenaGeometry` deriva as faces internas, paredes e o `BoardGeometry` consumido por `Grid`, `BoardPlacement` e `EnemyPlacement`. A textura é saída do renderizador. Câmera e tamanho CSS só afetam apresentação e entrada. Use a posição confirmada para faixas de preparação e a posição atual para consultas de combate.

`ArenaTransition` valida os dois times, reserva destinos em lote e só depois resolve conflitos. `Game.applyArena` coordena o reinício em preparação com `ArenaDebugSession`. A captura serializa DTOs em memória; ao reiniciar a cena, os sistemas normais leem esses dados pelo `RunPersistence`. As escritas da partida ficam suspensas. A próxima troca recaptura o estado vivo, inclusive compras e recompensas. O replay do encontro conserva a semente, o limite de origem e o estado aleatório anterior à geração. A saída lê o armazenamento vigente; se o progresso mudou, não reutiliza o encontro anterior. A restauração do gerador ocorre depois da montagem da cena.

O tema também decide quais espécies das masmorras a Torre sorteia (ver [monstros](game-monsters.md)). Trocar o tema ou o tamanho nunca refaz o encontro já gerado: o andar atual mantém seus monstros e só os próximos seguem a arena visível. Sair do teste de tamanho devolve o encontro original. Trocar apenas o tema não isola a partida, então um andar gerado e salvo nesse estado conserva os monstros do tema testado até ser vencido.

O teste jogável é distinto de soak e crowd. O segundo pode usar a geometria ativa com um checkpoint da preparação e formação própria. Para incluir um preset, registre a definição validada em `ArenaPresets`, confira encaixe de corpos e decoração e estenda os testes de geometria, ocupação e transição. Veja [roteiro e evidências](../docs/arenas.md).

A Masmorra, o Trono Infernal e as paredes de Aventura compartilham o material modular de `assets-src/arenas/dark-dungeon`. Após alterar as peças, regenere também as miniaturas.
