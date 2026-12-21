# Aventura · Masmorras

O lobby usa `DungeonThemeRegistry` para limitar a seleção e obter a identidade da arena. A expedição mantém o tema e a seed-base ao descer; a retomada usa a configuração persistida. A Dark Dungeon permanece como padrão.

[A09](game-adventure-heroes-a09.md) acrescenta os heróis de alcance e a prévia `?preview=a09`. Só essa prévia permite fechar uma porta comum desocupada.

O [lote A10](game-adventure-heroes-a10.md) acrescenta suportes, transformações, invocações e Destiny. A prévia `/?preview=a10` tem armazenamento próprio.

O diamante marca um encontro opcional depois da descoberta. O baú aceita a mesma interação dos comuns, mesmo com defensores em combate. A [expedição](game-adventure-expedition.md) grava o andar em andamento no navegador da autoridade desde o início da exploração. A seleção permite continuar sozinho ou reunir o grupo. Layout, papéis e decisões do anfitrião estão em [lobby e seleção de herói](game-adventure-lobby.md).

O coração do `AdventureHud` indica uma vida provisória fixa do herói local, inclusive durante observação e reanimação. O card local usa `AdventureScene.publish` e os aliados usam a formação. As barras mostram `atual/máximo (percentual%)` no mesmo desenho que atualiza o preenchimento, com a convenção numérica de Character. O escudo ocupa um segmento próprio e fica fora da conta. A faixa de experiência do herói fica na borda inferior do card, e o aviso de ganho aparece por instantes na área de mensagens, acima do aviso visível, sem cobrir herói nem cards; quando o HUD, a mochila aberta (com inspetor ou loja) ou os controles de toque (a reserva fixa e os limites reais dos direcionais flutuantes ativos) cobrem esse ponto, `AdventureHudLayout.alertSpot` escolhe o ponto livre mais próximo; iniciar um direcional com o aviso visível redesenha o HUD para reavaliar a posição.

O HUD é o mesmo no desktop e no mobile (GRI-217): cantos fixos e um único fator de escala, `hudScale`, calculado pelo menor lado da tela em `AdventureHudLayout`, sem pontos de quebra. Só mudam a escala e a forma de abrir o detalhe (mouse ou toque). Os contadores (andar, vidas, ouro e o ≡ da pausa) ficam numa faixa no canto superior direito, só com ícone e número; o nome de cada um está na dica. O herói fica no canto superior esquerdo com retrato, anel de habilidade (`abilityRing`), vida e mana com números e a faixa de XP; nome, nível e habilidade ficam na dica e na ficha Character (C). O chefe não tem quadro: nome discreto e barra fina abaixo dos contadores, que terminam na base do card do herói, cor por fase e uma marca no limite de `bossBalance.enrage`; durante a luta não há números, fase, dano nem nome de golpe — só o telegraph no chão indica o ataque. Em retrato estreito, a barra vai para a faixa livre ao lado do herói. Os aliados usam cards de tamanho fixo em coluna abaixo do herói, com retrato pequeno e barras finas com números; nome, nível e estado ficam na dica, e o aliado caído aparece com o retrato em cinza (textura derivada por luminância, porque o renderizador Canvas ignora tint). Uma segunda coluna só entra quando a mochila aberta deixa pouca altura; se a mochila deixar menos largura que um card, o card perde o retrato e mantém os números. Os traits ficam recolhidos numa pílula de tamanho fixo com a contagem dos ativos; tocar ou clicar abre a lista paginada dos ativos (`AdventureHudPresentation.traitPages`), à esquerda da mochila e do minimapa; um efeito maior que a página continua na seguinte, sem cortes. A lista fecha pela pílula, pelo × ou quando um painel cobre o mundo. A pílula pisca por instantes quando um trait sobe de estágio (`traitRises`). Na luta contra o chefe, grupo, pílula e minimapa ficam semitransparentes (`secondaryAlpha`, `mapAlpha`), enquanto herói, chefe, lista aberta e avisos continuam opacos. Os avisos (`e.warning`, inclusive a vitória e as falhas de gravação) somem sozinhos por `MessageFade`; `ExpeditionRuntime` conta cada publicação (`warned`), então o mesmo texto volta quando uma nova tentativa falha, sem renascer a cada redesenho; estados bloqueantes, a reanimação e o recrutamento permanecem. `AdventureHudLayout` reserva espaço para a mochila, os controles e os painéis abertos.

