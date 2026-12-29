# Aventura cooperativa · GRI-179

### Exploração · S17

Use a mesma versão nas duas pontas. `economy-9` transporta `exploration` no recibo incremental com os identificadores do baú, quedas, coleta ou serial do recrutado. No consumo de poção, só o autor recebe a cópia e a sequência do pedido; os demais recebem apenas o paciente. O anfitrião distribui o resultado mesmo com o som desligado. A réplica cruza andar, revisão e mudança de estado; a visibilidade e a mixagem são locais. A reposição integral cancela apresentações pendentes.

Em `actions-12`, `door` inclui o andar. O primeiro entre ação e quadro incremental inicia a abertura. Em `expedition-12`, `transition: descend` anuncia a passagem de `won` para `loading` após o checkpoint. Só a chegada ao andar seguinte na nova tentativa consome essa confirmação. Nenhuma chave sonora entra no save.

### Covil do Dragão

`AdventureCombatEvents` valida ator, vítima, andar, vínculo de invocação e atualidade nas ações regionais. O chefe usa o portador, a sequência e o golpe do plano em `ExpeditionView`. As habilidades comuns usam `commonSequence` no aviso e o próprio `common-impact` do FX com `sentAt` do anfitrião. O receptor verifica espécie, desenho do golpe, geometria e idade. Uma confirmação antecipada aguarda a atualização da visão local dentro da janela de validade. O quadro completo invalida confirmações anteriores e permite retomar apenas a parte contínua vigente da preparação. Nenhum arquivo de áudio trafega entre jogadores.

Durante a descarga do Dragonete ou do Sopro do Ancião, o anfitrião observa `frozen` mesmo com o áudio local silenciado. O canal confiável `common-impact` leva `stopBreath`, andar, ator e sequência. O convidado interrompe somente a ocorrência correspondente, inclusive se ainda aguarda visibilidade ou decodificação. O bloqueio de movimento por si só preserva a descarga.

### Efeitos do Trono Infernal e da Necrópole

Cada participante calcula o ambiente com a planta, a visão local e as posições aceitas. A sequência de `ExpeditionView` orienta os avisos, a resolução e a fúria. O canal de combate recusa fases de chefe e ambientes enviados como ações avulsas.

O anfitrião confirma as ações das espécies mesmo com volume local zerado. A réplica confere andar, sequência, idade por `hostAge`, quadro aceito, espécie, ocorrência quando aplicável, origem e visibilidade de ator e vítima. A vítima viaja por índice e permite priorizar o perigo de cada jogador. O guarda precisa pertencer ao Lich indicado. A preparação pode ser interrompida por `stopCue`. Ao iniciar após decodificação, a réplica revalida a ação. Use a mesma versão nas duas pontas: ações regionais sem andar ou instante de envio são descartadas. Preferências, amostras e buffers ficam locais.

O lobby exige `actions-12` nos dois lados, versão que inclui o índice de som dos equipamentos (S12). As confirmações sonoras específicas da S05 e a ruptura natural exigem `sentAt` no relógio monotônico do anfitrião. O convidado usa `hostAge(sentAt, "upper")`, que soma a incerteza da sondagem à idade estimada antes de limitar o resultado a zero. Se esse limite superior atingir 200 ms, o som é descartado, inclusive após espera por visibilidade ou decodificação. Sem sincronização do relógio, a confirmação é descartada. `world` continua controlando a reconciliação. Quadros privados de reconexão também avançam essa sequência.

O evento `action` leva `occurrence` para a assinatura da habilidade e `step` para distinguir fases como o primeiro contato e os saltos de Statikk. A ruptura natural usa `shatter`, passo zero e vítima igual ao alvo congelado. O pacote de mundo traz `ice`, a lista atual de persistências visíveis (tipo, ocorrência, ator, posição e progresso). Cada quadro aceito substitui a lista anterior após a revelação local; perder um quadro não duplica aberturas. Na desconexão a réplica encerra as vozes e na retomada usa o novo estado. Áudio local desativado não impede o envio pelo anfitrião. O caminho visual da corrente de Rodolfo permanece separado.

