# GRI-257 · Audio Rig S16 · Covil do Dragão

**Aceite artístico pendente.** Falta o dono ouvir as variantes em jogo, registrar o parecer e resolver eventuais ressalvas antes do merge. Não houve escuta em navegador nem sessão real em dupla nesta etapa.

## Mapa de eventos

| Origem | Som, posição e confirmação |
|---|---|
| `DungeonAudio` | `vaultAir` sustenta a câmara; `vaultFire` dá lugar a `vaultFight` no confronto. `vaultStep`, `vaultStone` e `vaultPresence` acompanham o percurso, os detalhes e a proximidade de inimigos visíveis. |
| Tesouro | `vaultHoard` usa centros de `treasureGleam` ou o perímetro decorado visível da câmara e sala de tesouro. O fogo é difuso. O metal ambiente não aciona `gold` ou `chest`. Ouro e raio continuam V1. |
| Saqueador, Dragonete, Bombardeiro e Ancião | `species16` liga passo, ataque, reação e queda à espécie. O ataque identifica a vítima. Bloqueio e escudo preservam precedência. `elderRage` acompanha a fúria, com prioridade inferior aos avisos. |
| `kobold_raider`, `drake`, `kobold_bomber` | Estocada, sopro curto e carga: aviso e preparo da ocorrência, ruptura na execução e dissipação. A carga explode no círculo; os outros partem da origem. O convidado usa a confirmação do FX comum. |
| `dragon-bite`, `elder-breath`, `tail-sweep`, `ember-rain` | Mandíbula, inspiração, arrasto e brasas têm conjuntos próprios `warning/build/burst/tail`. A Torre usa a rotação por espécie, a Aventura o ID do plano. Chuva usa um círculo visível; a ruptura é única mesmo com vários alvos ou esquiva total. |

O relógio de combate limita o preparo e recalcula o trecho com a velocidade. A resolução do golpe governa FX e áudio. A descarga do sopro para em interrupção, nova ocorrência, congelamento, morte, destruição ou fim da rodada. As variantes seguem `Variations`, sem sorteio de gameplay.

## Produção offline

52 famílias × A/B/C = 156 MP3 distintos, 3.536.478 bytes. [Receita, créditos e manifestos](../../../assets-src/audio/packages/covil-16/). Doze amostras CC0 de Kenney e Versilian Studios. Cache disponível para `uv run --offline --no-project` com NumPy 2.5.5, SciPy 1.18.1, SoundFile 0.14.0 e ImageIO-FFmpeg 0.8.2. Conversor do pacote, sem ferramentas de sistema.

```sh
export PATH="$HOME/.local/bin:$PATH" TMPDIR=/tmp/opencode UV_CACHE_DIR=/tmp/opencode/gri257-uv
export SFX_SOURCE="$HOME/grimfight-maddox/sfx-piloto"
export SFX_VSCO="$HOME/dndicas-maddox/acervo-dnd-105-v2/fontes/vsco.zip"
pnpm audio:generate covil-16
pnpm audio:generate covil-16
SFX_LAIR=/tmp/opencode/grim-covil-16-ZD6Wkd pnpm audio:import covil-16
```

Em nova execução substitua `SFX_LAIR` pela saída conferida. `diff -qr` entre `grim-covil-16-ZD6Wkd` e `grim-covil-16-zeavTg` sem diferenças, inclusive WAV. SHA-256 de `sources.json` nas duas produções e na importação: `5ee116f7ef2049b343572657871428b95397753f17151b847f7c2014ecb9cdd6`. MP3 importados sem recodificação. O teste de distribuição comparou também os hashes dos 45 MP3 do piloto.

`conferencia.json`: durações de 0,35 a 8 s; início até 6,51 ms e silêncio final até 197,91 ms pelo limiar de amplitude 0,001. Zero amostras saturadas. Picos interpolados 4× de −6,07 a −4,25 dBTP. **Para escuta, preservados:** maior amplitude de borda em `tail-sweep-warning-b` (0,007343) e maior diferença na emenda em `vaultFire-a` (0,021427). Verificar clique e continuidade.

Soma offline de dois segundos, alinhada pelo início, mesma variante em `vaultAir`, `vaultFight`, `elderRage`, aviso e preparo, ganhos do catálogo antes do compressor. É uma medição de referência; o jogo posiciona e temporiza as camadas.

| Golpe | Pico interpolado A/B/C (dBTP) | RMS A/B/C (dBFS) |
|---|---|---|
| Sopro | −4,25 / −4,47 / −4,01 | −21,06 / −21,48 / −21,03 |
| Varredura | −4,90 / −4,34 / −4,65 | −22,21 / −22,59 / −22,68 |

