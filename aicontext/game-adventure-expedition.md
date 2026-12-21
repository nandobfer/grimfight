# Expedições

O chefe fixa a cobertura das paredes em cada forma no anúncio. Aviso, esquiva, dano e ruptura compartilham as regiões expostas. A investida permite o retorno da borda e cede a vez ao próximo golpe se não houver percurso. Na derrota, a ruptura resolvida é liberada após a renderização da cena pausada; preparações canceladas são removidas imediatamente. A autoridade publica o total efetivo de `bossDamage` no retrato da expedição. O HUD o exibe entre os avisos, separado do dano do grupo.

`king` é a identidade lógica do chefe. A espécie vem de `DungeonThemeRegistry` e o padrão de `SanctuaryAttacks`. A autoridade fixa a união das faixas no anúncio, testa saídas e resolve o impacto por alvo. `AdventureFloorState` valida o tema e a família; os campos adicionais de preparação, controle e recuperação preservam o save v2. Um golpe já resolvido volta em recuperação.

[Ações A09](game-adventure-heroes-a09.md): `AdventurePendingCombat` registra também voos, contadores e conjurações. `AdventureA09Snapshot` discrimina estados compostos por herói; `AdventureA09Validation` valida referências e fases antes da remontagem.

O retrato do andar inclui os [estados A10](game-adventure-heroes-a10.md) opcionais. A restauração reconstrói as invocações antes de resolver alvos e projéteis. A postura pertence ao assento ou NPC, enquanto a forma, as invocações e as ações em curso pertencem ao andar.

O checkpoint leva as poções nas mochilas e as peças permanentes em `Recruit.equipped` (ausência equivale a lista vazia). A validação compartilha o conjunto de IDs entre NPCs e todos os assentos. Na retomada, dispensas por excesso de humanos ficam na cópia de trabalho até o próximo checkpoint. A entrada devolve os itens ao anfitrião, com excedente no chão. Cargas, temporários e estoque recomeçam por andar.

`AdventureBoss.tick` fixa o aviso ao anunciar o golpe. `AdventureStrike` descreve círculos, cone e faixa em coordenadas do mundo; desenho, companheiros e impacto compartilham essa geometria. A borda conta para acerto, a margem de fuga só orienta movimento. A seleção exige alvo válido; no impacto verifica-se cada integrante ativo do time adversário, incluindo invocações, uma vez, respeitando invulnerabilidade. `AdventureBalance` e `SanctuaryAttacks` configuram preparação, distribuição, controle, investida e dano por golpe. A fúria intensifica o dano e reduz a espera. A rolagem chega integralmente a `takeDamage`, que mantém as defesas e os eventos de ataque básico do Golpe real. Congelar ou matar o chefe cancela o aviso.

`AdventureScene` cria um `ExpeditionRuntime` por andar. A autoridade usa `AdventureExpedition` para confirmar a formação, resolver o chefe e liberar a descida. `AdventureBalance` deriva atributos dos perfis originais. O chefe concede [experiência](game-adventure-experience.md) e a vitória recupera o grupo. Descer preserva o saldo e o nível. O autosave do andar grava também o progresso de experiência vivo (com o crédito pendente já aplicado), para que a retomada no meio do andar não volte ao nível anterior. A Torre continua usando sua própria evolução e `MonsterRegistry.towerDefinitions()`.

O portão permanece um obstáculo físico enquanto a luta não terminar. A convocação registra a composição e sua revisão, expira pelo relógio de combate e é invalidada por mudança do grupo. A reunião usa `teleportTo` depois de consultar a navegação. O controle do chefe determina a geometria antes do impacto; a apresentação usa a mesma geometria. Cada aviso existe somente durante a preparação do golpe.

O humano caído mantém a carteira. Um aliado vivo inicia a interação no marcador; o fluxo observa movimento, dano, conexão e alcance. A recuperação reutiliza a criatura. A queda de todos os humanos termina a expedição independentemente dos companheiros; vencer restaura o grupo e libera o prêmio e a escadaria.

`AdventurePersistence` valida o formato, a geração, os integrantes, a propriedade das cópias e o estado do andar. A revisão lida deve coincidir com a que originou a partida. A vitória ainda pertence ao andar atual até a gravação da descida. Os assentos de heróis exclusivos permanecem no `AdventureRoster` mesmo quando o convidado está ausente. Os IDs de rede valem para a sessão atual. A credencial de retorno é individual; a recuperação sem ela exige autorização do anfitrião.

Desde a entrada no primeiro andar, a autoridade usa `AdventureAutosave` para consolidar pedidos. `AdventureFloorSnapshot` captura o estado vivo na gravação, após as transações e periodicamente durante a simulação. Pausa, saída e ocultação antecipam a escrita. O pedido permanece pendente se a revisão divergir, a quota terminar ou a releitura falhar. Reinício e derrota cancelam os pedidos. A descida grava primeiro a entrada do próximo andar; a nova cena materializa o restante.

O save v2 guarda a reserva, os encontros e o mercado. A planta física deriva da configuração. Durante a criação, a autoridade reconstitui os atores, aplica portas e memória, recompõe progresso e referências, e arma ações pendentes após iniciar o estado de combate. Os prazos são relativos ao relógio da nova cena. A hidratação evita eventos de morte, saques e prêmios de vitória. Checkpoints v1 sem andar materializado partem da entrada e conservam os dados disponíveis até a primeira gravação confirmada.

A sessão relê o ID e a revisão ao retomar e ao iniciar a partida. Uma falha antes da partida descarta o lobby e a formação em memória juntos. Cada tentativa fixa a ordem dos atores para reconexão; a presença continua definida pelo lobby atual. Carteiras, credenciais e recrutadores usam o assento do lobby mesmo quando dois personagens compartilham controles. O resultado inclui a vitória do andar mesmo se o grupo cair antes de descer.

Com o anfitrião caído, o seletor explica por que a retomada solo está indisponível. `AdventureSession.start` exige pelo menos um humano vivo entre os heróis selecionados. Reunir o grupo mantém o estado caído até a reanimação normal. Assentos sem estado de combate salvo entram vivos.

As áreas de Frost Strike já lançadas são independentes do próximo golpe preparado. Cada área conserva posição, escala, rotação, dano, quadros restantes, fração de quadro e identidades atingidas. A retomada reconstrói as colisões contra a equipe original, mesmo se o alvo se deslocou.

Após o preload, antes de criar o primeiro andar retomado, `AdventureScene` confere novamente ID e revisão no armazenamento do solo ou anfitrião. Se a confirmação falhar, `adventure-resume-failed` fecha a sessão e devolve o jogador ao seletor com um aviso. O convidado depende da autorização do anfitrião.

As prévias usam chaves distintas da partida comum. As chaves da Torre não participam desse fluxo. A interface publica intenções de voto e de prévia pelo EventBus e recebe o estado em `adventure-view`.

`Save.returns` guarda as devoluções ainda no chão e as que aguardam espaço na entrada. A autoridade reserva todos os IDs e coloca as peças que couberem. Quando falta espaço, a coleta da primeira peça libera a próxima na mesma posição. Se nenhum ponto estiver livre, a primeira peça aparece no ponto de chegada do anfitrião. A fila só avança após coleta efetiva. Saque comum e descartes voluntários continuam no andar de origem. Saves sem `returns` não têm pendências. Durante o andar, substituir um NPC ainda exige espaço para toda a devolução.
