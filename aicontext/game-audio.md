# Áudio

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

Contatos no jogador têm prioridade máxima. `result` arbitra uma vez por resultado entre canais. Silêncio e saída continuam interrompendo a voz. As reconjurações reservam a mesma variante para preparo e impacto. `startPersistent` e `stopPersistent` identificam cada efeito pela ocorrência; apenas identidades ainda válidas retomam após pausa. A troca de rodada encerra todas. Expulsões pelo orçamento contam como descartes; paradas voluntárias ficam fora da contagem.

## Progressão · S20

`ProgressionAudio` pertence ao diretor da cena. Os sinais são locais, instantâneos e usam Interface. O cache prepara a próxima variante quando o áudio volta a ficar disponível e sempre que o cursor avança, inclusive se a voz anterior falhar ou chegar tarde. A arbitragem usa `victory` ou `defeat`, inclusive para futuros consumidores musicais.

A pausa comum interrompe a vitória e invalida a decodificação pendente. Só a voz selecionada por `terminal` na derrota da Aventura pode atravessar a pausa da cena após `idle`. Pausar o jogo inteiro também interrompe essa voz.

| Sinal | Torre | Aventura |
|---|---|---|
| `roundStart` | `startRound` aceito | Voto concluído com entrada em `battle` |
| `levelUp` | Fusão concluída | Crédito incremental aceito com avanço do grupo ou de NPC já conhecido |
| `roundVictory` | Vitória resolvida e aplicada | `won` após a última unidade da linhagem |
| `floorClear` | Andar avançado | Sala liberada na vitória |
| `reward` | Loot consolidado ou resgate aceito | Prêmio do chefe |
| `roundDefeat` | Perda com continuação | — |
| `gameOver` | Última vida | Derrota ao vivo sem morte humana recente elegível |

Na derrota da Aventura, `terminal` promove a voz de morte elegível antes de `idle` e pausa. O ouro da Torre continua com a V1, em complemento ao resultado. Níveis simultâneos compartilham uma indicação. Os ataques de nível, ouro, conclusão e prêmio são espaçados em tempo de áudio. Pausa, silêncio, prévia, restauração, nova rodada e descarte cancelam os complementos pendentes. A restauração da expedição usa `restore`; o fim ao vivo usa `liveEnd`. Nenhum marcador entra no save.

### Telemetria · audio / resultado

Na réplica cooperativa, `audio_result_restored` conta reposições silenciosas com vitória histórica ou encerramento histórico confirmado. `audio_result_repeat_suppressed` conta reentregas explícitas de vitória na mesma revisão já vencida. Restauração em batalha e retratos periódicos sem transição ficam fora dessas contagens. Os dois indicadores medem supressões anteriores à arbitragem e ficam separados das confirmações ao vivo.

Em `play_summary`, comparar `audio_result_played` (início ou promoção de voz já iniciada) com `audio_result_confirmed` (transição aceita inclusive em silêncio). `audio_result_duplicate` conta pedidos repetidos na arbitragem, `audio_result_conflict` conta outra chave para o mesmo resultado, `audio_result_dropped` conta pedidos de resultado perdidos na reprodução e `audio_level_grouped` conta lotes com agrupamento. Retratos históricos filtrados antes da arbitragem não geram pedidos. Manter `audioOverflow`, os filtros, janelas, retenção e dimensões descritos abaixo. Silêncio voluntário pode reduzir a proporção de reprodução. Sem cobertura de desktop ou offline; contadores e requisições nginx não medem percepção.

`Variations` alterna os arquivos por família sem sorteios de jogo. `BufferCache` compartilha carregamentos, mantém os buffers recentes e cancela a rede no descarte. O diretor descarta ações vencidas e agrupa contatos próximos. O mixer prioriza morte local e habilidades, limita vozes por família, canal e total, reduz canais secundários e comprime picos. A velocidade modifica a janela de preparação; o timbre permanece estável. Pausa, silêncio e mudança de rodada invalidam pedidos pendentes. A aba Sons isola a audição e interrompe a sequência ao desmontar.

## Telemetria · audio / iniciar

A preparação e o impacto de uma reconjuração ocupam vozes distintas. Cada um entra como pedido próprio ao disputar uma vaga e pode gerar um descarte por recusa ou expulsão.

`GameAnalytics.observe()` agrega em `play_summary` nas janelas de FPS e no encerramento. `audio_attempt`, `audio_activated`, `audio_played` e `audioFirstMs` registram uma vez por sessão a tentativa, disponibilidade, primeira voz iniciada e tempo desde a montagem. `audio_volume`, `audio_load`, `audio_decode`, `audio_requests`, `audio_dropped` e `audioOverflow` contam confirmações, falhas, pedidos, descartes e saturação. Ausência de contador significa zero; tempo ausente significa sem primeira voz registrada.

Compare somas de ativações por tentativa e descartes por pedido entre janelas de deploy, separando `mode`, `party` e `averageFps` e conferindo `samples`. Mantenha os filtros de produção, conectividade, DNT, desktop, prévia e debug. Não há mensagem de rede por som na telemetria, gravação de áudio ou identificação do jogador. O aceite artístico exige escuta.