## Verificação local

`pnpm exec vitest run <arquivo>` individualmente, com relógio, Phaser, áudio e rede simulados:

| Arquivo em `__tests__/` | Passaram |
|---|---:|
| `game-audio/DragonsLairRig.test.ts` | 3 |
| `game-audio/DragonsLairEnvironment.test.ts` | 2 |
| `game-audio/DragonsLairBestiary.test.ts` | 5 |
| `game-audio/DragonsLairBoss.test.ts` | 25 |
| `game-audio/DragonsLairReplication.test.ts` | 8 |
| `game-audio/DragonsLairLifecycle.test.ts` | 5 |
| `deployment/DragonsLairAnalytics.test.ts` | 1 |

Na rotação da Torre, aviso antes do dano e uma ruptura no instante do callback visual por golpe. Sopro com dois alvos e varredura com esquiva total. Interrupção durante preparo e descarga, inclusive carregamento pendente. Sob saturação, aviso, contato e morte local mantiveram prioridade 1. Na réplica, `summon:2` vinculado ao ator 0 atingiu a vítima 1 (Dragonete): `drakeHit` aceito, vínculo incorreto, ocultação e outro andar recusados. Retorno de visibilidade retomou a camada contínua sem repetir o aviso. Confirmações duplicadas, antigas e anteriores à sincronização foram descartadas.

Rodada 1: executado apenas `pnpm exec vitest run __tests__/game-audio/DragonsLairBoss.test.ts` (16/16). Com cache frio, Sopro do Ancião e Varredura Caudal carregaram a variante de impacto durante o aviso. A decodificação foi liberada após 130 ms simulados, sem iniciar voz antes da resolução. Nas seeds 108 e 133, o teste passou pelos dois `ExpeditionRuntime`, com transporte simulado, `AdventureBoss.tick` no anfitrião e `apply` no convidado. Cada ruptura coincidiu com o callback de FX de sua sequência, inclusive na rotação mista. O congelamento do Dragonete vivo e visível parou descarga e dissipação na réplica, descartou uma confirmação pendente e preservou a ocorrência seguinte diante de uma interrupção antiga.

Rodada 2 (F2): `pnpm exec vitest run __tests__/game-audio/DragonsLairBoss.test.ts` passou em 19/19 casos. Antes da correção, dois testes falharam: a Varredura tocava 80 ms depois do golpe e o encontro ainda não preparava as variantes de impacto. Agora o encontro aquece A/B/C dos impactos do Covil selecionados. Na resolução, a primeira variante elegível já decodificada toca de imediato. Sem variante pronta, a ocorrência perde a ruptura e a dissipação. Nos testes com decodificação 80 e 130 ms após a resolução, nenhuma voz atrasada começou e a próxima ocorrência usou a variante A. Com A indisponível, B tocou; quando só B estava pronta no golpe seguinte, ela não se repetiu.

Rodada 3 (F2): `pnpm exec vitest run __tests__/game-audio/DragonsLairBoss.test.ts` passou em 23/23 casos. Com áudio de combate habilitado, o `Preloader` inicia A/B/C de `tail-sweep-burst` no mixer já entregue ao Phaser nos modos elegíveis. Uma variante permanece no orçamento de 24 MiB durante a partida. Se todas falharem ou a espera extra atingir cinco segundos, a cena inicia mesmo assim; sem buffer no instante da resolução, o impacto continua descartado. O relógio de combate nunca espera pelo áudio.

Na seed 108, com Web Audio simulado, A e C falharam e B ficou pendente. A cena aguardou B, que permaneceu disponível mesmo sob pressão de cache. A primeira Varredura via `AdventureBoss.tick` iniciou uma única ruptura no instante do FX. Também passaram falha das três variantes, encerramento da cena durante a espera e limite de espera seguido de decodificação tardia sem segundo início.

Rodada 4 (F2 e F3): os dois testes novos reproduziram as falhas antes da correção. Depois, `pnpm exec vitest run __tests__/game-audio/DragonsLairBoss.test.ts` passou em 25/25 casos. A reserva ocorre apenas na Torre e na Aventura do Covil. Dark Dungeon iniciou imediatamente sem solicitar a Varredura. Na seed 108 com Combate zerado, a cena iniciou enquanto B decodificava em segundo plano. A reserva terminou sem tocar som e resistiu à pressão de cache. Com pausa na metade da preparação e reativação do canal antes de retomar, uma única ruptura coincidiu com o FX.

