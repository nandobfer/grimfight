# Planta da Aventura

O Covil usa `DragonsLairLayout.rock` e `galleryOffset` na escavação. O centro e os eixos das câmaras ficam livres para guarda, reunião e fuga. `DungeonRig` lê o piso final para desenhar os depósitos de ouro. A decoração não altera navegação, colisão ou visão.

Na A13, `celestial-temple` alinha as galerias e alterna a orientação das colunatas. `abyssal-void` sorteia um corte por quadrante para manter a conexão ao centro da ilha e estreita as travessias. As fendas bloqueiam visão e movimento pela mesma grade das paredes. Não há dano de queda.

`DungeonEncounterBalance` define as faixas, pesos cumulativos de quantidade e orçamentos por zona. `DungeonEncounters` consome um sorteio de quantidade por andar, independente da formação, antes de distribuir os grupos por profundidade navegável. A guarda do tesouro é adicional. Encontros já salvos têm prioridade. [Amostras dos três temas](../docs/evidence/gri-214/README.md).

O gerador aplica a geometria do tema antes de validar a conectividade, inclusive na contingência. Galerias da Catedral e trilhas da Floresta usam o mesmo mapa de células para colisão, inspeção, patrulhas e descoberta. A reserva de tesouro e os encontros consultam a família do registro de masmorras. A câmara mantém a formação coletiva livre nos dois eixos.

Na [Aventura cooperativa](game-adventure-multiplayer.md), a posição de qualquer aliado vivo ativa a simulação do grupo próximo. As máscaras atuais são combinadas por união bit a bit; a memória sobrevive à perda da fonte. O anfitrião valida cada abertura e cada ataque a partir do seu autor.

`DungeonMinimap` consome as alterações da memória uma vez após a replicação. A apresentação compacta recorta a vizinhança no solo e enquadra o andar no cooperativo. A expandida projeta a mesma memória com `mapFit`, mantém os marcadores em gráficos separados e respeita a descoberta parcial. Alternar preserva câmera, movimento e exploração.

`DungeonEncounters` ordena salas comuns por distância navegável da entrada, distribui grupos por profundidade e escolhe combinações pelo CR das definições reais, relativo ao esqueleto. Os pontos de patrulha ficam no interior das salas. `DungeonNavigation` usa busca ortogonal e varredura do corpo entre pontos. `DungeonOccupancy` coordena a fila com os vizinhos de `CombatProximity`. A revisão de `DungeonGeometry` muda na liberação física da porta e invalida rotas e visão juntas.

`DungeonVisibility` mantém as células visíveis e a descoberta acumulada fora do cache do rig. A posição real determina a visibilidade das criaturas. A cena sincroniza a apresentação depois da física; `DungeonMinimap` mantém o terreno descoberto em memória durante a tentativa. O mapa completo da pausa continua exclusivo da inspeção. Reiniciar recria a descoberta, sem gravá-la no navegador.

`DungeonGenerator.generate` recebe tema, andar, tamanho e seed. Gera um grafo ortogonal conectado com ciclos, define entrada e extremidade do chefe, escava salas e passagens e valida a distância sobre as células. A busca é limitada e guarda o candidato válido mais próximo da faixa do preset. O último candidato usa uma árvore em ordem fixa. Herói e câmera não entram na geração. A formação usa um fluxo local de sorteio separado do acabamento e da topologia.

`DungeonLayout` guarda centros e áreas de sala em células, portas e posições de combate em pixels. `world` converte o centro da célula. Os identificadores de sala são locais à planta. O portão convoca o grupo para a [sala do chefe](game-adventure-expedition.md) e abre após a vitória. A sala anterior é reservada ao recrutamento. `economyLayout` distribui [baús e loja](game-adventure-economy.md) nas salas acessíveis usando o grafo de ligações e as distâncias com o portão selado.

`DungeonTreasure` faz uma rolagem na planta definitiva e reserva uma sala terminal afastada da entrada, com preferência por porta. O eixo de aproximação orienta os defensores e o baú. A reserva opcional é compartilhada por encontros, economia e visual; uma retomada usa a reserva gravada. `DungeonVisibility` compacta as máscaras descobertas de piso e faces por sequências de linhas iguais e invalida apenas as células alteradas.

`DungeonGeometry` consolida paredes por linha e mantém o estado das portas da tentativa. `nearby` empresta um buffer somente para a consulta síncrona atual. A abertura usa o relógio de combate. No último quadro são removidos o corpo estático e o obstáculo das consultas, mantendo os controladores ligados à mesma geometria.

`AdventureInput` envia a intenção no comando da tentativa. `AdventureInteraction` escolhe um elemento disponível por alcance, acesso e ponteiro. O clique exige o próprio alvo clicado. Novos interativos devem implementar `Interactive` e entrar no mesmo resolvedor. A interface de pausa usa `adventure-view`, `dungeon-apply` e `dungeon-jump`. A cena valida a configuração e a posição livre antes de aplicar cada intenção. Não há chaves de save da Aventura.
### Oclusão e iluminação da Aventura

Cada face ocupa no máximo a metade próxima da laje. A profundidade diminui na incidência rasante; `faceWeight` calcula a fração iluminada da amostra de borda por origem. Após `restorewebgl`, o atlas reenvia as máscaras ativas na próxima sincronização, inclusive para fontes paradas.

`DungeonFog` guarda a imagem estática de cada laje da janela, as palavras da última visão e memória e o progresso por amostra. Mudanças de porta invalidam a arte da laje. O gradiente simplificado entra na mistura antes da aplicação do fade. A textura circular mantém as lajes em comum nas mesmas posições de memória. Até quatro recortes da textura acompanham a câmera. Uma margem de um texel fora dos recortes copia a borda oposta, inclusive os cantos diagonais, para que a filtragem linear interpole entre vizinhos do mundo nas emendas. Apenas as faixas que entram ou mudam e as cópias correspondentes na margem são escritas no canvas e enviadas por subimagem. Redimensionamento, troca de modo e saltos sem sobreposição recompõem a textura. No atlas de sombras, a penumbra acompanha a menor cobertura original dos vizinhos, sem transmitir luz a amostras bloqueadas.

`DungeonOcclusion` conserva por origem as faixas do piso e projeta os trechos alcançados nas faces contíguas. A revisão física da porta invalida a cobertura. `DungeonVisibility` combina observadores humanos e registra separadamente piso e face. `DungeonFog` restringe a transição ao terreno conhecido e ancora o histórico em coordenadas de mundo. Alvos e disparos continuam consultando a geometria de combate. `syncIndicators` atualiza as luzes após o Arcade e a interpolação. Ao terminar a tentativa, `DungeonLighting.dispose()` libera a extensão do pipeline, as fontes e suas máscaras.


## Trono Infernal e Necrópole

O Trono Infernal tem pontes transitáveis entre canais sólidos e a Necrópole tem criptas recortadas. Ambos seguem o ciclo de economia, portão e escadaria do Dungeon Rig. A lava é decorativa. As marcações de terreno são derivadas da planta, sem sorteio visual no RNG de combate.
