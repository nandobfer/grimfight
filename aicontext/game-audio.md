# Áudio

`game/main.ts` recebe o contexto iniciado pelo gesto de entrada e entrega-o ao Phaser. A destruição do jogo fecha o contexto. `Game` e `AdventureScene` instalam um `AudioDirector` por cena ativa após hidratação. Cada diretor possui um mixer ligado ao destino do Phaser. Ao reiniciar a cena o diretor anterior libera nós, fontes, assinaturas e requisições; o contexto pertence à instância de jogo.

`AudioSettings` usa `gameStorage()` e `grimfight:audio-settings:v1`. Valores inválidos voltam ao padrão por campo. O arraste aplica o volume imediatamente; a confirmação grava. Não altera o DTO das partidas. Sem Web Audio a simulação continua. O menu inicial pode editar as preferências antes da criação do Phaser.

## Navegação · S19

`GameApp` monta `NavigationAudio`. O gesto confiável habilita Web Audio e aquece algumas variantes antes do canvas. `navigation.launch()` entrega o contexto a `main.ts`. O primeiro diretor transfere o destino do mixer para `manager.destination` e assume seu descarte, preservando a confirmação em curso. A destruição do jogo fecha o contexto transferido. Um gesto de saída pode abrir o ciclo seguinte enquanto o Phaser termina o anterior.

`navigateSound` recebe só chaves de `NavigationSounds`. Elas usam o canal Interface, estéreo central, mesmo durante a pausa. O diretor bloqueia essas chaves em `emit` e `play`. Ouro e baú continuam sob as regras do mundo. Escolhas específicas substituem o clique genérico. Foco, hover, texto, progresso e hidratação são silenciosos.

Uma recusa assíncrona que devolve o jogador ao menu usa o contexto ativo. `PhaserGame` pausa a instância na desmontagem e `NavigationAudio` libera a destruição ao terminar a voz, no próximo gesto ou ao vencer o prazo de segurança. A alternância de variantes considera apenas vozes iniciadas e prefere uma alternativa já decodificada. A primeira tentativa de desbloqueio termina na resposta do navegador, no próximo gesto ou no prazo de resposta do mixer. Uma recuperação posterior preserva a falha inicial.

`useAdventureLobby` compara instantâneos locais de `LobbyAudio` após cada confirmação de `AdventureSession`. Uma admissão estabelece a referência inicial; a reconexão a substitui em silêncio. A reserva de vaga sinaliza indisponibilidade. Apenas a remoção sinaliza saída. A revisão de configuração evita cancelamentos em cascata. Decisões usam o ticket vigente; a cópia de convite também verifica a sala e o pedido ainda ativo.

## Acontecimentos do piloto

| Chaves | Confirmação |
|---|---|
| `slash`, `steel`, `block` | Ataque de Maximus, contato físico básico sem absorção, Raise Shield ou absorção real. |
| `arrow`, `arrowHit` | Soltura básica ou uma salva coletiva. O projétil valida a colisão antes do `onHit`, inclusive quando a habilidade o substitui. `resumeFlight` não dispara. |
| `fireball`, `fireHit` | Partida do projétil, impacto de fogo ou parede. O dano da habilidade de Megumin exclui impactos adicionais da área. |
| `explosion` | A conjuração começa no marcador de impacto. A reconjuração do trait permite ouvir a preparação limitada pelo tempo restante do `CombatClock`; o escopo do modificador ou a invalidação do ator cancela a preparação. Só a execução dispara o impacto. |
| `freeze`, `shatter` | Formação da primeira camada e saída da última com alvo vivo, ou contato de IceShard. A herança da camada na divisão é silenciosa. |
| `lightning` | Primeiro contato válido por corrente de Statikk. |
| `gold`, `chest` | Crédito ou abertura da bolsa na Torre; na Aventura, recibo de divisão positiva, ouro acumulado para a próxima divisão ou abertura aceita, somente em revisão nova e incremental. |
| `heal`, `death` | Recuperação positiva de vida e morte de unidade ativa em combate. |