Rodada 5 (F2): a rodada 4 liberava a decodificação antes do golpe. Mantendo-a pendente até 80 ms após o FX, o teste da seed 108 falhou com zero inícios. Agora, ao lançar a Torre ou o Covil com o áudio silenciado, o mixer reserva a variante A a partir das amostras incorporadas, sem aguardar rede ou `decodeAudioData`. O canal foi reativado na pausa a meio preparo. Houve um único início aos 1.250 ms, junto ao FX, e nenhum novo início ao liberar a decodificação aos 1.330 ms. `pnpm exec vitest run __tests__/game-audio/DragonsLairBoss.test.ts`: 25/25.

O buffer estéreo ocupa 197.568 bytes do cache compartilhado. A receita confere `tail-sweep-burst-a.mp3` contra `sources.json` e extrai PCM de 16 bits a 44.100 Hz, mantendo o MP3 intacto. Duas extrações offline e a reconstrução dos dois canais entregues ao mixer no teste deram o mesmo SHA-256: `a72ad9b642c76967a17dcaad6053f0d17d6c85a8d102ef210340a4fa91daa4bc`.

Rodada 6 (F4): `pnpm audio:import covil-16` passou a executar `sweep.py` automaticamente no diretório `SFX_LAIR` antes de substituir a distribuição. A reimportação offline de `grim-covil-16-ZD6Wkd` conferiu 156/156 arquivos sem alterar MP3 nem manifestos. `TailSweepSamples.ts` registra os hashes da variante A (`696d448db8d66b5233e592e911ed87d8dc4f777e38bae37cff9fc05546f5b9c5`) e do PCM. A verificação do pacote compara a origem com o manifesto validado. `DragonsLairRig.test.ts` rejeitou o módulo anterior e passou após a importação (3/3), comparando diretamente o MP3 público e as amostras incorporadas com os hashes gerados. `DragonsLairBoss.test.ts` passou em 25/25 casos com o hash de PCM da importação.

Rodada 7 (F5): com `SFX_LAIR` apontando para uma cópia de `grim-covil-16-zeavTg` sem permissão de escrita (`chmod -R a-w`), `pnpm audio:import covil-16` falhou em `sweep.py` ao gravar o módulo. A importação agora gera `TailSweepSamples.ts` em um diretório temporário próprio e o remove em `finally`. Repetindo offline com o mesmo acervo, a importação passou em 156/156, com o mesmo hash PCM da rodada 5. `diff -qr` confirmou a origem intacta. Nenhum diretório `grim-sweep-*` ficou no `TMPDIR`, e MP3, manifestos e módulo versionados permaneceram idênticos.

Suíte completa e build reservados ao GitHub Actions. TypeScript do projeto, `pnpm audio:check` e `pnpm check:assets` pendentes: não há etapas explícitas para os três no fluxo de CI consultado.

## Telemetria `audio / covil`

Comparar janelas de deploy de mesma duração, por modo, composição disponível e faixa de FPS, informando tamanho da amostra e mantendo a retenção atual. Em `play_summary`, prefixo `audio_covil_`: comparar `active/entries`, `ms/loads`, `timely/eligible`, `missed/eligible` e `residual/exits`, omitindo razões sem denominador. Examinar `audioOverflow`, `samples` e `fps` (até 12 amostras de cinco segundos ativos e fechamento parcial na saída). Apenas inícios efetivos contam como reprodução. Desktop, offline e coleta desabilitada ficam fora; debug, pausa, foco e DNT limitam a observação. Sem IDs, seeds, coordenadas ou gravações. Requisições nginx não comprovam escuta.

## Roteiro para o dono

1. **Debug → Sons**: buscar `covil-16`, comparar A/B/C das 52 famílias, repetir e parar os loops, ouvir as fases dos sete golpes e conferir os dois pontos de borda acima.
2. `/?preview=expedition` → Jogar → Aventura → Expedição → Covil do Dragão → Pequena, andar 1. Maximus → Grupo completo → Antessala → E → Enfrentar. Seed **108**: distinguir mordida, varredura e sopro pelo preparo, comparar o impacto com o FX e interromper o sopro. Seed **133**: conferir Chuva de Brasas junto de `void-waves` e `death-touch`. Seed **186**: partir da entrada, ouvir as três espécies, direção e distância, separar tesouro de coleta e conferir retorno ao ambiente. O gerador atual confirmou as três referências.
3. **Torre Infinita → Covil do Dragão**: comparar estéreo, rotação fixa, aceleração, pausa, vitória, derrota e rodada seguinte. Avaliar graves do rugido, avisos em grupo e convivência com música e interface.

Parecer do dono: em aberto para todos os cenários. Registrar ambiente, aprovações, ressalvas e pendências aqui.
