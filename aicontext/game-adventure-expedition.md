# Expedição da Dark Dungeon

O checkpoint leva as poções nas mochilas e as peças permanentes em `Recruit.equipped` (ausência equivale a lista vazia). A validação compartilha o conjunto de IDs entre NPCs e todos os assentos. Na retomada, dispensas por excesso de humanos ficam na cópia de trabalho até o próximo checkpoint. A entrada devolve os itens ao anfitrião, com excedente no chão. Cargas, temporários e estoque recomeçam por andar.

`AdventureScene` cria um `ExpeditionRuntime` por andar. A autoridade usa `AdventureExpedition` para confirmar a formação, resolver o chefe e liberar a descida. `AdventureBalance` deriva atributos dos perfis originais. O nível humano é o andar mais um na entrada; ao vencer, sobe uma vez. O companheiro acompanha o grupo um nível abaixo. A Torre continua usando sua própria evolução e `MonsterRegistry.towerDefinitions()`.

O portão permanece um obstáculo físico enquanto a luta não terminar. A convocação registra a composição e sua revisão, expira pelo relógio de combate e é invalidada por mudança do grupo. A reunião usa `teleportTo` depois de consultar a navegação. O controle do chefe determina a geometria antes do impacto; a apresentação usa a mesma geometria. Cada aviso existe somente durante a preparação do golpe.

O humano caído mantém a carteira. Um aliado vivo inicia a interação no marcador; o fluxo observa movimento, dano, conexão e alcance. A recuperação reutiliza a criatura. A queda de todos os humanos termina a expedição independentemente dos companheiros; vencer restaura o grupo e libera o prêmio e a escadaria.

`AdventurePersistence` valida a estrutura, a versão da geração, os integrantes e as carteiras A05 antes de substituir o checkpoint. A revisão lida deve coincidir com a que originou a partida. A vitória ainda pertence ao andar atual até a gravação da descida. A retomada reconstrói a entrada do andar confirmado e os efeitos transitórios. Os assentos de heróis exclusivos permanecem no `AdventureRoster` mesmo quando o convidado está ausente. Os IDs de rede valem para a sessão atual. A credencial de retorno é individual; a recuperação sem ela exige autorização do anfitrião.

A sessão relê o ID e a revisão ao retomar e ao iniciar a partida. Uma falha antes da partida descarta o lobby e a formação em memória juntos. Cada tentativa fixa a ordem dos atores para reconexão; a presença continua definida pelo lobby atual. Carteiras, credenciais e recrutadores usam o assento do lobby mesmo quando dois personagens compartilham controles. O resultado inclui a vitória do andar mesmo se o grupo cair antes de descer.

Após o preload, antes de criar o primeiro andar retomado, `AdventureScene` confere novamente ID e revisão no armazenamento do solo ou anfitrião. Se a confirmação falhar, `adventure-resume-failed` fecha a sessão e devolve o jogador ao seletor com um aviso. O convidado depende da autorização do anfitrião.

As prévias usam chaves distintas da partida comum. As chaves da Torre não participam desse fluxo. A interface publica intenções de voto e de prévia pelo EventBus e recebe o estado em `adventure-view`.

`Save.returns` guarda as devoluções ainda no chão e as que aguardam espaço na entrada. A autoridade reserva todos os IDs e coloca as peças que couberem. Quando falta espaço, a coleta da primeira peça libera a próxima na mesma posição. Se nenhum ponto estiver livre, a primeira peça aparece no ponto de chegada do anfitrião. A fila só avança após coleta efetiva. Saque comum e descartes voluntários continuam no andar de origem. Saves sem `returns` não têm pendências. Durante o andar, substituir um NPC ainda exige espaço para toda a devolução.
