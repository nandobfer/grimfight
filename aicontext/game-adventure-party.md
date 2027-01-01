# Aventura · Grupo e recrutamento

`recruitable` e `companions` compartilham o elenco completo. Os pioneiros entram no fim do sorteio para preservar a ordem anterior. `draw` elimina humanos e favorece ausentes antes de comparar a afinidade. A oferta materializada e a decisão de um save continuam válidas.

`PartyLimits` separa vagas humanas da capacidade total. `entryPosition` preserva as posições anteriores e coloca J4 abaixo do anfitrião. `AdventureParty.difficultyGroup()` usa as pessoas presentes no lobby, inclusive caídas e com vaga reservada, e os seriais de NPCs ativos. Assentos históricos ausentes, dispensados, clones e invocações ficam fora da contagem. [Medições](../docs/evidence/gri-214/README.md).

Na sala do chefe, a busca de uma saída para cada companheiro usa a geometria publicada. Um NPC sem rota, lento ou imobilizado mantém o mesmo risco dos demais integrantes. A validação prévia das saídas considera os humanos livres para se mover.

`companions` reúne todo herói que pode integrar a formação como NPC, inclusive os pioneiros escolhidos no lobby. `recruitable` é o subconjunto que o recrutamento sorteia, na ordem de que o sorteio por seed depende; ofertas e `selection.offer` só aceitam nomes desse subconjunto, enquanto saves, formação replicada e ingresso aceitam qualquer companheiro.

`AdventureParty.enlist(names)` incorpora, só na autoridade, os NPCs escolhidos no lobby (`AdventureRoster.lineup`) quando não há checkpoint a restaurar: usa o mesmo `join` dos recrutas, com serial próprio, o anfitrião como dono e o nível de ingresso de companheiro, posicionado ao redor do anfitrião na entrada. Depois sorteia a oferta e recompõe a formação, antes do cálculo de dificuldade do andar e do primeiro autosave. Reiniciar a tentativa do primeiro andar conserva o `lineup`; descida e retomada usam só os companheiros salvos.

O [lote A09](game-adventure-heroes-a09.md) completa os candidatos com as mesmas chaves dos heróis do lobby. Vania e Yue conservam a posição original na ordem de recrutamento.

As [invocações A10](game-adventure-heroes-a10.md) usam a navegação de companheiros com o mestre como líder. O serial do NPC identifica o proprietário mesmo com outros NPCs da mesma classe. A dispensa destrói as invocações desse NPC. O seletor de postura atende Lalatina, Helyna e Chichi.

O andar guarda oferta, decisão, revisão e contadores da seleção. A retomada resolve os donos por assento e os companheiros por serial antes de restabelecer alvos e líderes. Devoluções sem área livre continuam na fila; cada coleta libera uma posição. Chão, fila, mochilas e equipamentos são validados em conjunto.

Cada linha de `AdventureParty.view` publica os recursos atuais, máximos efetivos, escudo e indicação de passiva da própria unidade. Mudanças de capacidade também invalidam a visão. Os cards e os alvos de poção preservam o ID de cada cópia. A apresentação omite mana para kits passivos, mesmo quando o equipamento impõe uma capacidade mínima.

`AdventureHud` mostra os estados e sinergias de `AdventureParty.view`. A apresentação de recrutamento usa a oferta da autoridade, compara `synergies` antes e depois da escolha e cancela a confirmação ao mudar revisão ou integrantes. `Esc` cancela primeiro a escolha e depois fecha o painel.

`AdventureParty` associa `AdventureCompanionEquipment` ao serial do NPC. Todo humano ativo pode equipar um companheiro ou devolver peças à própria mochila, inclusive se o companheiro estiver caído. A substituição planeja a devolução das peças permanentes à mochila do autor e reserva posições para o excedente no chão. Falta de espaço seguro preserva a oferta e o NPC. A retirada desmonta os efeitos na unidade antiga antes da destruição.

`AdventureParty.warn` entrega o aviso na atualização do chefe. `AdventureCompanionEvasion` guarda por NPC uma rota transitória e determinística, validada com o corpo da unidade e o tempo de combate restante. Dentro da área, o NPC interrompe ataques básicos pendentes e suspende novas conjurações; projéteis lançados continuam independentes. Bloqueios de movimento e velocidade efetiva prevalecem. Fora da área pode atacar sem atravessar a marcação. Durante o aviso não há teleporte nem aceleração de formação. Ao terminar, descartam-se rota e histórico de travamento.