`actions-12` acrescenta a atribuição opcional `shot[15] = [índice do dono, ocorrência, índice do hospedeiro?]` às representações principais da S07. A posição 14 continua reservada à luz. A textura distingue cabeça, película, nuvem e formiga; apenas a formiga requer hospedeiro. O cliente valida a associação com o personagem e atualiza a posição pelos quadros aceitos. Após `reveal`, limita a reprodução aos membros observados e visíveis, remove os ausentes e recupera camadas contínuas na reposição integral. Eventos instantâneos anteriores à reposição expiram. Volume, variantes, amostras e orçamento de vozes são locais.

Se o estado correspondente se perder, o primeiro quadro posterior aceito delimita o prazo do evento confiável. A revelação ainda exige visibilidade do ator, do ponto e da vítima indicada. O último contato de uma salva permanece agrupado durante a janela de entrega após a revelação final. `endPrime` encerra pelo canal confiável o armamento de um frasco de Maricuri pelo dono e pela ocorrência, inclusive quando a voz ainda aguarda o quadro ou a decodificação. O anfitrião envia o encerramento somente pelas conexões que receberam o início. Um armamento oculto não gera aviso de fim e uma reconexão não herda avisos da conexão anterior.

Desde `expedition-11`, o retrato confiável do anfitrião marca a entrada em batalha, a vitória e a reposição integral (`transition`: `battle`, `won`, `restore`). O quadro integral de encerramento ao vivo traz `liveEnd: true`; a reposição de uma partida encerrada omite a marca. O cliente reproduz localmente apenas a transição nova. A evolução usa a formação já aceita pela economia, cujo retrato inclui `floor` para descartar entregas de outro andar. Mantenha todos os participantes na mesma versão.

O `economy-state` incremental pode trazer `trade` privado para o autor da operação, ligado à sequência do pedido. Recusas também consomem sequência. A soltura pública informa `placed`, a referência ao objeto criado no chão. Cada cliente verifica a visão local para reproduzir o contato. Os campos são opcionais: um anfitrião antigo deixa essas confirmações silenciosas. Sincronização integral descarta pendências.

O Covil requer `themes-4` no identificador do lobby. Anfitrião e convidado precisam da mesma revisão. O anfitrião determina a oferta de recrutamento, o saque do baú e o plano do chefe. Para reproduzir a disputa de recursos e a reconexão com sinalização local, execute `AdventureA14Coop.browser.test.cjs` com `LOCAL_SIGNAL=1`.

Em `expedition-8`, a ruptura dos ataques comuns do Covil usa `common-impact` (andar, ID do ator e golpe com geometria e sequência). O pacote viaja pelo canal confiável da tentativa. O convidado descarta duplicatas e avisos rápidos que já tiveram impacto. `AdventureA14CommonImpact.browser.test.cjs` compara dois clientes durante um cancelamento e uma resolução.

O lobby tem quatro lugares, contando o anfitrião. Lugares livres podem ser ocupados por amigos ou por NPCs: o anfitrião usa **Adicionar NPC**, **Trocar personagem** e **Remover**, e os convidados veem as mudanças na hora ([GRI-228](evidence/gri-228/README.md)). A vaga livre de menor número recebe o próximo convidado; com os quatro lugares ocupados por humanos e NPCs, a entrada é recusada com “Grupo cheio”. Um NPC está sempre pronto e não exige nova confirmação dos convidados. A revisão `party-6` leva os NPCs do lobby; a `party-7` (GRI-232) leva o nível e a barra própria de cada NPC na formação. Clientes anteriores não entram na sala. O grupo pode ter até seis integrantes contando os NPCs, inclusive os recrutados durante a expedição. A [GRI-214](evidence/gri-214/README.md) requer clientes atualizados juntos. A revisão `aim-1` ([GRI-225](evidence/gri-225/README.md)) acrescenta ao comando a origem da mira (mouse ou toque); clientes anteriores não entram na sala. Ao retomar, os convidados recebem as salas, os pontos de entrada dos inimigos e o layout salvo antes de conferir a assinatura. O anfitrião envia as bases dos inimigos e a composição usada no cálculo pelo canal confiável na sincronização integral. A confirmação da batalha atualiza as bases do chefe.

