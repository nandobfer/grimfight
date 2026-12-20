# Planta da Aventura

`DungeonGenerator.generate` recebe tema, andar, tamanho e seed. Gera um grafo ortogonal conectado com ciclos, define entrada e extremidade do chefe, escava salas e passagens e valida a distância sobre as células. A busca é limitada e guarda o candidato válido mais próximo da faixa do preset. O último candidato usa uma árvore em ordem fixa. Herói e câmera não entram na geração. A formação usa um fluxo local de sorteio separado do acabamento e da topologia.

`DungeonLayout` guarda centros e áreas de sala em células, portas e posições de combate em pixels. `world` converte o centro da célula. Os identificadores de sala são locais à planta. O portão é o único acesso à sala vazia do chefe. A sala anterior é reservada ao recrutamento. Loja e tesouros são reservas arquitetônicas sem interação.

`DungeonGeometry` consolida paredes por linha e mantém o estado das portas da tentativa. `nearby` empresta um buffer somente para a consulta síncrona atual. A abertura usa o relógio de combate. No último quadro são removidos o corpo estático e o obstáculo das consultas, mantendo os controladores ligados à mesma geometria.

`AdventureInput` envia a intenção no comando da tentativa. `AdventureInteraction` escolhe um elemento disponível por alcance, acesso e ponteiro. O clique exige o próprio alvo clicado. Novos interativos devem implementar `Interactive` e entrar no mesmo resolvedor. A interface de pausa usa `adventure-view`, `dungeon-apply` e `dungeon-jump`. A cena valida a configuração e a posição livre antes de aplicar cada intenção. Não há chaves de save da Aventura.
