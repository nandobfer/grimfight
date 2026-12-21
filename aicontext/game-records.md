# Game Records

O histórico preserva a variante de Sinergizer na lista de itens e exibe seu trait no tooltip. O fechamento da run inclui concessões dos equipamentos na composição por nome distinto. O registro de patamares salvo continua tendo precedência sobre estimativas.

## Features

### GameRecord
`GameRecord` é o DTO de recorde local da run. Ele guarda data de término, floor alcançado, composição salva por `CharacterDto` e augments escolhidos.

Cada personagem da composição (`GameRecordCharacter`) guarda também `displayName`, o nome que o jogador via quando a run foi registrada (`Game.saveRecord`, só no registro final; o DTO do tabuleiro e o progresso não mudam). Lista e rankings mostram `recordedCharacterName` (`displayName` ou a chave gravada). Registros antigos, sem o campo, continuam mostrando a chave com que foram salvos: nomes nunca são reescritos retroativamente, então a mesma chave pode aparecer como duas entradas no ranking (antes e depois de uma troca de nome). O retrato continua vindo da chave. Do mesmo jeito, cada personagem guarda `itemNames`, os nomes dos itens na época, na ordem de `items` (`recordCharacter` monta as duas listas). O tooltip mostra `recordedItemName`: o nome gravado ou, em registros antigos sem o campo, a chave gravada. A normalização mantém ou descarta cada item junto com o nome da mesma posição; um item mantido sem nome em texto (lista mais curta ou entrada inválida) mostra só a própria chave, e os demais continuam com o nome gravado.

Records são persistidos localmente pela cena e usados para exibir histórico de runs sem backend, autenticação ou storage remoto.

### Historical Traits
Novas runs encerradas incluem um snapshot opcional dos nomes e estágios das traits ativas na composição final salva. `GameRecordTraits` resolve esse snapshot sem reinterpretar as sinergias pelo registry atual. Um snapshot vazio representa ausência de traits ativas.

Registros antigos sem snapshot continuam compatíveis: suas traits são reconstruídas pela composição final usando o registry atual e identificadas na interface como estimadas. Lista e estatísticas usam o mesmo contrato de resolução. A captura não aplica modificadores de combate.

### Statistics And History
`GameRecordStatistics` centraliza a normalização e agregação do histórico em memória. Resumo, lista e gráficos incluem o mesmo conjunto de runs encerradas com data e andar válidos. A leitura não reescreve saves antigos; campos opcionais da composição recebem defaults de apresentação.

Contagens incluem todas as runs válidas, independentemente de superar ou igualar um recorde. Personagens e traits contam uma única vez por run, considerando a composição final, e não toda unidade utilizada durante a partida. Máximo e média são calculados separadamente das contagens.

Resultados diários usam o calendário local e permanecem em ordem cronológica. Dias sem runs não recebem resultados artificiais de andar zero. Rankings seguem a métrica selecionada com desempates determinísticos.

O diálogo separa estatísticas e lista de runs, apresenta resumo compartilhado, evolução temporal e rankings horizontais com eixos numéricos e tooltips em português. Registros aparecem do mais recente para o mais antigo. O layout se adapta ao espaço disponível sem largura fixa nos gráficos. Fechar o histórico aberto pelo menu não retoma o jogo pausado; o menu pai controla essa pausa.

## Fixes
