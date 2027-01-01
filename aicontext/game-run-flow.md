# Run Flow (rodada, progressão e persistência local)

Mochila, personagens e ofertas de andar e augment compartilham `SavedItem`. O sanitizador descarta concessões ausentes ou desconhecidas e deduplica cada oferta pela chave. Ao resgatar, a cena valida a origem, o identificador, o andar e a chave e entrega a variante registrada na oferta. Transferências salvam personagens e progresso no mesmo lote de `RunPersistence`.

`CharacterStore.buy` valida o destino antes de executar a operação em `runBatch`. A cobrança depende da confirmação da entrada ou da fusão. O estado de apresentação da [preparação](game-preparation-ui.md) pertence à cena e não entra nos DTOs da partida.

Em [teste de arena](game-arena.md), a rodada manual e as recompensas continuam habilitadas. A reidratação usa dados em memória, com escritas reais suspensas até o retorno. Excedentes de saves antigos vão ao banco sem fusão e o equipamento permanente volta à bolsa.

Três controladores sem Phaser em `src/game/systems/Run/` guardam as regras da run. A cena `Game` continua dona do Phaser, do `EventBus` e dos objetos de exibição: cria os controladores, implementa as portas deles e mantém os métodos públicos de antes (`startRound`, `endRoundSoon`, `finishRound`, `onFloorDefeated`, `onPlayerDefeated`, `gameOver`, `saveProgress`, `loadProgress`, `loadPlayerCharacters`) como delegação. Os controladores não registram ouvintes; nada deles precisa de limpeza no reinício da cena. Eles são criados no primeiro uso, como propriedades próprias da cena, e sobrevivem ao reinício da mesma instância.

## Features

### RoundFlow
O áudio da Torre acompanha a largada aceita e o retorno dos callbacks de resolução. `Game` registra as concessões de ouro e loot durante o lote para apresentá-las depois da reconstrução do andar. O retorno de `loseRound` distingue consolação e fim da run mesmo após o reset das vidas. A fusão sinaliza a subida após `keep.levelUp()` e a bigorna sinaliza o resgate aceito. Ver [mapa de áudio](game-audio.md).

`RoundFlow` (porta `RoundFlowHost`) é o ciclo preparação → batalha → resolução.

- `start` só inicia a partir de `idle`: prepara os times e o medidor, entra em `fighting`, liga o cronômetro e reaplica a velocidade.
- `requestEnd` agenda o fim uma vez: captura se a vitória foi dentro do tempo, para o cronômetro, volta a velocidade, sai de `fighting` na hora e pede à cena para resolver depois do quadro, com um token.
- A resolução consome o token: publica os totais do Recount, emite `round-resolved` e só então chama a vitória (com a vitória rápida, consumida uma vez) ou a derrota. Os dois lados zerados contam como vitória.
- `reset` (reset de andar, nova run) e `abandonPending` (reinício da cena) descartam o token, então uma resolução atrasada nunca resolve a batalha de novo nem resolve a próxima.
- `tick` avança o cronômetro só em `fighting`, com o tempo real do quadro; o tempo esgotado acelera o jogo e não encerra a batalha.
- `canPrepare` é a guarda da preparação: falsa durante o combate e também entre o pedido de fim e a resolução, quando o estado já é `idle` mas o resultado ainda não foi aplicado. `start` usa a mesma guarda, então uma nova luta (inclusive pelo Espaço ou pelo botão, que devolvem se a luta começou) não descarta o resultado pendente.
- `Game.canPrepare` expõe essa guarda e `isPreparing` (`Preparation.ts`) a aplica em loja, bench, guardar e trocar unidades, drag, itens, augments e escolha de item. A cena também recusa iniciar a luta enquanto uma fusão ainda anima.

### RunProgression
`RunProgression` (porta `RunProgressionHost`) guarda floor, ouro, vidas, andares de escolha de item já resgatados e as ofertas pendentes. Os acessores `floor`, `playerGold`, `playerLives`, `claimedItemChoiceFloors` e `pendingItemChoiceFloor` da cena leem e escrevem nele.

