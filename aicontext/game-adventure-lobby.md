# Aventura · Lobby e seleção de herói

As oito opções de expedição vêm de `dungeonChoices`, incluindo `dragons-lair`. Os 41 heróis do lobby também participam do recrutamento por afinidade. O estilo de ataque continua vindo do perfil da classe.

A tela `AdventureHeroSelection` (React/MUI) organiza o lobby na ordem de leitura: continuar expedição, configurar a expedição, escolher o herói, grupo e convite, ação principal. Ela só desenha; as regras ficam em módulos puros testáveis em Node.

## Módulos

- `Lobby/AdventureHeroCatalog.ts`: entradas da grade a partir dos pilotos, do perfil registrado de cada classe (alcance base decide corpo a corpo ou à distância), dos lotes A08–A10 e das composições de traits. `filterHeroes` combina estilo (Todos, Corpo a corpo, À distância, Especialistas do lote A10), trait e busca sem acentos e sem diferenciar maiúsculas em nome, habilidade, estilo e traits. `orderHeroes` é a única regra de ordem: disponíveis antes dos reservados por outro jogador, estável dentro de cada grupo.
- `Lobby/AdventureLobbyView.ts`: `lobbyView(snapshot)` traduz sessão, armazenamento e conectividade em papel (`solo`, `creating`, `joining`, `host`, `guest`), os quatro lugares humanos com estado (Anfitrião, Pronto, Aguardando, Escolhendo, Reconectando), estado de cada herói (meu, reservado por J*n*, indisponível), configuração editável ou só leitura com a origem, convite, card do checkpoint com os motivos de bloqueio, ação principal com a dica do bloqueio e avisos com gravidade. Não importa React nem Phaser.
- `src/ui/Adventure/Lobby/rovingFocus.ts`: ponto de entrada por teclado dos grupos (masmorras, tamanhos, filtros e grade). O selecionado habilitado é a entrada; senão, o primeiro habilitado. Setas pulam desabilitados, Home/End vão às pontas e, na grade, cima/baixo saltam uma linha.
- `useAdventureLobby` mantém o ciclo de vida da sessão (leitura do checkpoint, `online`/`offline`, convite por `#aventura=`, `?preview=party&shared`, encerramento ao sair) e a confirmação de nova aventura.

## Layout

- Largo (largura e altura acima do limite de `compactQuery`): a página não rola; colunas de expedição + grupo, grade de heróis e herói escolhido, rodapé fixo com Voltar, avisos, dica e ação principal. Em larguras intermediárias o herói escolhido vira faixa acima da grade.
- Compacto (celular em retrato ou paisagem): abas Herói, Expedição e Grupo; só o painel da aba rola. A aba inicial é Expedição quando há checkpoint a retomar. Busca e filtros ficam no orquestrador e sobrevivem à troca de aba. Alvos de toque têm pelo menos 44 px.
- A grade mostra retratos estáticos (`characterPortraitPath`); há uma única prévia animada (`AdventureHeroPreview`, `data-testid="hero-preview"`) no herói escolhido. A semente fica em "Opções avançadas", junto da prévia `?preview=party`.

## NPCs no lobby

`AdventureLobby.npcs` guarda os lugares ocupados por companheiros (`LobbyNpc`: lugar e herói), separados de `members`, que continua só com humanos (conexão, reconexão, comandos, prontidão, carteiras, ouro e votação não veem NPCs). `occupied`, `freeSlot` e `taken` são a única regra de ocupação e de reserva de heróis entre humanos e NPCs; `add` (entrada de convidado), `admit` da sessão, `choose` e `setNpc` passam por elas. Um NPC está sempre pronto e não entra em `canStart`; adicionar, trocar ou remover NPC não desfaz a prontidão dos convidados.

