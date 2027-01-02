# Aventura A04 · Contratos

O anfitrião decide as assimilações e interceptações. A réplica lê o quadro de metamorfose do ator, o vórtice e as sucções com origem, duração, tempo decorrido e identificador crescente por Remulo. Repetir um quadro não deve reiniciar a trajetória nem registrar um vórtice lógico no convidado.

O campo opcional `essences` identifica a aquisição separadamente da sucção de Belzebu. Inclui o doador, a forma, a origem, o tempo decorrido e a espera da legenda. Cada réplica aceita apenas identificadores novos por Remulo. O salvamento conserva apresentações pendentes sem sortear novamente ou executar a habilidade.

O lobby separa clientes anteriores à inclusão de Uriel. `AdventureReplication` envia o estado `solar` do anfitrião. `AdventureUrielEffects` reconcilia as áreas por ator e ocorrência, sem executar combate; o rastro da arma já segue pelo canal de sprites `perRoundFx`. O canal de ações valida o andar, a origem, a vítima e a visibilidade dos sons.

`AdventureLobby.version` inclui a revisão de temas do Covil. O convidado lê a área anunciada pelo anfitrião, inclusive a direção e os centros das marcas. O anfitrião resolve os acertos e materializa o ouro do baú uma vez, inclusive quando os clientes interagem simultaneamente.

Na A13, a versão do lobby separa clientes que conhecem as novas espécies e preparações. O anfitrião resolve o deslocamento e envia as posições, o escudo e o aviso do golpe. O convidado reproduz a área e o impacto sem aplicar força local. Metades `half:<sala>:<membro>:<serial>` referenciam um Slime do grupo original e usam o canal de atores extras.

O protocolo de temas leva a escolha pela configuração da sala. A autoridade replica os avisos dos inimigos e teias e raízes por ator; o convidado aplica as restrições à predição local. A Nevasca do Criomante viaja pelo mesmo aviso por ator (com a mana e o quadro já replicados); cancelada no anfitrião, some no convidado no quadro seguinte. Cópias invocadas levam o aviso no estado do minion de `AdventureA10Events`, desenhado pelo convidado com o mesmo `drawStrike`. O aviso composto do chefe viaja na visão da expedição, inclusive na reposição integral.

[A09](game-adventure-heroes-a09.md) acrescenta linhas de corrente e constelação aos frames. O convidado desenha a geometria recebida; apenas o anfitrião decide contatos e aplica efeitos.

O protocolo `pilots-4` identifica cada reanimação por socorrista e aliado caído. `AdventureA10Events` reconcilia invocações e efeitos compostos por quadro; `AdventureCombatEvents` ordena resultados pontuais do anfitrião. [Contrato e roteiro](../docs/adventure-multiplayer.md).