- `completeFloor`: recompensa de vitória (ouro com o bônus de vitória rápida, vidas de andar de boss e loja nova, aplicados pela cena via `PlayerTeam.grantFloorReward`), loot (pulado em sessão de debug), descarte das ofertas do andar vencido, próximo andar e uma gravação.
- `loseRound`: uma vida a menos; na última vida a cena encerra a run (`gameOver`), senão concede a consolação, repete o andar e grava.
- Regras puras de andar: `isAugmentOfferFloor`, `isItemChoiceFloor`, `isEnemyAugmentFloor` e `grantVictoryLoot`, que concede cada componente na ordem das rolagens para manter a sequência aleatória.
- `offerAugments` e `takeAugmentOffer` aceitam um augment da oferta do andar atual uma vez. A seleção de augment e o resgate de item exigem preparação.
- `pendingItemChoices` guarda separadamente as bigornas do andar e do augment no progresso. `claimItemChoice` confere origem, identidade, andar e chave. Só a escolha especial marca `claimedItemChoiceFloors`. A derrota mantém as ofertas; a vitória e a nova partida as descartam. `choice-offers-expired` limpa a apresentação antiga também ao recarregar, antes de restaurar as pendências válidas.
- Na hidratação, a escolha especial exige andar elegível sem resgate e a do augment exige uma bigorna escolhida no andar. As chaves válidas mantêm sua ordem, inclusive em testes de arena, sem novo sorteio. A lista de cards para selecionar um augment continua transitória.
- `RunProgression.rerollAugment` permite um reroll por posição da oferta vigente. Valida andar, posição e identidade antes do sorteio. Só a instância substituída perde a validade; as demais continuam selecionáveis. O controle dos rerolls é descartado junto com a oferta.
- Cada run tem uma identidade (`runId`), salva no progresso e no recorde.
- `storePrdMisses` guarda as atualizações consecutivas da loja sem oferta relevante. É zerado por `startNewRun`, restaurado com o progresso (saves antigos começam em zero), persistido no mesmo lote da loja e nunca avança na restauração, na recuperação de uma loja ausente ou em atualizações recusadas pelas guardas de preparação e saldo.
- `restore` aplica o progresso salvo; `startNewRun` volta aos valores de run nova.

### RunPersistence
`RunPersistence` é o único escritor das chaves da run (`progress`, `characters`, `bench`, `store`), sempre por `writeRunStorage`, que respeita a suspensão das sessões de debug.

Quando `characters` e `progress` são gravados juntos, `RunPersistence` entrega a `saveProgress` o tabuleiro serializado na tentativa atual. Assim, se a troca de visual falhar e uma movimentação provocar nova tentativa, `progress.record.comp` acompanha a posição mais recente de `characters`.

- `request(chave, produtor)`: fora de lote grava na hora; dentro de `batch` guarda o último produtor de cada chave e grava cada chave uma vez no fim do lote mais externo, já com o estado final (o board antes do progresso, porque o registro da run lê o board).
- Se o lote lança erro, nada do que ele pediu é gravado e o erro segue adiante: o armazenamento fica no último estado completo.
- Um commit de várias chaves é atômico. O conjunto é gravado primeiro como um único registro de journal (uma escrita só), depois copiado para as chaves e por fim o journal é removido. Se o journal não pode ser gravado (armazenamento cheio), nenhuma chave muda; se a cópia falha no meio, o journal fica e toda leitura vê o commit completo, até `recover` (chamado no início de `loadRun`) terminar a cópia. Um commit seguinte incorpora as chaves que o journal pendente ainda não copiou. Saves antigos, sem journal, são lidos direto das chaves. O journal faz parte das chaves da run e é apagado junto com elas numa run nova.
- Uma falha ao montar o valor de uma das chaves também descarta o commit inteiro.
- Se a gravação de um commit falha (o journal ou a chave única não cabe), as chaves dele ficam retidas e entram no próximo commit, montadas do estado daquele momento. Um save posterior menor nunca é gravado sem a transição que falhou: ou os dois entram juntos, ou nada muda. Ao carregar a run do armazenamento (`loadRun`, inclusive no reinício da mesma cena), `discardPending` descarta essas gravações retidas, porque leem objetos da run substituída; só o journal durável é recuperado.
- A nova partida recupera o journal e substitui banco, loja, personagens e progresso em `batch` após construir o andar. O menu não usa `clearRun`. `progress.configuration` guarda `mode`, `arenaSizeId` e `appearance` (tema e seed). `readConfiguration` recupera cada campo independentemente, com Torre Infinita clássica e `initialAppearance` como padrão para saves antigos. O reparo é consolidado na hidratação. `gameOver` conserva a configuração.
- `hydrate` é um lote em que pedidos comuns são ignorados; só `repair` grava, uma vez, no fim. `isHydratingSavedRun` da cena reflete esse estado.
- `read` distingue chave ausente, ilegível e válida. `appendRecord`/`readRecords` cuidam do histórico (`gamerecords`), que não é estado da run e nunca é apagado numa run nova. `readRecords` deixa de fora entradas que não são recordes, mantendo as válidas. O recorde entra no mesmo commit do fim da partida: se o fim falha, nada é registrado. Ele é idempotente por run: um recorde com o mesmo `runId` substitui o anterior.
- `requestRunWrite`, `repairRunWrite`, `runBatch` e `readRunKey` deixam bench, loja e time usarem o escritor da cena (ou o armazenamento direto, sem cena).

