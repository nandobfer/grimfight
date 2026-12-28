# Áudio

Na Torre, `duringTrade` compartilha a identidade da soltura entre os manipuladores síncronos. Na Aventura a identidade é o pedido local. O diretor captura a identidade antes da decodificação e compara cada voz iniciada com o desfecho registrado, distinguindo a repetição bloqueada da duplicação audível. O diretor aquece o atendimento quando o canal de interface fica audível. O som só começa durante a mesma visita e dentro da janela `budget.merchantLate`. Uma decodificação tardia abastece o cache para a próxima abertura. Fechar, desconectar ou receber um estado integral invalida a visita.

Na compra por clique com voo, a loja confirma a transação imediatamente e `StorePurchaseAnimation` toca o contato do destino na chegada. Na Aventura, `EconomyView.arrival` vale apenas para a publicação do recibo. Interromper o voo de compra descarta o contato opcional. Na troca de slots, o contato é a única confirmação: um novo gesto conclui a troca já aplicada e antecipa esse contato uma única vez.

`CommerceAudio` pertence ao diretor da cena. `touch` cuida da manipulação; `record` registra a decisão da regra e `settle` solicita a voz. `report` encadeia os dois para operações com recibo direto. Na bolsa da Torre, o desfecho vem dos índices dentro da categoria antes e depois da soltura, independentemente do retorno do painel usado para solicitar o contato. A posição é opcional e só acompanha acontecimentos no mundo ou tabuleiro. O início bem-sucedido no mixer confirma a reprodução. O pacote `comercio-18` está em `CommerceSounds`, incluído pelo catálogo geral. [Medição e escuta](../docs/evidence/gri-238/README.md).

`game/main.ts` recebe o contexto iniciado pelo gesto de entrada e entrega-o ao Phaser. A destruição do jogo fecha o contexto. `Game` e `AdventureScene` instalam um `AudioDirector` por cena ativa após hidratação. Cada diretor possui um mixer ligado ao destino do Phaser. Ao reiniciar a cena o diretor anterior libera nós, fontes, assinaturas e requisições; o contexto pertence à instância de jogo.

`AudioSettings` usa `gameStorage()` e `grimfight:audio-settings:v1`. Valores inválidos voltam ao padrão por campo. O arraste aplica o volume imediatamente; a confirmação grava. Não altera o DTO das partidas. Sem Web Audio a simulação continua. O menu inicial pode editar as preferências antes da criação do Phaser.

## Acontecimentos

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