O comando de entrada leva `aimSource` (`mouse` ou `touch`) junto do vetor de mira; `commandValid` rejeita outras origens e a revisão `aim-1` do protocolo separa clientes sem o campo. O anfitrião interpreta a origem, escolhe e revalida o [alvo automático](game-adventure.md#ataque-automático) de qualquer herói e replica orientação, animação e dano nos quadros. Comando válido com mira nula libera o automático; comando ausente, expirado ou bloqueado por painel não.

O anfitrião envia a [experiência](game-adventure-experience.md) absoluta em `Formation` com a revisão de `economy-state`. O convidado usa a mesma curva para derivar o requisito local. Na sincronização integral não há aviso retroativo de ganho. A sessão filtra tentativas antigas antes de entregar mensagens à cena.

`characterDetails` projeta alcance, movimento, funcionamento e descrição da habilidade a partir do combatente efetivo do anfitrião. `characterChanged` detecta mudanças de atributos e cargas inclusive sem mochila aberta. Recursos atuais chegam nos quadros de combate. Uma consulta local por C não envia comandos de formação nem de equipamento.

`economy-state` publica equipamentos, temporários e ficha dos NPCs por ID de instância. A carteira humana é individual. O anfitrião resolve `target` pela formação atual e ordena consumo, disputa de estoque e transferência de equipamento. A vida dos aliados continua nos quadros da simulação. A sincronização integral repõe o mercado e o grupo sem repetir o pedido.

O anfitrião decide esquiva e impacto das áreas do chefe. `ExpeditionRuntime` envia pelo canal confiável o aviso com andar e sequência, a preparação periódica e o encerramento. O impacto leva a geometria final em mensagem transitória, inclusive se todos escaparem. Cancelamento e reposição integral enviam apenas o estado vigente. O convidado descarta impactos repetidos. `AdventureReplication` transmite posição, quadro, vida, escudo e o estado textual “Esquivando”. No convidado os NPCs permanecem sem controle local ou simulação de dano. A retomada recupera o aviso e recalcula os caminhos de esquiva.

A assinatura de entrada usa a formação inicial dos inimigos, a reserva e o layout econômico antes de aplicar posições persistidas. O anfitrião restaura o andar antes de liberar a sessão e transmite memória em blocos, economia por participante e estado dos atores. O documento de persistência e as credenciais permanecem locais.

O protocolo da [expedição](game-adventure-expedition.md) acrescenta credencial individual, votos por revisão e apresentação confiável do chefe. Cada descida troca a tentativa e reaproveita a sala.

Nos golpes comuns do Covil, `risks` anuncia a geometria e a sequência por ator. Só a resolução da habilidade pelo anfitrião emite `common-impact` pelo canal confiável. O convidado deduplica a confirmação e apresenta a ruptura após recalcular a visão local. Se o quadro rápido ainda não revelou o ator, a confirmação aguarda por um intervalo curto do relógio de combate. Expiração, troca de fase, inativação, novo golpe ou descarte da cena encerram a espera. Um cancelamento apenas remove o aviso. A apresentação não reaplica dano.

A revisão `party-6` do protocolo acrescenta `npcs` ao lobby publicado. `readLobby` exige a lista, recusa lugar fora de 2..4, lugar já ocupado por humano ou NPC, herói repetido entre humanos e NPCs, herói desconhecido e total acima dos quatro lugares. Só o anfitrião altera NPCs (não há mensagem de convidado para isso); a admissão e a efetivação da entrada usam a mesma vaga livre de `AdventureLobby`, preservando o lugar de quem reconecta. Na partida os NPCs do lobby chegam ao convidado como qualquer companheiro, pela formação replicada. [Lobby](game-adventure-lobby.md#npcs-no-lobby).

A06: [grupo e recrutamento](game-adventure-party.md). A oferta, revisão, painel, nível coletivo e composição acompanham os estados confiáveis da A05. Os índices dos NPCs são exclusivos por tentativa. Quadros ou impactos antigos não podem atingir um substituto.

Extensão A05: [economia](game-adventure-economy.md). O canal confiável transporta pedidos e revisões individuais; cada mudança de bloqueio invalida os comandos anteriores pelo campo `epoch`. A reposição integral inclui a mochila e o mundo econômico. Os limites de vida e mana dos humanos acompanham os quadros de combate.

Sem rede o lobby mantém a seleção e o convite em memória, bloqueia criar/entrar e mantém o solo. `AdventureSession.connect` também verifica a conectividade. O worker só atende arquivos públicos inventariados; sinalização e salas dependem da rede. A entrada virtual percorre a replicação existente.

As decisões do anfitrião no lobby (autorizar a recuperação de um herói sem credencial e dispensar companheiros excedentes) não bloqueiam mais a página: a sessão as publica em `decision`, a tela responde por `decide` e cada resposta revalida o lobby. Veja [lobby](game-adventure-lobby.md).

Decisões de 19/12/2026 (GRI-179):

1. **D1 — Quantos humanos?** Até quatro com heróis exclusivos desde a [GRI-214](../docs/evidence/gri-214/README.md). `AdventureLobby` reserva a primeira vaga disponível. Mudanças de escala ou seed invalidam confirmações; trocar o próprio herói exige nova prontidão. No protocolo `adventure-4`, `materialized` transporta a planta econômica, o tesouro e os encontros já definidos antes da assinatura da tentativa. A sincronização integral leva as bases dos inimigos na ordem fixa dos atores e as identidades usadas na escala. `boss-bases` comunica a escala na entrada do chefe. Os quadros rápidos continuam sem essas bases. Como podem chegar antes do pacote confiável, aplicar as bases preserva a vida atual, o escudo, a mana, o alvo e o estado ativo já recebidos.
2. **D2 — Qual sinalização?** Soketi compartilhado via WSS. Um canal privado por sala anuncia o ingresso. Canais individuais recebem as descrições SDP com candidatos ICE. O tráfego de jogo segue pelos canais de dados.
3. **D3 — Quais caminhos?** Direto e relay de teste isolado. TURN público depende da configuração do operador.
4. **D4 — Quando entrar?** Lobby aberto antes do início. Durante a partida, somente reconexão na mesma aba por até 30 segundos. A credencial individual fica em memória. Sem comando o herói permanece vulnerável. A simulação aguarda as assinaturas de planta e elenco na carga inicial.
5. **D5 — Quem pausa e reinicia?** Menu individual, suspensão coletiva ao ocultar a aba do anfitrião, retomada explícita. Mortos acompanham um sobrevivente. Derrota coletiva e reinício exclusivo do anfitrião.
6. **D6 — Quem enxerga?** União da visão e memória dos vivos. A elegibilidade usa o alcance, o cone, a projeção e as obstruções de cada atacante. A memória da exploração persiste na tentativa.
7. **D7 — Onde assinar?** Somente nginx/njs na origem da aplicação, com autorização por sala, canal, identificação e socket. Sem simulação no servidor.

`AdventureSession` sobrevive à troca de tela e ao reinício. `AdventureScene` registra os personagens na equipe sem loja ou fusão. Solo e anfitrião usam a mesma física e os mesmos controladores. O convidado mantém as criaturas no estado de apresentação, recebe os quadros do rig e aplica a posição e os recursos oficiais. `AdventureReplication` usa revisões por tentativa, memória em blocos e eventos de impacto emitidos antes da morte. A predição reavalia deslocamentos pendentes contra a geometria conhecida. Reiniciar descarta sequências, histórico e objetos de apresentação. Sair fecha os canais e cancela as reservas. Não há alteração no formato dos saves.

Após a barreira inicial, cada convidado que retorna confirma a planta individualmente e recebe a reposição integral da memória e do estado, mesmo com outra vaga reservada. A visão predita é transitória; só o anfitrião grava exploração. Pausa e retomada têm controle de sequência independente do movimento. Se a sessão terminar durante o carregamento, o menu libera um novo início.

[Operação](../docs/adventure-multiplayer.md) · [Testes reais](../docs/evidence/gri-179/README.md)
### Memória de superfícies

`surfaces-1` identifica os blocos confiáveis de `AdventureReplication`: índice da célula, palavras assinadas das linhas do piso e, em seguida, da face. O anfitrião envia células alteradas; na reconexão envia `reset-memory` e a exploração integral. O cliente valida índice, comprimento e conteúdo antes de substituir uma célula. A predição só afeta a visão atual. Cada cliente calcula sombras localmente.

`lights-1` identifica a emissão opcional no estado de um sprite visível. `AdventureCombatEvents` consulta o registro de `DungeonLighting` no anfitrião e envia os parâmetros e o tempo transcorrido no relógio de combate. O convidado valida esses dados e sincroniza a fase no sprite de apresentação. Isso inclui Fireball, Explosion e FireHit; uma flecha comum continua sem emissão. A seleção de luzes e a oclusão respeitam os recursos de cada cliente.


## Trono Infernal e Necrópole

O anfitrião replica guardas comuns como extras com identidade `guard:<sala>:<membro>:<serial>`. O convidado associa o guarda ao Necromante desse encontro. Os guardas do Lich usam os extras do chefe. O convidado só reproduz o estado recebido e remove os extras ausentes na reconciliação.

## Luna — Sacerdotisa da Lua

O anfitrião sorteia as salvas de Luna e publica sprites pelo AdventureCombatEvents. A postura vem de forms; pendingCombat preserva espera, curva, alvo, voo e proteção restante.

O catálogo `pilots-8` inclui Luna e Abel. `actions-20` identifica a versão que combina os eventos lunares com o quadro de combate de Abel.

## Abel

O quadro de Abel acrescenta consagração, atributos ofensivos efetivos e poder base do nível ao final da linha do ator. Cada participante posiciona os brilhos pelo quadro visível e pela vida atual. A réplica econômica deixa esses atributos sob controle dos quadros de combate para que a prévia de poção use o mesmo poder do anfitrião. A versão das ações impede conexão com o catálogo anterior.

## Silvano (GRI-264)

`AdventureA10Events` replica a textura, o quadro e a cor de cada fera. A troca de textura funciona mesmo com a mesma identidade. Só o anfitrião repõe feras. `pilots-6` identifica o catálogo com Silvano e os heróis já integrados à `main`.

## Neryssa — Maré da Vida (GRI-262)

`AdventureA10Events` leva a posição, direção e lado de cada Maré visível nos quadros da replicação. O convidado cria o rastro pela dupla conjuradora e identificador da corrente e descarta o que sumiu. As bolhas, explosões e a dissipação da morte seguem exclusivamente em `shots` de `AdventureCombatEvents`, com a mesma identidade de sprite em sincronizações privadas e coletivas. Só o anfitrião escolhe alvos, calcula dano, desloca vítimas e concede escudos.

## Legião dos Caídos (GRI-266)

`actions-15`: `AdventureFallenLegion` reconstrói a formação pelo estado compacto de cada ator observado. A réplica amostra os atlas e as estrelas, sem aplicar condições, dano ou deslocamento. Os eventos sonoros viajam no canal de combate com andar, ocorrência, tempo e vítima para os contatos. A visibilidade e a sequência do mundo controlam a reprodução.

`actions-16`: o quadro de atores inclui a visibilidade de Cássio durante Últimos Ritos. Clientes não reconciliam o teleporte do ritual como movimento contínuo.

`actions-17`: o quadro mantém a visibilidade de Cássio e inclui a fase de Fervor Divino para a réplica de Godric.

`actions-19`: o quadro também carrega os atributos efetivos e a consagração de Abel. O campo opcional do ator é validado conforme o personagem: estado de Abel ou visibilidade de Cássio. A versão anterior da `main` já usa `actions-18` com Silvano.

Na guarda, a posição prevista ou interpolada de Maximus orienta a posição e a profundidade dos soldados. A partir da ordem, cada soldado segue a trajetória anunciada, independentemente da interpolação do general. O pulso mantém profundidade própria vinculada ao general. Entre pacotes, mudanças de visão podem revelar fileiras sem repetir as varreduras das lanças já desenhadas.

### Filomena (GRI-275)

O protocolo que inclui Filomena no catálogo e replica a seda exige versões compatíveis desde a negociação do convite. Clientes anteriores recebem a mensagem de incompatibilidade antes de entrar no lobby.

A réplica reconstrói a trama a partir da origem e do tempo restante, mesmo em duelo. A geometria é local e respeita a visão do piso. Uma mudança de origem substitui a estrutura anterior. Os pulsos pendentes têm uma camada independente.

`AdventureSilk` projeta os pontos e o tempo da conexão para os atores do quadro. O indicador segue a observação da réplica mesmo com a cena em `idle`. A mochila compara equipamentos com os pontos da mesma atualização econômica dos atributos. Pulsos visíveis no impacto exigem ambas as pontas observadas, inclusive quando uma delas acabou de morrer. A réplica anima esses pulsos até o fim mesmo quando os fios expiram antes da captura. A sincronização completa descarta pulsos anteriores. Os sprites dos projéteis e metamorfoses usam o fluxo de efeitos de combate.

## Serginho e a Guarda Real (GRI-273)

O anfitrião transmite a mana vigente e a vida e posição atuais de cada sombra. Durante o clipe de retorno, `returnPoint` preserva o ponto do efeito mesmo quando a sombra já caminhou antes da captura. Quadros antigos sem o campo continuam usando a posição do sprite.

O resultado da extração referencia o índice da vítima e o quadro. Dentro da janela de replicação, o convidado aguarda o cadastro da criatura (inclusive metades do Slime) e confirma o time inimigo e a visibilidade antes de apresentar a extração e o surgimento. A sincronização completa descarta pendências. O retorno é identificado por dono, conjuração e sombra durante o clipe, inclusive se Deatheater interromper a Assimilação antes da primeira captura. A transição de absorvida para ativa cobre a perda do quadro do clipe. Esses efeitos ficam fora da captura genérica. A coroa persistente usa a contagem enviada para cada dono visível, inclusive na sincronização completa, sem criar combatentes no convidado.

`transformations` registra cada conjuração mesmo quando `absorbed` está vazio. A réplica só apresenta uma sucção vinculada à ocorrência do mesmo dono e sequência. Se o dono morrer antes da captura, a posição do clipe ainda ativo permite concluir a apresentação sem recriar unidades.

`AdventureA10Events` é a única fonte da sucção e da transformação no convidado. `AdventureCombatEvents` exclui esses sprites da captura e da aplicação genéricas, inclusive em sincronizações completas.

Se a forma terminar antes do clipe de transformação, a captura continua enviando a ocorrência com as posições originais até a destruição do sprite. A réplica usa `visualOnly` para desenhar os efeitos sem manter sombras suspensas nem bloquear seu retorno.

O anfitrião resolve a extração. A réplica recebe o resultado associado à vítima e ao andar, a forma no quadro de combate, as sombras visíveis em AdventureA10Events e a composição na ficha. As mudanças de rolagens de Destiny invalidam a ficha dos personagens afetados.

Cada quadro da Assimilação identifica a conjuração por dono e sequência. Para cada sombra absorvida, envia ID de invocação, ID permanente, posição e profundidade. O convidado apresenta uma transformação por conjuração e uma sucção por sombra mesmo que tenha perdido o quadro da unidade viva. A sincronização completa registra a ocorrência silenciosamente. O retorno usa o vínculo da sombra com o dono.