- Só o solo ou o anfitrião de uma nova aventura edita NPCs (`AdventureSession.managesNpcs`): fora de conexão em andamento, de tentativa iniciada e de retomada. Convidados só veem. A autoridade revalida lugar e herói em cada operação, então um convidado que tomou a vaga durante a escolha prevalece.
- Todo lugar livre de 2 em diante oferece "Adicionar NPC"; o lugar de NPC oferece "Trocar personagem" e "Remover". A escolha reutiliza `HeroPicker` com o lugar em edição: `heroState(hero, npcSlot)` aplica a mesma reserva com o lugar do próprio NPC liberado, e o card indica `reservado por NPC J`*n*. A escolha confirma ao clicar; "Cancelar" não muda nada. No compacto, editar abre a aba Herói e concluir volta à aba Grupo. A edição pendente cai sozinha se o lugar deixar de ser editável.
- O contador do grupo soma humanos e NPCs. Grupo cheio recusa a entrada com `messages.full`.
- Ao iniciar uma nova aventura, a sessão grava os heróis dos NPCs em ordem de lugar em `AdventureRoster.lineup`, que acompanha o lançamento solo e o cooperativo. A retomada limpa os NPCs transitórios; os companheiros salvos aparecem só em leitura (card do checkpoint e "Companheiros da expedição" no grupo), separados dos lugares de entrada. O anfitrião publica o resumo desses heróis em `AdventureLobby.companions`, para que o convidado, que não tem o checkpoint, também veja a lista antes do início; `readLobby` só aceita esse resumo numa retomada, sem NPCs de nova aventura e abaixo da capacidade.
- Na prévia com trait comum (`shared`), cada lugar humano luta com o herói fixo de `sharedHeroes` (`seatHero`), mas só com companhia (`sharedPreview`): o lançamento solo descarta a sessão e usa o herói escolhido, então sozinho a prévia não reserva heróis nem mexe nos NPCs. `sharedPreview` vale só para as reservas antes do início; a cena usa o `shared` da sessão cooperativa, que ela só recebe num lançamento cooperativo, e mantém os heróis da prévia na expedição inteira, mesmo depois que o último convidado sai. Com mais de um humano, a reserva do NPC (`npcCanUse`, `heroState` e `readLobby`) considera esse herói efetivo, e `reconcileNpcs` retira NPCs que passem a coincidir com ele quando a prévia é ligada ou um convidado ocupa um lugar.

## Decisões do anfitrião

`AdventureSession` publica decisões em `decision` e as recebe em `decide`, sem diálogos nativos. Cada decisão tem um `ticket` próprio; a resposta precisa trazer o ticket do pedido que estava na tela, e uma resposta a um pedido que já saiu (jogador saiu, pedido substituído, dispensa republicada) é ignorada sem consumir o próximo. O diálogo remonta os controles a cada ticket:

- Autorização: um `choose` sem credencial na retomada entra numa fila por ordem de chegada; um novo pedido do mesmo jogador substitui o anterior e a saída do jogador descarta o pedido. A resposta só entrega o herói se o jogador continua online, a expedição retomada é a mesma e o lugar existe; `AdventureLobby.choose` ainda recusa herói tomado ou tentativa iniciada. Recusa ou revalidação falha enviam o aviso de herói ocupado.
- Dispensa: quando o grupo retomado passa da capacidade, `start` publica a lista e o excedente. A resposta precisa trazer exatamente o excedente atual, na ordem em que o anfitrião escolheu: os equipamentos voltam nessa ordem, e os primeiros ocupam as vagas livres da mochila; se o número mudou (alguém saiu), a decisão é publicada de novo. A resposta reexecuta `canStart`, a conferência do checkpoint (outra aba pode tê-lo mudado) e a necessidade de aliado.
- Nova aventura com checkpoint abre o diálogo do jogo; cancelar não toca no armazenamento. Confirmar passa por `startOver`, que revalida se a sala pode iniciar antes de descartar: se alguém deixou de estar pronto com o diálogo aberto, nada é apagado e o motivo aparece no diálogo. Falha no descarte também aparece ali.

Nada disso muda mensagens de rede, a versão do protocolo ou o formato do save.

## Nomes estáveis

Os testes de navegador dependem dos nomes acessíveis: Iniciar aventura, Nova aventura, Estou pronto, Cancelar prontidão, Voltar, Continuar sozinho, Reunir grupo, Convidar amigos, Entrar com código, Código da sala, Copiar código, Copiar link, Seed, Nova seed, Pequena/Média/Grande, `data-testid="room"`. O card de herói começa pelo nome do herói. `__tests__/game-adventure/lobbyBrowser.cjs` abre a aba e as opções avançadas nos dois layouts.

No modo compacto o painel da aba é a única região de rolagem vertical: a grade de heróis cresce com os cards, e a aba Herói volta ao topo sempre que o herói confirmado no lobby muda, para mostrar o detalhe atualizado, mesmo que a confirmação seja de um pedido anterior ao último toque. Uma escolha confirmada pela sessão enquanto outra aba está aberta não mexe na rolagem dessa aba; o retorno ao topo fica para quando o jogador voltar a Herói. O retorno da cópia (sucesso ou campo manual) pertence ao código da sala em que foi feito e some quando a sala muda.

## Testes

`AdventureHeroCatalog.test.ts`, `AdventureLobbyView.test.ts`, `AdventureLobbyNpc.test.ts`, `AdventureLobbyNpc.browser.test.cjs` (NPCs no solo, no compacto, no cooperativo e na retomada), `AdventureLobbyDecisions.test.ts`, `__tests__/ui/AdventureLobbyRoving.test.ts` e, no navegador, `AdventureLobbyUx.browser.test.cjs` (sete resoluções, busca, diálogos e cópia).