### Saves antigos e dados incompletos
`RunSaveSchema` sanitiza o que foi lido, campo a campo, contra um catálogo do que ainda existe nos registries: progresso (números inválidos voltam ao valor de run nova; só o item, augment ou andar resgatado inválido sai; num augment conhecido, cada campo que ele lê é conferido e o campo inválido, ou o número ou token inválido, fica de fora para a instância nova manter o próprio valor, porque `AugmentsRegistry.create` mescla números e tokens salvos sobre os da instância), board (`items` ausente vira lista vazia, item removido sai, a unidade fica; sem id ou com personagem removido, só a entrada sai) e loja (só a oferta inválida sai). O bench continua em `sanitizeBenchDtos`. Saves da versão com posições em pixels são corrigidos pela normalização do board e regravados uma vez.

### Encontro do andar em andamento (GRI-227)
`progress.encounter` (opcional, `RunEncounter.ts`) guarda o encontro construído no andar atual: versão do catálogo, andar, seed, limite, composição ordenada (nome, passos de escala, CR alvo de chefe) e os equipamentos de cada monstro em `SavedItem`. `restoreEncounter` valida o registro contra os registries: registro completo do andar atual reconstrói o encontro sem sortear (nem o RNG do andar nem `ItemRegistry`); save sem o campo (anterior à GRI-227) ressorteia o andar com o catálogo legado e grava o resultado; registro inválido mantém o catálogo legível e pede reparo, sem perder o resto da run; registro de outro andar é ignorado. A vitória constrói o próximo andar com o catálogo atual e o tema da arena visível (desde a versão 6, as espécies das masmorras só são sorteadas na arena do seu tema; ver [monstros](game-monsters.md)). Um andar salvo por um catálogo anterior mantém seus monstros, mesmo de outro tema, até ser vencido; a derrota repete o mesmo encontro. O `EncounterReplay` das sessões de debug de arena carrega a versão do catálogo e o registro materializado do andar (`saved`): ao voltar da prévia, o andar original é reconstruído desse registro, sem sortear, e volta a ser o encontro gravado pelo próximo save da run; só replays gerados (demo, prévias) sorteiam por seed e RNG. Os equipamentos inimigos de saves antigos nunca foram gravados e não têm recuperação garantida; a primeira reconstrução passa a gravá-los.

### Integrações
- Compra, venda, reroll pago, troca pelo bench, guardar unidade e fusão rodam em lote; a loja inteira fica fechada em `fighting`. A fusão é uma transição só: os tweens são visuais e o consumo dos doadores (itens de volta à bolsa, doadores destruídos) e a evolução do sobrevivente acontecem juntos no fim. Até lá o save mantém as três cópias.
- A interface só reflete o estado (`useGameState`) e envia intenções: `chooseAugment` e `claimItemChoice` decidem na cena.
- `Game.create` carrega a run em `loadRun` depois de reiniciar o estado da run.

## Fixes

### Gravações intermediárias e recompensa repetida
Antes, uma vitória gravava o ouro, as vidas, a loja e o progresso em escritas separadas; uma falha no meio deixava o ouro gravado com o andar antigo e a recompensa podia ser recebida de novo. Agora cada transição grava cada chave uma vez no fim, ou nada.

### Registros válidos apagados por um dado inválido
Antes, uma chave de item que não existia mais interrompia o carregamento do progresso e o próximo save apagava os augments; um personagem sem `items` era descartado. Agora só a entrada inválida sai.

## Silvano (GRI-264)

O DTO de Silvano admite `formation` opcional com as casas das feras. `readFormation` verifica a estrutura e `formationFor` reconcilia casas livres. Saves anteriores continuam legíveis; as feras não viram personagens salvos à parte.

## Serginho e a Guarda Real (GRI-273)

A resolução diferida da rodada chama `army.finish()` antes da reconstrução dos times. O DTO opcional `guard` acompanha Serginho na taverna e no tabuleiro. `ShadowPlacement` reserva posições válidas por identidade e procura as vagas restantes perto do dono. A fusão compara as Guardas envolvidas.
