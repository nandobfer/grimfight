# Aventura · Masmorras

O lobby usa `DungeonThemeRegistry` para limitar a seleção e obter a identidade da arena. A expedição mantém o tema e a seed-base ao descer; a retomada usa a configuração persistida. A Dark Dungeon permanece como padrão.

[A09](game-adventure-heroes-a09.md) acrescenta os heróis de alcance e a prévia `?preview=a09`. Só essa prévia permite fechar uma porta comum desocupada.

O [lote A10](game-adventure-heroes-a10.md) acrescenta suportes, transformações, invocações e Destiny. A prévia `/?preview=a10` tem armazenamento próprio.

O diamante marca um encontro opcional depois da descoberta. O baú aceita a mesma interação dos comuns, mesmo com defensores em combate. A [expedição](game-adventure-expedition.md) grava o andar em andamento no navegador da autoridade desde o início da exploração. A seleção permite continuar sozinho ou reunir o grupo. Layout, papéis e decisões do anfitrião estão em [lobby e seleção de herói](game-adventure-lobby.md).

O coração do `AdventureHud` indica uma vida provisória fixa do herói local, inclusive durante observação e reanimação. O card local usa `AdventureScene.publish` e os aliados usam a formação. As barras mostram `atual/máximo (percentual%)` no mesmo desenho que atualiza o preenchimento, com a convenção numérica de Character. O escudo ocupa um segmento próprio e fica fora da conta. A faixa de experiência do herói fica na borda inferior do card, e o aviso de ganho ocupa a linha da habilidade (ou o título, em cards sem essa linha). `AdventureHudLayout` reserva espaço para a formação, os controles e os painéis abertos.

`AdventureScene` cria `AdventureHud` e `AdventureInventoryHud` por tentativa. Os dois recebem a visão da partida e a carteira local, compensam o zoom e liberam objetos e assinaturas em `cleanup`. `AdventureHudNavigation` prioriza confirmações, ficha, mapa e menu. `AdventureHudPointer` projeta os gestos no canvas e mantém as capturas enquanto a simulação está pausada. Ao confirmar a saída, o HUD solicita a gravação final do andar e, se ela falhar, exibe o aviso e só sai após nova confirmação. [Interações de itens](game-adventure-items.md).

O [ciclo de expedição](game-adventure-expedition.md) coordena portão, chefe, reanimação, vitória e descida. A inspeção de salas fica restrita às prévias.

Veja [grupo e recrutamento](game-adventure-party.md). `AdventureScene.party` preserva os participantes humanos da sessão; `formation` controla os companheiros e a composição. A derrota depende só dos humanos.

Veja [economia da expedição](game-adventure-economy.md) e [compatibilidade de equipamentos](game-adventure-items.md). O painel bloqueia comandos do portador durante a exploração. Esc fecha primeiro o painel.

`AdventureTouchInput` reserva um ponteiro por direcional. `AdventureInput.sample` combina os vetores com teclado e mouse no comando normal; a ação de `AdventureView` vem de `interaction.near` e usa o mesmo comando da tecla E. Mudanças de fase, foco e orientação limpam as capturas. Veja [PWA](game-pwa.md).

O [lobby e a sessão cooperativa](game-adventure-multiplayer.md) precedem a cena. Cada participante tem seu `AdventureEncounter`, `AdventureController` e projeção. A pausa por perda de foco e a inspeção descritas abaixo são exclusivas do solo.

`AdventureUi` mantém as ferramentas de prévia e debug e encaminha `adventure-exit` ao aplicativo. Trocar de herói ou sair desmonta o jogo. O menu da partida e as confirmações são desenhados pelo Phaser, com atualização explícita ao receber entrada mesmo durante a pausa solo.

`AdventureScene` reaproveita os serviços de combate de `Game`. `PlayerTeam.addCombatant` registra a unidade no grupo sem operações de preparação. A [experiência coletiva](game-adventure-experience.md) determina o nível da expedição. A [masmorra](game-dungeon.md) distribui os monstros do registro com CR de base. A cena não lê o progresso da Torre.