`AdventureScene` cria `AdventureHud` e `AdventureInventoryHud` por tentativa. Os dois recebem a visão da partida e a carteira local, compensam o zoom e liberam objetos e assinaturas em `cleanup`. `AdventureHudNavigation` prioriza confirmações, ficha, mapa e menu. `AdventureHudPointer` projeta os gestos no canvas e mantém as capturas enquanto a simulação está pausada. Ao confirmar a saída, o HUD solicita a gravação final do andar e, se ela falhar, exibe o aviso e só sai após nova confirmação. [Interações de itens](game-adventure-items.md).

O [ciclo de expedição](game-adventure-expedition.md) coordena portão, chefe, reanimação, vitória e descida. A inspeção de salas fica restrita às prévias.

Veja [grupo e recrutamento](game-adventure-party.md). `AdventureScene.party` preserva os participantes humanos da sessão; `formation` controla os companheiros e a composição. A derrota depende só dos humanos.

Veja [economia da expedição](game-adventure-economy.md) e [compatibilidade de equipamentos](game-adventure-items.md). O painel bloqueia comandos do portador durante a exploração. Esc fecha primeiro o painel.

`AdventureTouchInput` reserva um ponteiro por direcional. `AdventureInput.sample` combina os vetores com teclado e mouse no comando normal; a ação de `AdventureView` vem de `interaction.near` e usa o mesmo comando da tecla E. Mudanças de fase, foco e orientação limpam as capturas. Veja [PWA](game-pwa.md).

O [lobby e a sessão cooperativa](game-adventure-multiplayer.md) precedem a cena. Cada participante tem seu `AdventureEncounter`, `AdventureController` e projeção. A pausa por perda de foco e a inspeção descritas abaixo são exclusivas do solo.

`AdventureUi` mantém as ferramentas de prévia e debug e encaminha `adventure-exit` ao aplicativo. Trocar de herói ou sair desmonta o jogo. O menu da partida e as confirmações são desenhados pelo Phaser, com atualização explícita ao receber entrada mesmo durante a pausa solo.

`AdventureScene` reaproveita os serviços de combate de `Game`. `PlayerTeam.addCombatant` registra a unidade no grupo sem operações de preparação. A [experiência coletiva](game-adventure-experience.md) determina o nível da expedição. A [masmorra](game-dungeon.md) distribui os monstros do registro com CR de base. A cena não lê o progresso da Torre.

`AdventureInput` combina teclado e ponteiro bruto. No início de cada passo, `cameraView` calcula o retângulo visível e `project` reconverte o ponteiro usando esse retângulo e o tamanho CSS do canvas. A mira nula é o vetor zero. Cada comando informa em `aimSource` se a direção veio do mouse ou do direcional de mira do toque; o direcional ativo prevalece sobre o mouse, o que permite alternar os dois no mesmo aparelho. `AdventureEncounter` aceita comandos em ordem crescente para o participante e a tentativa atuais. Perder foco pausa a cena e limpa a entrada; somente uma ação explícita retoma.

No toque, `AdventureHudPointer` prioriza interfaces e mochila, depois a ação contextual e por fim o espaço livre. Cada direcional pertence ao ponteiro que o iniciou; a metade inicial define movimento ou mira até a soltura. `AdventureTouchInput` guarda base e vetor. `AdventureHudLayout` reserva espaço para os painéis; `AdventureTouchLayout` posiciona a ação em relação à última base da mira no canvas útil, sem descontar novamente as áreas seguras. Interrupções e painéis cancelam gestos; o mapa permite manter o movimento.

Os direcionais ficam abaixo dos controles interativos. O HUD reserva a base ativa de movimento ao posicionar a ação. Enquanto o toque no botão continua válido para o mesmo alvo, o desenho e a área de toque mantêm a posição inicial. A nova posição entra em uso na soltura ou no cancelamento. `ExpeditionRuntime` verifica a disponibilidade de reanimação tanto para oferecer a ação quanto para iniciá-la. O convidado usa o progresso replicado enquanto a reanimação estiver em curso; uma interrupção permite oferecer a ação de novo se o aliado continuar elegível.

