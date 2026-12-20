# Planta da Aventura

Na [Aventura cooperativa](game-adventure-multiplayer.md), a posição de qualquer aliado vivo ativa a simulação do grupo próximo. As máscaras atuais são combinadas por união bit a bit; a memória sobrevive à perda da fonte. O minimapa mostra a planta inteira com a parte desconhecida encoberta. O anfitrião valida cada abertura e cada ataque a partir do seu autor.

`DungeonEncounters` ordena salas comuns por distância navegável da entrada, distribui grupos por profundidade e escolhe combinações pelo CR das definições reais, relativo ao esqueleto. Os pontos de patrulha ficam no interior das salas. `DungeonNavigation` usa busca ortogonal e varredura do corpo entre pontos. `DungeonOccupancy` coordena a fila com os vizinhos de `CombatProximity`. A revisão de `DungeonGeometry` muda na liberação física da porta e invalida rotas e visão juntas.

`DungeonVisibility` mantém as células visíveis e a descoberta acumulada fora do cache do rig. A posição real determina a visibilidade das criaturas. A cena sincroniza a apresentação depois da física; `DungeonMinimap` mantém o terreno descoberto em memória durante a tentativa. O mapa completo da pausa continua exclusivo da inspeção. Reiniciar recria a descoberta, sem gravá-la no navegador.

`DungeonGenerator.generate` recebe tema, andar, tamanho e seed. Gera um grafo ortogonal conectado com ciclos, define entrada e extremidade do chefe, escava salas e passagens e valida a distância sobre as células. A busca é limitada e guarda o candidato válido mais próximo da faixa do preset. O último candidato usa uma árvore em ordem fixa. Herói e câmera não entram na geração. A formação usa um fluxo local de sorteio separado do acabamento e da topologia.

`DungeonLayout` guarda centros e áreas de sala em células, portas e posições de combate em pixels. `world` converte o centro da célula. Os identificadores de sala são locais à planta. O portão convoca o grupo para a [sala do chefe](game-adventure-expedition.md) e abre após a vitória. A sala anterior é reservada ao recrutamento. `economyLayout` distribui [baús e loja](game-adventure-economy.md) nas salas acessíveis usando o grafo de ligações e as distâncias com o portão selado.

`DungeonGeometry` consolida paredes por linha e mantém o estado das portas da tentativa. `nearby` empresta um buffer somente para a consulta síncrona atual. A abertura usa o relógio de combate. No último quadro são removidos o corpo estático e o obstáculo das consultas, mantendo os controladores ligados à mesma geometria.

`AdventureInput` envia a intenção no comando da tentativa. `AdventureInteraction` escolhe um elemento disponível por alcance, acesso e ponteiro. O clique exige o próprio alvo clicado. Novos interativos devem implementar `Interactive` e entrar no mesmo resolvedor. A interface de pausa usa `adventure-view`, `dungeon-apply` e `dungeon-jump`. A cena valida a configuração e a posição livre antes de aplicar cada intenção. Não há chaves de save da Aventura.