`AdventureInput` combina teclado e ponteiro bruto. No início de cada passo, `cameraView` calcula o retângulo visível e `project` reconverte o ponteiro usando esse retângulo e o tamanho CSS do canvas. A mira nula é o vetor zero. `AdventureEncounter` aceita comandos em ordem crescente para o participante e a tentativa atuais. Perder foco pausa a cena e limpa a entrada; somente uma ação explícita retoma.

No toque, `AdventureHudPointer` prioriza interfaces e mochila, depois a ação contextual e por fim o espaço livre. Cada direcional pertence ao ponteiro que o iniciou; a metade inicial define movimento ou mira até a soltura. `AdventureTouchInput` guarda base e vetor. `AdventureHudLayout` reserva espaço para os painéis; `AdventureTouchLayout` posiciona a ação em relação à última base da mira no canvas útil, sem descontar novamente as áreas seguras. Interrupções e painéis cancelam gestos; o mapa permite manter o movimento.

Os direcionais ficam abaixo dos controles interativos. O HUD reserva a base ativa de movimento ao posicionar a ação. Enquanto o toque no botão continua válido para o mesmo alvo, o desenho e a área de toque mantêm a posição inicial. A nova posição entra em uso na soltura ou no cancelamento. `ExpeditionRuntime` verifica a disponibilidade de reanimação tanto para oferecer a ação quanto para iniciá-la. O convidado usa o progresso replicado enquanto a reanimação estiver em curso; uma interrupção permite oferecer a ação de novo se o aliado continuar elegível.

`AdventureInteraction` seleciona o alvo local. O botão exibe seu verbo e o toque direto exige soltura breve no mesmo objeto sem arraste. A referência capturada acompanha a intenção até a resolução do comando na cena. A troca do objeto cancela o toque mesmo se o texto continuar igual. Essa referência só existe no cliente; a ativação continua passando pela autoridade da economia, sem dados novos na rede ou no save.

`AdventureController` aplica velocidade no Arcade e orienta o rig com `faceCurrentDirection`. `selectTarget` recebe o grupo adversário e filtra por vida, visibilidade, alcance, cone e cobertura antes de comparar alinhamento e distância. A margem só vale para um alvo ainda elegível. `DungeonGeometry` fornece a colisão, visão e proteção contra dano secundário de `Explosion`.

`AdventureEnemy` dirige o mesmo combate de `Creature` na Aventura. `AdventureEnemyBehavior` guarda uma cópia da última posição vista e acompanha o prazo de busca pelo relógio de combate. Os vizinhos do grupo podem receber um alerta local, mas precisam de contato próprio para atacar. Ao perder a pista ou sair do território, o monstro volta sem recuperar vida. `AdventureEnemySimulation` suspende o deslocamento e as decisões dos grupos distantes sem desativar os corpos, destruir projéteis ou reiniciar recursos. A reentrada invalida os caminhos.

`AdventureScene` mantém um anel de ataque básico no chão, abaixo das coberturas. Ele acompanha a posição do herói após a física e só redesenha a circunferência quando `calculateAttackRange()` muda. O anel indica distância mesmo sem mira; o marcador de alvo confirma a elegibilidade. Pausa e resultado ocultam o anel. A limpeza da tentativa destrói o desenho e remove a assinatura de `POST_UPDATE`.

`AdventureCombat` captura o alvo ao iniciar o golpe. A soltura consome a ação uma vez e revalida o alvo original. O projétil já lançado segue sua trajetória. Mana cheia é reavaliada durante a regeneração; Maximus pode se proteger sem alvo, e os outros heróis esperam uma mira válida. A trava do escudo pertence ao próprio kit.

A derrota fecha a janela de dano pelo estado `idle` e pausa a cena. Eliminar os inimigos mantém a exploração, os tiros em voo e os efeitos ativos. Reiniciar descarta os controles, texturas e vínculos, recria os grupos e abre outra tentativa na mesma planta. Para reproduzir, veja [GRI-177](../docs/evidence/gri-177/README.md).