`AdventureInteraction` seleciona o alvo local. O botão exibe seu verbo e o toque direto exige soltura breve no mesmo objeto sem arraste. A referência capturada acompanha a intenção até a resolução do comando na cena. A troca do objeto cancela o toque mesmo se o texto continuar igual. Essa referência só existe no cliente; a ativação continua passando pela autoridade da economia, sem dados novos na rede ou no save.

`AdventureController` aplica velocidade no Arcade e orienta o rig com `faceCurrentDirection`. `selectTarget` recebe o grupo adversário e filtra por vida, visibilidade, alcance, cone e cobertura antes de comparar alinhamento e distância. A margem só vale para um alvo ainda elegível. `DungeonGeometry` fornece a colisão, visão e proteção contra dano secundário de `Explosion`.

`AdventureEnemy` dirige o mesmo combate de `Creature` na Aventura. `AdventureEnemyBehavior` guarda uma cópia da última posição vista e acompanha o prazo de busca pelo relógio de combate. Os vizinhos do grupo podem receber um alerta local, mas precisam de contato próprio para atacar. Ao perder a pista ou sair do território, o monstro volta sem recuperar vida. `AdventureEnemySimulation` suspende o deslocamento e as decisões dos grupos distantes sem desativar os corpos, destruir projéteis ou reiniciar recursos. A reentrada invalida os caminhos.

`AdventureScene` mantém um anel de ataque básico no chão, abaixo das coberturas. Ele acompanha a posição do herói após a física e só redesenha a circunferência quando `calculateAttackRange()` muda. O anel indica distância mesmo sem mira; o marcador de alvo confirma a elegibilidade. Pausa e resultado ocultam o anel. A limpeza da tentativa destrói o desenho e remove a assinatura de `POST_UPDATE`.

`AdventureCombat` captura o alvo ao iniciar o golpe. A soltura consome a ação uma vez e revalida o alvo original. O projétil já lançado segue sua trajetória. Mana cheia é reavaliada durante a regeneração; Maximus pode se proteger sem alvo, e os outros heróis esperam uma mira válida ou o alvo automático descrito abaixo. A trava do escudo pertence ao próprio kit.

### Ataque automático corpo a corpo

O controlador humano classifica o herói pelo `baseAttackRange` do perfil registrado, com o mesmo `heroRange` do catálogo; o alcance efetivo continua vindo de `calculateAttackRange()`. Heróis à distância, inclusive nas posturas de Helyna, só atacam pela mira.

Para um herói corpo a corpo, a escolha automática fica liberada quando a mira é nula ou veio do mouse. Um direcional de mira do toque apontado para outro lugar a bloqueia. A prioridade é:

1. a reação adjacente própria do kit (Freud);
2. o alvo da mira manual (`selectTarget`);
3. o alvo atual, enquanto continuar alcançável;
4. o inimigo alcançável mais próximo, com desempate por ID (`nearestTarget`).

`autoReachable` aplica enquadramento, vida, visibilidade (ou a percepção individual do cooperativo), alcance do ataque básico e cobertura. O herói vira para o alvo automático mesmo caminhando no sentido oposto; o movimento continua com o jogador. `eligible` e `aimed` aceitam a mesma regra, de modo que a soltura revalida a vítima capturada: um toque que passa a mirar fora descarta o golpe, o mouse no vazio não. As habilidades usam o alvo automático somente dentro do alcance básico; investidas e saltos contra inimigos mais distantes exigem a mira. Comando ausente, expirado, pausa ou painel aberto impedem a escolha automática.

A derrota fecha a janela de dano pelo estado `idle` e pausa a cena. Eliminar os inimigos mantém a exploração, os tiros em voo e os efeitos ativos. Reiniciar descarta os controles, texturas e vínculos, recria os grupos e abre outra tentativa na mesma planta. Para reproduzir, veja [GRI-177](../docs/evidence/gri-177/README.md).