O catálogo define o canal de interface para ouro e baú, sem posição; os demais usam combate. A Torre usa o centro da câmera. A Aventura usa o herói ou o aliado acompanhado e atenua detalhes distantes. O anfitrião publica os acontecimentos visíveis mesmo com áudio local desativado. O protocolo `actions-2` indica o próximo quadro de mundo e, em contatos, a vítima visível. A réplica deduplica por sequência e toca imediatamente quando já observa o ator e enxerga o ponto. Se falta confirmação, aguarda a atualização de visão correspondente. Mortes já visíveis podem tocar imediatamente. A fila expira e é descartada na ressincronização. Predição e reposição integral não geram som.

Contatos no jogador têm prioridade máxima. `result` arbitra uma vez por resultado entre canais: a Torre usa a recompensa e a Aventura preserva a última morte até o fim do arquivo através da pausa de derrota. Silêncio e saída continuam interrompendo a voz. As reconjurações reservam a mesma variante para preparo e impacto. `startPersistent` e `stopPersistent` identificam cada efeito pela ocorrência; apenas identidades ainda válidas retomam após pausa. A troca de rodada encerra todas. Expulsões pelo orçamento contam como descartes; paradas voluntárias ficam fora da contagem.

`Variations` alterna os arquivos por família sem sorteios de jogo. `BufferCache` compartilha carregamentos, mantém os buffers recentes e cancela a rede no descarte. O diretor descarta ações vencidas e agrupa contatos próximos. O mixer prioriza morte local e habilidades, limita vozes por família, canal e total, reduz canais secundários e comprime picos. A velocidade modifica a janela de preparação; o timbre permanece estável. Pausa, silêncio e mudança de rodada invalidam pedidos pendentes. A aba Sons isola a audição e interrompe a sequência ao desmontar.

## Telemetria · audio / iniciar

A preparação e o impacto de uma reconjuração ocupam vozes distintas. Cada um entra como pedido próprio ao disputar uma vaga e pode gerar um descarte por recusa ou expulsão.

`GameAnalytics.observe()` agrega em `play_summary` nas janelas de FPS e no encerramento. `audio_attempt`, `audio_activated`, `audio_played` e `audioFirstMs` registram uma vez por sessão a tentativa, disponibilidade, primeira voz iniciada e tempo desde a montagem. `audio_volume`, `audio_load`, `audio_decode`, `audio_requests`, `audio_dropped` e `audioOverflow` contam confirmações, falhas, pedidos, descartes e saturação. Ausência de contador significa zero; tempo ausente significa sem primeira voz registrada.

Compare somas de ativações por tentativa e descartes por pedido entre janelas de deploy, separando `mode`, `party` e `averageFps` e conferindo `samples`. Mantenha os filtros de produção, conectividade, DNT, desktop, prévia e debug. Não há mensagem de rede por som na telemetria, gravação de áudio ou identificação do jogador. O aceite artístico exige escuta.

## Telemetria · audio / navegar

Em `play_summary`, o prefixo `audio_nav_` agrupa `accepted`, `muted`, `responded` (após `source.start`), `dropped`, `duplicates`, `unlock_attempt`, `unlock_failed` e `overflow`. Compare a soma de respostas com a de ações aceitas menos silenciadas. Separe janela de deploy, modo, composição, FPS e amostra; uma resposta pode chegar na janela seguinte. O menu acumula até entrar na partida ou encerrar (`mode=menu`, zero amostras, FPS desconhecido). O jogo mantém até 12 amostras de cinco segundos ativos por janela. O descarte dos contadores evita repetição entre `pagehide` e desmontagem.

Mantêm-se a retenção e elegibilidade do tracker existente. Desktop, offline, DNT, prévias, debug, bloqueadores e encerramentos incompletos limitam a cobertura. Os contadores não incluem campos livres, convites ou identidades. Iniciar uma voz não comprova percepção humana.