Na [descida](game-adventure-expedition.md), restaure os NPCs por serial e recrutador na entrada, cada um com o próprio progresso salvo. A evolução de `Character` na Aventura usa o perfil de origem, o nível coletivo para os heróis e o nível próprio para os companheiros, independentemente da Torre.

`AdventureParty` pertence à cena. A autoridade escolhe o recruta com o fluxo de seed do andar reservado a recrutamento. `AdventureRecruitment` só usa os humanos para determinar elegibilidade e prioridade. Primeiro esgota nomes compatíveis ausentes na formação, depois permite cópias com identidade própria. A prévia explícita habilita a preparação de cenários no anfitrião.

`DungeonRecruit` fornece um `Interactive` visual. A consulta passa pelo bloqueio individual e pela época de entrada da A05. A decisão identifica oferta e revisão no campo `id`, com aceite, recusa ou identidade de saída em `other`. A sessão valida tentativa e remetente. A autoridade verifica andar, sequência, painel, alcance, visibilidade e capacidade. A substituição prepara uma posição livre antes de remover alguém. O fechamento simples preserva a oferta.

O ingresso usa `CharacterRegistry.create` e `PlayerTeam.addCombatant`. A formação conserva os caídos e os humanos reservados. Cada instância elegível recebe os modificadores do estágio calculado por nomes distintos. `AdventureEquipment.rebuild` preserva recursos e evita o reset da Torre. Companheiros entram um nível abaixo dos heróis, respeitando o piso, com a barra zerada, e sobem pelo próprio XP: recebem o mesmo crédito de cada abate que o grupo e usam a mesma curva. O andar nunca muda o nível. O progresso começa no ingresso e acompanha o serial. Abates passam pela equipe inimiga e o ouro de Noble é creditado nas carteiras humanas.

Ao restaurar uma oferta na prévia, o anfitrião sorteia novamente se os humanos atuais já não habilitam o candidato. A decisão também revalida a compatibilidade. Na ficha e no combate, Colossi fornece armadura antes das conversões de Quicksilver e Striker’s Flail. A recomposição preserva queimaduras em curso. A dispensa cancela nas vítimas os danos periódicos que ainda dependem da instância removida, preservando os de outras fontes.

`AdventureCompanion` decide sobre o combate existente. A navegação consulta a geometria atualizada e a ocupação local. O responsável original tem preferência ao se reencontrarem. A escolha de substituto usa a distância da rota navegável e a ordem dos participantes. A IA só pode perseguir ameaças locais visíveis; Arthas e Yue revalidam a cobertura em efeitos secundários. A visibilidade coletiva, a ativação dos encontros e o encerramento dependem dos humanos.

O ponto de parada da perseguição é separado do alcance de ataque (`AdventureApproach`, com as frações em `training.approach`). O NPC começa a atacar ao entrar no alcance normal e continua andando até a parada durante o golpe, sem trocar a pose nem a direção do ataque. A parada fica mais perto para quem o perfil registrado classifica como corpo a corpo, que encosta no alvo. Depois de assentado, o NPC fica parado atacando enquanto o mesmo alvo continuar dentro do alcance de ataque; só volta a perseguir quando o alvo sai dele, troca de alvo ou recebe aviso de chefe. Enraizado ou sem movimento, ataca de onde está. Sem progresso na rota, ou com a marcação de um chefe no caminho, só para de andar e mantém o golpe. Dranho só abre o canal depois de assentado. O alcance de ataque, a elegibilidade e a revalidação do impacto não mudam, e o estado assentado é volátil.

O anfitrião envia a formação pelo canal confiável, inclusive na recuperação da sessão. `AdventureReplication` mantém os índices originais, acrescenta companheiros por número de ingresso e descarta o índice removido. O convidado exibe os quadros do anfitrião. Ao substituir, `destroy` libera as fontes da unidade; a saída da cena descarta as assinaturas e a apresentação do recruta. Toda a formação é volátil e não altera o formato de save.

## Silvano (GRI-264)

As feras de Silvano acompanham seu mestre sem ocupar vagas de recrutamento. O anfitrião reconcilia os vínculos fora de combate e só repõe ausentes com o mestre vivo. A IA terrestre pode continuar atacando após a queda do mestre.