O anfitrião escolhe a masmorra. Trocar tema, tamanho ou seed invalida a confirmação anterior. O grupo retoma o tema salvo. A assinatura inicial inclui configuração, mapa de células, portas, tesouro, economia e nomes e posições dos atores. Veja as [gravações simultâneas](evidence/gri-186/README.md).

No protocolo `pilots-4`, duas duplas podem reanimar aliados simultaneamente. Cada dupla acompanha o próprio progresso. O anfitrião envia textura, postura, recurso e velocidade antes da aplicação do quadro. Invocações têm IDs `summon:` próprios; os pares desenham sprites e barras, sem combatentes locais. O quadro do clone de Chichi identifica o beneficiário de Renewing Mist em `mist` pelo índice do ator ou ID da invocação. A ausência do vínculo encerra o feixe. Resultados de Destiny, o trajeto dos raios de Rodolfo e variantes de invocação viajam em `combat` com sequência monotônica. A reconexão repõe os canais ativos sem repetir os impactos. [Roteiro com dois clientes](evidence/gri-185/README.md).

O anfitrião concede a experiência integral de cada abate ao grupo, inclusive a caídos e vagas reservadas. Ao reconectar, o participante recebe o saldo atual. Na ficha **C**, o companheiro mostra a própria barra e a XP desde o ingresso. Ele entra um nível abaixo do grupo e sobe pelo próprio XP; o andar não muda o nível de ninguém. A escada confirma o progresso no navegador do anfitrião. Use a mesma versão do jogo em todos os clientes.

Na retomada, o anfitrião escolhe **Reunir grupo** e compartilha o novo convite. Selecione o mesmo herói no navegador original para apresentar a credencial local. Em outro navegador, peça ao anfitrião que aprove a recuperação. Todos confirmam a entrada do chefe e a descida. Para reanimar, aproxime-se do aliado, pressione E e fique parado até a conclusão.

O navegador do anfitrião grava o andar em curso, inclusive no primeiro andar. Ao fechar a sala, aguarde a confirmação de saída. Se o salvamento falhar, confira o espaço local e feche outras abas da expedição antes de tentar de novo. As versões precisam coincidir: antes de jogar, os clientes conferem a planta, a reserva de tesouro, as posições iniciais e o layout das interações. A sala recebe o estado recuperado pelos mesmos canais da reconexão.

### Recrutamento · GRI-181

Qualquer humano vivo junto ao recruta pode decidir. A primeira decisão válida recebida pelo anfitrião fecha a oferta para todos. A ficha só bloqueia os comandos de quem a consulta. O companheiro segue quem o recrutou e procura outro humano se perder seu guia. A reconexão recupera o grupo atual. [Roteiro e gravações](evidence/gri-181/README.md).

O painel de código está disponível aos participantes vivos. O anfitrião valida a abertura e cada criação pelo canal confiável, vinculando a mochila à conexão. O jogador continua vulnerável com o painel aberto. A reconexão recebe a ficha atual e os acúmulos ainda válidos de cada cópia. [Validação de debug e combate](evidence/gri-204/README.md).

### Equipamentos compartilháveis · GRI-180

Ao coletar moedas, o anfitrião divide o total entre os humanos, inclusive mortos e vagas reservadas. O resto das pilhas de monstros comuns e fortes entra na próxima divisão dessas fontes, inclusive depois de salvar, retomar ou descer. Se ainda faltar ouro para uma parcela, todos recebem um aviso. Baús e pilhas antigas sem origem mantêm a divisão inteira independente. O primeiro pedido válido de coleta ou compra vence. Para transferir, arraste o item para o cenário ou use **I → Soltar** e peça ao aliado para coletar com **E**. A loja tem estoque único. Abrir um painel interrompe seus comandos e mantém o mundo em movimento. **Esc** fecha primeiro o painel. [Testes e vídeos](evidence/gri-202/README.md).

Em **Jogar → Aventura**, selecione o tamanho da Dark Dungeon, a seed opcional e um herói disponível. Para jogar sozinho basta iniciar. Para jogar com amigos, use **Convidar amigos** e compartilhe o link ou o código. A cópia manual funciona em origens sem acesso à área de transferência. O link abre o lobby e o fragmento é removido do endereço. Quem tem o código pode pedir entrada até a partida começar. Compartilhe apenas com pessoas de confiança.

Os convidados precisam confirmar **Estou pronto** após mudar de herói ou de configuração. **Esc** abre o menu local. Ocultar a aba do anfitrião suspende o grupo até ele clicar em **Continuar**. Um convidado desconectado fica parado e vulnerável. Mantenha a aba aberta: a reserva dura 30 segundos. A morte muda a câmera para um aliado vivo. Apenas o anfitrião reinicia. Sair como anfitrião encerra a sessão.

## Configuração no host

A imagem usa `ngx_http_js_module` do próprio nginx sem privilégios. O Compose carrega o arquivo opcional `.env.adventure` relativo ao projeto em execução. Crie-o com acesso exclusivo do operador (0600). Ele não faz parte do contexto de build nem do Git. Para cada prévia que use outro diretório, disponibilize o arquivo nesse diretório antes de recriar o container. O nome do projeto Compose determina `ADVENTURE_SIGNALING_NAMESPACE`; use nomes distintos para ambientes diferentes. Use HTTPS fora de redes confiáveis.

| Variável | Valor de operação |
|---|---|
| `PUSHER_HOST` | `pusher.nandoburgos.dev`, sem esquema. Cliente WSS na porta 443. |
| `PUSHER_APP_ID`, `PUSHER_APP_KEY`, `PUSHER_APP_SECRET` | Valores `SOKETI_DEFAULT_APP_*` da instalação compartilhada. A assinatura privada usa key e secret; o ID é administrativo. Mantenha os eventos de cliente habilitados. |
| `ADVENTURE_SESSION_SECRET` | Segredo aleatório exclusivo do ambiente, independente das credenciais do Soketi. |
| `ADVENTURE_STUN_URLS` | Lista separada por vírgula de URIs `stun:` acessíveis aos participantes. |
| `ADVENTURE_TURN_URLS`, `ADVENTURE_TURN_SECRET` | Lista de URIs `turn:`/`turns:` e segredo compartilhado com TURN REST. O nginx emite usuário com prazo e senha temporária. Prefira UDP com alternativa TCP/TLS para redes restritas. |

Nenhuma dessas opções usa prefixo `VITE_`. Para desenvolver com o assinador de uma imagem local, rode `ADVENTURE_PROXY=http://127.0.0.1:18179 pnpm dev-nolog`. Encaminhe `Host` com porta e `Origin` intactos. Sem credenciais o endpoint retorna 503 e a sinalização fica desabilitada. O navegador só acessa o endpoint ao usar multiplayer. A porta interna da imagem permanece 8080.

## Contrato de rede

O nginx restringe `POST /adventure/signal` por origem, tamanho e frequência. A sala vive em memória no nginx por até seis horas ou até o encerramento explícito. Criar e ingressar retornam credenciais de escopo limitado. O assinador aceita apenas o canal da sala e o canal individual autorizado. Com TURN configurado, os dois participantes renovam as credenciais pela operação `ice` antes de cada negociação, usando a autorização da própria sala e participante. A validade é de até uma hora, limitada ao prazo da sala. Reiniciar o container pode invalidar convites e recuperação; conexões P2P já negociadas continuam independentes da sinalização.

O anfitrião usa uma conexão por convidado. O canal `control` ordenado entrega lobby, carregamento, interações, eventos e recuperação. `state` descarta atualizações antigas. A configuração e a identidade da planta são verificadas antes da liberação da simulação. O anfitrião decide alvos, colisões, recursos, efeitos e resultado. O convidado antecipa seu movimento e reconcilia com a sequência confirmada. A sessão não usa `localStorage`.

Um caminho direto na mesma rede não garante passagem por todos os NATs. A validação local usa coturn isolado, sem portas públicas. Para oferecer relay pela internet, o operador precisa configurar um serviço TURN acessível aos jogadores, com credenciais temporárias, limites de alocação, restrições de destinos e faixa de portas de relay liberada. [Evidências e reprodução](evidence/gri-179/README.md).
