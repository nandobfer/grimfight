# Áudio

`HeroAbilityAudioCatalog` associa o pacote `uriel-01` ao Arcanjo. O corte compartilha uma ocorrência entre contatos; os pulsos emitem uma voz por área com vítimas e preservam as defesas individuais. A presença de fogo é composta de sons curtos nos pulsos. A retomada continua do próximo pulso, sem reproduzir a cravada anterior.

`godric-01` integra o catálogo de assinaturas de heróis. A conjuração confirmada de `Godric` emite `divineFervor` com o próprio herói como beneficiário. A retomada reconstrói somente a fase visual. O contato usa o perfil de espada e metal; o adicional sagrado mantém o feedback visual sem duplicar o contato sonoro.

## Temas musicais compartilhados

O mapa `exploration` de `AdventureMusicCatalog` resolve a arena carregada; `bossThemes` resolve a espécie confirmada, inclusive em rotações mistas. `AdventureMusicCatalog` verifica disponibilidade por obra nas duas modalidades. Os arquivos privados ficam em memória até o retorno ao menu. A Torre pode ter música temática sem a S22; nesse caso evita antecipar resultados e preserva a arbitragem dos efeitos de resolução. `ThemeMusicEntry` identifica cada entrada temática da S24 e da S26 e correlaciona apenas execuções públicas de jogo no resumo da cena. `BossStrikeAudio` protege a música pela janela audível de cada preparação sem consumir RNG ou alterar o relógio de combate.

## Trilha regional da Torre e da Aventura

`AdventureMusicCatalog` resolve sequências regionais e disponibilidade local nas duas modalidades. `MusicCatalog.bossThemes` associa a espécie real; a Torre consulta o inimigo marcado como chefe, a Aventura só consulta o plano em batalha confirmada. `ThematicMusicState` guarda a última faixa iniciada da Necrópole até o confronto seguinte. Somente o início técnico confirma a escolha. `TowerMusicState` inclui a alternância opcional no save musical da run, preservando cursores por matriz e rotação convencional. A Aventura descarta o estado ao sair do andar. A escuta privada usa `File` em memória, com validação do lote antes de anexar e de cada leitura pelo `MusicLoader`. `AudioSession` libera as referências no menu e no desmonte. O estado musical é local, independente do RNG e do protocolo cooperativo.

## Exploração na Aventura

`DungeonAudio` mantém o emissor por distância. `DungeonAudioSources.bridge` consulta a planta antes do perfil regional; sem perfil usa pedra. `DungeonDoor.activate` apresenta a primeira abertura ao vivo com visão pelos limites da porta. A restauração de geometria é silenciosa. `ExplorationAudio` acompanha apresentações, atrasos no relógio de combate e descarte por geração. O diretor revalida a visibilidade e a variante ao iniciar a voz. Ouro e baú preservam o canal da V1 e ganham posição na Aventura.

`ExplorationAudioMetrics` consolida resultados locais em `play_summary`. [Contrato e escuta da S17](../docs/evidence/gri-258/README.md).

## Covil do Dragão

`DragonsLairCatalog` define as espécies, fases e variantes de `covil-16`. `DungeonAudio` alterna fogo e confronto sobre o fundo; só `vaultHoard` usa os centros do tesouro na Torre e os pontos visíveis próximos do ouvinte na Aventura. A economia continua responsável pelos recibos V1.

`BossStrikeAudio` recebe o ID da rotação ou da espécie comum e usa o tempo restante do combate. A execução da área confirma uma ruptura mesmo com esquiva de todos; defesas e reações dependem dos contatos. `bindBreath` vincula a descarga à vida do responsável e da rodada. `TempleAbyssAudio` reconcilia também as ocorrências comuns do Covil na réplica. `regionFor` inclui `covil` nos agregados regionais. Ver [evidência S16](../docs/evidence/gri-257/README.md).

## Templo Celestial e Vazio Abissal

`TempleAbyssAudioCatalog` registra a S15 em `AudioCatalog`. `DungeonAudio` escolhe o ambiente pela arena, `BestiaryAudio` escolhe o corpo pela espécie e `BossStrikeAudio` acompanha o golpe do portador pela sequência. Na Torre o índice aponta para a rotação original e na Aventura para `plan.attacks`. A habilidade nativa tem apresentador independente. A aterrissagem depende da execução válida do salto.

Na Aventura, `AdventureCombatEvents` aceita da S15 apenas ações corporais compatíveis com origem e vítima. `wireWarning` acrescenta a sequência nativa à cópia de rede do aviso. `TempleAbyssAudio` acompanha a janela local após revelação e `ExpeditionRuntime` confirma o impacto pelo evento confiável `common-impact`. A sincronização integral descarta vozes antigas e retoma apenas o trecho contínuo restante. Nenhuma chave sonora entra no save. [Evidência S15](../docs/evidence/gri-256/README.md).

## Manifestações de equipamento e aprimoramento

Na ruptura com dano à vida, o contato de equipamento conserva a defesa e a assinatura da mesma ocorrência. Absorção integral toca apenas a defesa. `audio_artifact_evicted` registra vozes já iniciadas que o mixer expulsou por saturação, sem alterar o total elegível.

Na derrota cooperativa ao vivo, o quadro final leva a mesma ação de equipamento que causou o golpe letal. A réplica valida a sequência, a visão e o prazo antes de preservar só essa voz de equipamento pela transição automática para a pausa do resultado. A restauração e a troca de andar descartam a ocorrência.

`ArtifactAudio` associa cada ativação à resolução síncrona de combate. `gearHit` especializa o contato pelo resolvedor universal; `gearArea` preserva uma voz espacial para a forma toda e deixa as defesas com o resolvedor. `gearRecovery` identifica a origem sem alterar o registro de cura. O diretor só preserva a voz de impacto que estava em resolução quando `RoundFlow` iniciou o encerramento. A reprodução continua sujeita ao prazo do mixer e termina ao abandonar, pausar, silenciar ou reiniciar.

`audio_artifact_*` em `play_summary` mede resultados técnicos por janela ativa. Calcule `(played + grouped) / eligible` apenas com denominador positivo. `duplicate`, `suppressed` e `residual` são diagnósticos separados. Compare por deploy, modo, grupo, faixa de FPS e amostra; consulte o [roteiro da S12](../docs/evidence/gri-251/README.md) para a avaliação perceptiva.

`AdventureScene` cria `AdventureMusic` por tentativa e andar. Após a revelação, combina o último contato novo da autoridade com as ações validadas por `AudioDirector` e `AdventureCombatEvents`. O relógio de combate alimenta `AdventureMusicState`; o contexto compartilhado agenda os blocos e modula um ganho por player. Sincronização integral e desconexão invalidam transientes, pausa guarda o cursor e a saída descarta o controlador. A vitória depende de uma mudança de fase com avanço de revisão. A derrota preserva `AudioDirector.result`.

`AdventureMusicCatalog` separa exploração por tema e chefe por espécie. Só consultar a espécie em batalha. `tracks` e `musicPaths` filtram as gravações distribuíveis para créditos e empacotamento. A fonte privada é local, temporária e validada por bloco. [Evidência S23](../docs/evidence/gri-253/README.md).

Na [S24](../docs/evidence/gri-259/README.md), `TowerMusic` acompanha o mixer mesmo sem S22. `Game.applyArenaTheme` só notifica após aplicação bem-sucedida; a troca de região encerra fontes e cargas anteriores. A preparação resolve `appearance.theme` também após resultado. A Torre usa a espécie marcada em `enemyTeam`; a Aventura consulta o plano só na batalha. `bossThemes` e `exploration` são compartilhados, com alternativa por modo. `TowerMusicState` reaproveita os cursores por partida e hash de matriz. `ThemeMusicEntry` acompanha uma intenção distribuível, inclusive nas pausas e tentativas de recuperação. O evento local `music-s24` alimenta somente o resumo agregado. `MusicLoader` lê do catálogo privado antes da rede e `AudioSession` limpa os anexos no menu e na desmontagem.

`HeroAbilityAudioCatalog` descreve a S09. `signature` delimita a execução para telemetria; os outros sons são fases, efeitos passivos ou contatos. `HeroAbilityAudio.healingPlot` identifica a cura exata por objeto e `confirmHealing` a confirma após ganho real de vida. `collective` escolhe um beneficiário audível por execução e comunica o grupo para que cada convidado priorize seu próprio herói. Os pulsos de `Hot` usam a fonte registrada pelo efeito. `during` especializa o contato sem suprimir a resposta de defesa universal.

`AudioDirector` usa o ciclo da zona de Edno para manter a camada da barreira, independentemente da vida do dono e do escudo pessoal. Correntes, deslocamento de Dracula e anúncios de aura usam cancelamento por ocorrência. Os quadros integrais da Aventura transportam apenas as barreiras vigentes para retomada após revelação. Nenhum estado sonoro entra no save. [Cobertura e aceite S09](../docs/evidence/gri-248/README.md).

## Magia arcana e destino · S10

`ArcaneAudioCatalog` associa cada som ao herói, função e exigência de vítima. `ArcaneAudio` agrupa os exemplos do debug e vincula preparações e voos a ocorrências canceláveis. A classe encerra o som no descarte, mesmo durante a decodificação. Os impactos passam por `CombatAudio.during`, com precedência das defesas. O diretor permite que contatos e resultados recentes terminem na transição para preparação e os interrompe na próxima luta.

`IceLightningAudio` também mantém carga e buraco negro de Robilton e o fluxo de Dranho. No convidado, o fluxo depende do feixe A10 e da visibilidade dos dois atores no quadro. A restauração usa o tempo e a fase da ação; `resumeFlight` não anuncia lançamentos anteriores. Rodolfo usa o projétil escolhido, o primeiro contato da corrente e a transição de dano de `RodolfoNukeFx`. A explosão preserva as defesas com `defensesOnly`; `silent` silencia também defesas em pulsos periódicos.

No protocolo `actions-12`, a ação do D6 carrega a face, a ocorrência e a vítima. O convidado cria o dado e publica `adventure-result` antes de pedir o som. O quadro de reconciliação exclui o histórico; a S10 usa a idade estimada da entrega ao vivo. A Torre confirma o saque na bolsa. Na Aventura, a fila salva origem e face opcionais até a colocação. O recibo de inserção identifica o drop e a categoria. Só o primeiro desenho, se visível, confirma o som na posição do item. Retratos integrais e filas antigas sem origem permanecem silenciosos.

`ArcaneMetrics` compartilha a família `audio_skill_*` com S05. O diretor conta a assinatura da execução e os agrupamentos quando o mixer inicia a voz. A [evidência](../docs/evidence/gri-249/README.md) detalha a escuta e os limites da medição.

## Catedral e Floresta · S13

`DungeonAudio` escolhe o perfil pela aparência efetiva, acompanha deslocamentos e invalida fontes antigas na troca de tema. Na réplica os passos usam as posições aceitas antes da reconciliação. `BestiaryAudio.signature` consulta `thematic` e a coleção compartilhada em separado. `CombatAudio` mantém o registro de ameaças para a esquiva mesmo quando o aviso especializado substitui a preparação genérica. O contato passa pelo resolvedor comum, com precedência das defesas.

`BossStrikeAudio` acompanha sequência, portador e golpe. O identificador vem da rotação da espécie na Torre e do plano da expedição na Aventura. `AdventureCombatEvents` transporta os eventos de espécie, vítimas, ocorrências e cancelamentos. O cliente valida visibilidade, origem e idade antes de tocar. `WoodlandBind` registra a camada pelo alvo e a encerra ao expirar. A restauração recria apenas a sustentação. `AdventureFrostForestAudio` reconcilia o identificador, alvo, tipo e tempo restante publicados pelo anfitrião com o controle visível e o relógio local. O áudio não acrescenta campos ao save.

### Telemetria · audio / gelo-mata

A carga começa na primeira tentativa com ambiente habilitado e contexto em execução. Se a cena ou o jogo pausar antes do início do fundo, a medição recomeça na próxima tentativa elegível. O encerramento pelo menu de pausa contabiliza a saída e as persistências que sobreviveram ao descarte do pacote, inclusive teias e raízes, sem gerar amostras de jogo ativo.

Em `play_summary`, `audio_ice_` e `audio_wood_` separam os temas. Agrupe por deploy e modo, somando antes de dividir: `active / entries` mede fundos iniciados, `ms / active` mede a carga média até o início, `(announced - timely) / announced` mede avisos de chefe perdidos e `residual / exits` mede fontes persistentes residuais por saída. Os avisos pertencem ao tema de origem do golpe. Entradas e respostas podem cair em janelas diferentes. Avalie `fps` com `samples` e descarte estimativas sem denominador ou com amostragem insuficiente. `audioOverflow` indica saturação compartilhada. Até doze amostras de cinco segundos ativos, com descarga parcial no encerramento. Cobertura limitada à produção web elegível; desktop, offline, DNT, bloqueadores, debug e prévia deixam lacunas.

## Sinergias · S11

Cada `AudioDirector` possui um `TraitAudio`. `TraitAudioMap` classifica os nomes do registro, compara estágios positivos e reduz ganhos e perdas simultâneos a uma troca. `baseline` invalida confirmações pendentes e registra o estado inicial, restaurado ou integral em silêncio. Na Torre, `prepare` consolida os recálculos síncronos da preparação em uma microtarefa. Na Aventura, `AdventureEconomyReplication.apply` compara a composição após aceitar a formação incremental. A confirmação de Interface é local.

O combate usa `emit`, com origem, vítima e ocorrência. A réplica confere quadro revelado, formação, visibilidade, mestre, validade temporal e identidade da ocorrência. A ameaça Feral fica no diretor, fora do escopo descartável dos modificadores; a reconciliação do quadro restaura só a textura visível. Encerrar o estado libera a voz. `TraitAudioMetrics` agrega os indicadores locais descritos em [Audio Rig](../docs/audio-rig.md).

## Gelo e eletricidade · S05

`IceLightningSounds` define o catálogo, a origem de cada fase e as assinaturas contadas. `IceLightningExamples` agrupa a escuta isolada de Debug → Sons. `sustain` registra uma ocorrência por efeito em `IceLightningAudio` e devolve sua função de encerramento. O registro por cena aceita estados restaurados antes do diretor; `AdventureScene` sincroniza após `restoreActions` e a criação do diretor. O jogo usa os estados de combate existentes, sem gravar vozes no save. A réplica reconcilia as persistências observadas e o diretor acompanha posição e progresso no `postupdate`.

O dono da permanência é a prisão de `Freeze`, a tempestade de `Blizzard`, a carga de Reno, o retorno preparado de Arthas, a onda liberada de Ymir ou a Geada de Jacrost. A interrupção da pose de Ymir preserva a onda. A saída da última camada viva por duração libera a ruptura; herança e restauração apenas retomam a textura. `CombatAudio.during` e `contact` preservam a precedência das defesas nos contatos específicos. `ChainLightning` usa a ordem dos contatos de Statikk e compartilha uma ocorrência entre a descarga e seus saltos. O quadro de rede transporta os efeitos ativos separadamente dos acontecimentos únicos.

`BestiaryAudio` associa as espécies originais aos sons de movimento, execução, habilidade e morte. `BestiaryMovement` mede deslocamento em `Monster.update` com o relógio de combate; reposicionamentos invalidam a referência. `CombatAudio.confirm` resolve uma resposta por contato, com defesa antes da habilidade e do material. O projétil mantém a identidade do disparo. `resumeFlight` conserva a posição salva e suprime o som da partida.

`AudioDirector` acompanha vozes vinculadas ao ator e ao identificador de ocorrência. O cancelamento invalida também a decodificação pendente. A Aventura encaminha `stopCue` somente para ocorrências anunciadas, sem nova exposição de posição ou conteúdo de áudio. O convidado resolve índices após a revelação do mundo e descarta pendências na ressincronização. `BestiaryMetrics` mede inícios de voz, simultaneidade e cobertura local, consolidada no `play_summary`. [Evidência, limitações e escuta](../docs/evidence/gri-243/README.md).

## Técnicas físicas (S08)

Os vínculos remotos expiram após quatro intervalos de estado sem renovação pelo anfitrião, usando o relógio monotônico da rede. A reprodução local continua vinculada à vida da fonte. Quando faltam vagas, loops de mesma prioridade aguardam a liberação de uma voz. `CombatAudio.during` verifica a validade da execução na entrada do golpe, antes que o próprio contato possa destruir o projétil. Somente a tentativa de confirmar um golpe de uma execução já inválida gera `skill_physical_orphan`; cancelar uma decodificação ou descartar um contato confirmado na pausa não gera órfão.

`PhysicalHeroAudioCatalog.physicalCoverage` relaciona arma S02, modos e fases de cada técnica. O início de Shadow Step antecede o teletransporte e a chegada usa a posição final. A pulsação de Grok acompanha o estado da tintura. Frozen Blades acompanha cada tween ou `AdventureDisplacement`, com retorno sem contato. A onda de Clover e o tornado de Iago compartilham a ocorrência entre vítimas da mesma execução. Só o virote de prata troca a soltura da besta. Ki Clone acompanha a invocação, a postura, a preparação e o voo de cada orbe e o vínculo de cura. As curas efetivas continuam passando pela S02.

`CombatAudio.during` associa a manifestação à vítima. `CreatureCombat` confirma o resultado e o resolvedor prioriza bloqueio, absorção e ruptura. O objeto de jogo determina a vida da voz. `PhysicalHeroAudio` atualiza panorama e ganho em `postupdate`, depois que o combate move a fonte. A preparação de orbe termina na soltura ou no cancelamento; em voo, o projétil controla seu próprio descarte. A névoa acompanha o ponto médio entre os participantes visíveis.

O protocolo `actions-12` usa ações confirmadas para sons pontuais e `Frame.techniques` para vínculos ativos. A réplica valida o herói observado, a vítima, a invocação e a textura do projétil ou efeito. A ausência da execução no quadro seguinte encerra a voz. Um retrato integral invalida os vínculos anteriores; o próximo quadro normal reconcilia os ativos. Na restauração local, `AudioDirector.restore` permite vincular as fontes sem emitir ações históricas. IDs transitórios ficam fora dos saves.

Em `play_summary`, use os campos `audio_skill_physical_*`, separados dos de gelo/eletricidade e de fogo, e compare por implantação, modo e composição do grupo. Divida a soma de `audio_skill_physical_played` pela soma de `audio_skill_physical_eligible` quando houver denominador. Uma assinatura conta uma execução; `grouped` e `dropped` completam o denominador. `motion` conta deslocamentos iniciados, sem contar retomadas da mesma voz local. `orphan` sinaliza início residual ou tentativa de contato descartada depois que a execução foi invalidada. Confira `audioOverflow`, `audio_skill_physical_samples` e `audio_skill_physical_fps`. As amostras consideram janelas ativas com atividade da família. A coleta segue as restrições do resumo da partida e mede apenas o início técnico da voz.

## Mixer compartilhado
## Veneno, alquimia e criaturas

`PoisonAudioCatalog` associa fases a heróis e identifica a assinatura de conjuração (`cast`). Lizwan e Nala especializam o contato confirmado via `during`; defesas prevalecem. A bolha usa a ruptura física, o frasco usa as transições do arremesso e a eclosão usa a ninhada consumida. Pulsos, gotas e segmentos ficam sem assinatura própria. `occurrenceId` relaciona contatos irmãos durante o voo, inclusive quando a defesa muda o timbre.

`PoisonAbilityAudio` pertence ao diretor da cena. `follow` liga cada membro lógico à camada móvel de combate, com ganho limitado e retirada no cleanup. Nuvens compartilham o emissor; voos e ninhadas compartilham a execução. A morte de Saulo preserva o rastro; a de Antonio suspende a marcha. `restoringFlows` recolhe efeitos ativos na hidratação da Aventura e os entrega ao diretor quando disponível. O save continua sem estado sonoro. O cooperativo usa apenas a representação principal autorizada após revelação, conforme [contrato](../docs/adventure-multiplayer.md).

`play_summary` agrega `audio_poison_*`. Conjuração elegível e início no mixer medem cobertura; agrupamentos e perdas de capacidade medem concentração. Veja a [interpretação](../docs/evidence/gri-246/README.md).

## Sessão e navegação

`NavigationAudio` é o único dono do `AudioContext` e do mixer, na navegação e na música. `AudioSession` acompanha o mixer ativo (`onMixer`) e conduz o `MusicDirector` sobre ele. Após hidratação, `Game` e `AdventureScene` vinculam o mixer ao destino do gerenciador via `AudioDirector`; a trilha de menu encerra na entrada do jogo e recomeça sobre o mixer do menu no retorno.

`MainMenu` informa a intenção a `MusicDirector`. `MusicPlayer` agenda os trechos do `MusicCatalog` no relógio do contexto e `MusicLoader` não usa o cache de efeitos. A seleção e o lobby compartilham uma intenção. A prévia musical é exclusiva com a de efeitos e termina ao fechar Sons. Ver [Music Rig](../docs/music-rig.md).

## Fogo e lava · S06

`FireAudioCatalog` associa cada manifestação aos heróis, ataques básicos reutilizados e fases da habilidade. `CombatAudio.confirm` resolve defesa antes da especialização passada por `during`, seguida de fogo genérico e da resposta universal. O cone e o corte compartilham uma ocorrência entre as vítimas de cada golpe. O status de Melisandre abre seu próprio contexto para o adicional do aliado.

`FireAbilityAudio` acompanha a preparação de Fandral, o feixe de Yue e a lava corporal em combate. A ação determina o fim; o mixer acompanha posição e emenda. A interrupção do feixe para o áudio antes do descarte final do efeito. A descarga depende do contato. A espera em órbita, os pulsos da queimadura, a permanência da aura e o fim da recarga são silenciosos.

`AdventurePendingCombat` continua dono das fases salvas. Ações restauradas antes do diretor ficam associadas à cena até a instalação ou o cancelamento. Só o corpo de um fluxo vigente pode retomar. `AdventureCombatEvents` valida os contatos instantâneos. `AdventureFireAudio` usa a mesma sequência para as transições confiáveis e os estados periódicos, resolve posição pelos participantes, desconta a idade do pacote e confere a visibilidade após a atualização do mundo. Nenhum identificador sonoro é persistido. [Medições e escuta](../docs/evidence/gri-245/README.md).

### Torre · S22

Após hidratar o andar, `Game` instala `TowerMusic` quando o catálogo está disponível. O controlador acompanha `gamestate`, a expiração do relógio de batalha e `ROUND_RESOLVED_EVENT`. `idle` com `isEnding` cancela a luta e aguarda o desfecho. `AudioDirector.claimResult` reserva a confirmação por rodada, devolvendo-a ao efeito se a entrada musical falhar. O bloco de resultado precisa estar decodificado na confirmação. Um download posterior só aquece a próxima ocorrência.

`TowerMusicState` salva em `gameStorage()` (`grimfight:tower-music:v1`) o `runId`, a próxima escolha convencional e os cursores recorrentes com hash da matriz. Saves sem esse dado começam no início. A rotação avança no início efetivo e independe do RNG. `MusicDirector` mantém um único controlador, encerra o anterior ao anexar outro e ignora o descarte tardio. A audição de debug interrompe o fluxo e volta à fase vigente. O catálogo mantém a S22 fora da distribuição até aprovação D9.

Na Torre, `duringTrade` compartilha a identidade da soltura entre os manipuladores síncronos. Na Aventura a identidade é o pedido local. O diretor captura a identidade antes da decodificação e compara cada voz iniciada com o desfecho registrado, distinguindo a repetição bloqueada da duplicação audível. O diretor aquece o atendimento quando o canal de interface fica audível. O som só começa durante a mesma visita e dentro da janela `budget.merchantLate`. Uma decodificação tardia abastece o cache para a próxima abertura. Fechar, desconectar ou receber um estado integral invalida a visita.

Na compra por clique com voo, a loja confirma a transação imediatamente e `StorePurchaseAnimation` toca o contato do destino na chegada. Na Aventura, `EconomyView.arrival` vale apenas para a publicação do recibo. Interromper o voo de compra descarta o contato opcional. Na troca de slots, o contato é a única confirmação: um novo gesto conclui a troca já aplicada e antecipa esse contato uma única vez.

`CommerceAudio` pertence ao diretor da cena. `touch` cuida da manipulação; `record` registra a decisão da regra e `settle` solicita a voz. `report` encadeia os dois para operações com recibo direto. Na bolsa da Torre, o desfecho vem dos índices dentro da categoria antes e depois da soltura, independentemente do retorno do painel usado para solicitar o contato. A posição é opcional e só acompanha acontecimentos no mundo ou tabuleiro. O início bem-sucedido no mixer confirma a reprodução. O pacote `comercio-18` está em `CommerceSounds`, incluído pelo catálogo geral. [Medição e escuta](../docs/evidence/gri-238/README.md).


`AudioSettings` usa `gameStorage()` e `grimfight:audio-settings:v1`. Valores inválidos voltam ao padrão por campo. O arraste aplica o volume imediatamente; a confirmação grava. Não altera o DTO das partidas. Sem Web Audio a simulação continua. O menu inicial pode editar as preferências antes da criação do Phaser.

## Navegação · S19

`GameApp` monta `NavigationAudio`. O gesto confiável habilita Web Audio e aquece algumas variantes antes do canvas. `navigation.launch()` entrega o contexto a `main.ts`. O primeiro diretor transfere o destino do mixer para `manager.destination` e assume seu descarte, preservando a confirmação em curso. A destruição do jogo fecha o contexto transferido. Um gesto de saída pode abrir o ciclo seguinte enquanto o Phaser termina o anterior.

`navigateSound` recebe só chaves de `NavigationSounds`. Elas usam o canal Interface, estéreo central, mesmo durante a pausa. O diretor bloqueia essas chaves em `emit` e `play`. Ouro e baú continuam sob as regras do mundo. Escolhas específicas substituem o clique genérico. Foco, hover, texto, progresso e hidratação são silenciosos.

Uma recusa assíncrona que devolve o jogador ao menu usa o contexto ativo. `PhaserGame` pausa a instância na desmontagem e `NavigationAudio` libera a destruição ao terminar a voz, no próximo gesto ou ao vencer o prazo de segurança. A alternância de variantes considera apenas vozes iniciadas e prefere uma alternativa já decodificada. A primeira tentativa de desbloqueio termina na resposta do navegador, no próximo gesto ou no prazo de resposta do mixer. Uma recuperação posterior preserva a falha inicial.

`useAdventureLobby` compara instantâneos locais de `LobbyAudio` após cada confirmação de `AdventureSession`. Uma admissão estabelece a referência inicial; a reconexão a substitui em silêncio. A reserva de vaga sinaliza indisponibilidade. Apenas a remoção sinaliza saída. A revisão de configuração evita cancelamentos em cascata. Decisões usam o ticket vigente; a cópia de convite também verifica a sala e o pedido ainda ativo.

## Acontecimentos do piloto

| Chaves | Confirmação |
|---|---|
| `slash`, `steel`, `block` | Execução da espada, contato da espada com metal, mitigação integral pela armadura. |
| `arrow`, `arrowHit` | Soltura de arco ou salva coletiva e perfuração de corpo. O contato é confirmado dentro do `onHit`, na resolução do dano. `resumeFlight` não dispara. |
| `fireball`, `fireHit` | Partida do projétil, impacto de fogo ou parede. O dano da habilidade de Megumin exclui impactos adicionais da área. |
| `explosion` | A conjuração começa no marcador de impacto. A reconjuração do trait permite ouvir a preparação limitada pelo tempo restante do `CombatClock`; o escopo do modificador ou a invalidação do ator cancela a preparação. Só a execução dispara o impacto. |
| `freeze`, `shatter` | Formação da primeira camada e saída da última com alvo vivo, ou contato de IceShard. A herança da camada na divisão é silenciosa. |
| `lightning` | Primeiro contato válido por corrente de Statikk. |
| `gold`, `chest` | Crédito ou abertura da bolsa na Torre; na Aventura, recibo de divisão positiva, ouro acumulado para a próxima divisão ou abertura aceita, somente em revisão nova e incremental. |
| `heal`, `death` | Recuperação positiva de vida e morte de unidade ativa em combate. |

O catálogo define o canal de interface para ouro e baú, sem posição; os demais usam combate. A Torre usa o centro da câmera. A Aventura usa o herói ou o aliado acompanhado e atenua detalhes distantes. O anfitrião publica os acontecimentos visíveis mesmo com áudio local desativado. O protocolo `actions-12` indica o próximo quadro de mundo, a vítima visível e a ocorrência coletiva quando aplicável. Invocações usam o índice do mestre e o identificador `summon:` validado contra a apresentação da réplica. O convidado verifica sequência, visibilidade, posição e vínculo com o mestre. A fila expira e é descartada na ressincronização. Predição e reposição integral não geram som.

## Combate universal

`CombatAudioProfiles` registra arma, uso de projétil, superfície e morte. Inclua todo novo combatente, inclusive formas e exceções sem ataque básico. `attackFrame` recebe a animação já escolhida. A preparação é uma voz breve; o callback da animação controla a execução. O projétil guarda a arma de lançamento e `during` delimita a resolução síncrona, inclusive com reentrada. `confirm` recebe o resultado de `CreatureCombat`, sem repetir a rolagem. `CombatAudioResolver` resolve primeiro a defesa (`block`, `absorb`, `breach`), depois a composição específica e a combinação de arma, superfície e crítico. Efeitos próprios podem substituir o contato na mesma chamada. A bolha confirma a ruptura ao aplicar veneno; o frasco confirma a detonação no chão. Pulsos de `Dot` não disparam a arma.

Avisos guardam os participantes inicialmente dentro da geometria em referência fraca à ocorrência. A resolução verifica a saída de cada participante ainda válido. `WoodlandBind` distingue aplicação de expiração natural e `Freeze` só rompe a última camada ao vencer com o alvo vivo. `pulse` identifica curas periódicas sem mudar o DTO da cura; roubo de vida usa a origem de cura já registrada. A transição para morte escolhe corpo, fragmentação ou dissipação espectral. Reviver reabilita a próxima transição.

Contatos no jogador têm prioridade máxima. `result` arbitra uma vez por resultado entre canais. Silêncio e saída continuam interrompendo a voz. As reconjurações reservam a mesma variante para preparo e impacto. `startPersistent` e `stopPersistent` identificam cada efeito pela ocorrência; apenas identidades ainda válidas retomam após pausa. A troca de rodada encerra todas. Expulsões pelo orçamento contam como descartes; paradas voluntárias ficam fora da contagem.

## Progressão · S20

`ProgressionAudio` pertence ao diretor da cena. Os sinais são locais, instantâneos e usam Interface. O cache prepara a próxima variante quando o áudio volta a ficar disponível e sempre que o cursor avança, inclusive se a voz anterior falhar ou chegar tarde. A arbitragem usa `victory` ou `defeat`, compartilhada com a música da Torre. Quando a S22 reivindica a confirmação, ela substitui o sinal curto de resultado e os complementos de ouro, conclusão e prêmio permanecem.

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

## Masmorra e golpes anunciados

`DungeonAudioProfiles` associa o ambiente à aparência efetiva. Trono Infernal e Necrópole compartilham o controlador da Dark Dungeon. A lava parte das salas e travessias de canais; as manifestações espectrais também ocupam passagens. Na Torre, o deslocamento dos personagens em combate alimenta os passos. Ao mudar de andar, inclusive no mesmo tema, o diretor encerra as vozes regionais e invalida decodificações pendentes. A rotação A/B/C avança quando a voz começa.

`InfernoNecropolisCatalog` complementa `BestiaryAudio.signature` sem alterar a lista original. A espécie determina movimento, ataque, reação, morte e fúria. A partida de Deathbolt usa a assinatura do Espectro. Marreta e Drenagem prendem a preparação à ocorrência; a ruptura acompanha a resolução mesmo se todos escaparem. A primeira cura efetiva da drenagem confirma o retorno. `Summon.guard` confirma o chamado do Lich após criar o guarda. O Necromante mantém `raiseBones`.

`BossStrikeAudio` usa o ID do golpe da rotação mesmo para chefes promovidos ou mistos. A fúria segue a transição confirmada na expedição. A Torre usa o padrão fixo da espécie. A restauração pode retomar o trecho restante da preparação sem repetir o alerta.

### Telemetria · audio / inferno-necropole

Em `play_summary`, separe `audio_inferno_` e `audio_necropole_` por implantação, `mode`, `party` e faixa `fps`, informando `samples`. Some os campos antes de dividir, omitindo denominadores vazios: `active/entries` mede fundos iniciados por entrada, `ms/loads` mede o tempo médio até a decodificação (inclui aquecimento, exclui desbloqueio, cache pronto e espera duplicada), `timely/eligible` e `missed/eligible` medem os avisos, `residual/exits` mede vozes restantes por saída. `audioOverflow` registra saturação. Avisos S14 usam o ambiente atual e, fora desses dois temas, a família do golpe. Os do Rei continuam nas métricas da masmorra.

Cada aviso visível com som de combate habilitado fecha uma vez, ao iniciar dentro do prazo ou ao perder a oportunidade. A janela reúne até doze amostras de cinco segundos de jogo ativo. Encerramentos abruptos podem perder dados. Aplicam-se os filtros e a retenção da telemetria web existente: excluir DNT, debug, prévia, desktop e offline. Sem áudio, identificadores de atores, coordenadas, seeds ou eventos por ataque. Requisições nginx indicam tráfego; o início no mixer ainda exige confirmação perceptiva em jogo.

`DungeonAudio` acompanha a aparência da Torre e a expedição da Aventura. O vento continua na preparação da Torre. A pressão de confronto acompanha a rodada ou a atividade do grupo e a fase da expedição. Ela ocupa a vaga do fogo durante o combate. `DungeonAudioSources` localiza fontes na planta já gerada, com preferência pela fonte atual. A visão limita detalhes e presença inimiga. O diretor atualiza ganho e panorama do loop por identidade e tenta novamente se a voz faltar. A saída invalida pedidos e libera as vozes ambientais.

`walk` recebe posições do grupo ou coordenadas aceitas de `applyWorld` antes da previsão. Pausa, sincronização, descontinuidades e reposicionamentos reiniciam a referência. Os passos concorrem por uma emissão com preferência local.

`BossStrikeAudio` pertence à rotação da expedição ou à habilidade da Torre. A espécie determina a rotação fixa da Torre; na expedição o plano do andar identifica cada golpe, inclusive de outra espécie. `announce` continua registrando ameaçados para a esquiva. A preparação usa a janela restante no relógio de combate. Só a resolução do controlador libera ruptura e cauda. O cliente reconstrói pelo portador e pela sequência de `ExpeditionView`; sincronização integral marca a retomada e suprime anúncios passados. Nenhuma voz é salva.

O protocolo de expedição exige pares compatíveis. Antes de `loaded`, inclusive na reconexão, o convidado estima a diferença entre relógios monotônicos pelo ponto médio da ida e volta no canal confiável. `sentAt` permite descontar o trânsito do prazo sonoro sem alterar a geometria ou o tempo visual. Para decidir se o aviso ainda pode iniciar, inclusive após a decodificação, o cliente desconta também metade da duração da sondagem. Essa margem cobre a assimetria nos dois sentidos e pode suprimir avisos em janelas curtas. Sem referência válida, o cliente descarta o som.

O diretor aquece todas as variantes de aviso do encontro e repete o aquecimento ao reativar o áudio. Um anúncio visível com som habilitado entra em `dungeon_announced` mesmo com contexto bloqueado; só o início da voz dentro da janela conta em `dungeon_timely`. Camadas pendentes usam a posição e o nível mais recentes. Cada passo exige que a referência de movimento do ator continue válida após a decodificação.

### Telemetria · audio / masmorra

Em `play_summary`, some `audio_dungeon_active` / `audio_dungeon_entries` (vento iniciado por entrada), `audio_dungeon_timely` / `audio_dungeon_announced` (avisos iniciados com tempo útil por anúncio elegível) e `audio_dungeon_residual` / `audio_dungeon_exits` (loops remanescentes por descarte). Entradas incluem o tema em silêncio. O denominador dos avisos inclui anúncios visíveis e elegíveis com som e canal de combate habilitados, mesmo quando o contexto de áudio está bloqueado. O numerador exige que o mixer inicie a voz dentro da janela útil. Eventos podem atravessar janelas; agregue antes de dividir e ignore denominadores vazios.

Separe por implantação, `mode`, `party` e `audio_dungeon_fps`, exibindo `audio_dungeon_samples`. A amostragem cobre o tema ou intervalos com anúncio. A coleta segue os filtros da sessão web e registra saturação em `audioOverflow`. Desktop, offline, bloqueadores, DNT e debug ficam fora. Sem coordenadas, seeds, identificadores ou eventos individuais.

## Telemetria · audio / iniciar

A preparação e o impacto de uma reconjuração ocupam vozes distintas. Cada um entra como pedido próprio ao disputar uma vaga e pode gerar um descarte por recusa ou expulsão.

`GameAnalytics.observe()` agrega em `play_summary` nas janelas de FPS e no encerramento. `audio_attempt`, `audio_activated`, `audio_played` e `audioFirstMs` registram uma vez por sessão a tentativa, disponibilidade, primeira voz iniciada e tempo desde a montagem. `audio_volume`, `audio_load`, `audio_decode`, `audio_requests`, `audio_dropped` e `audioOverflow` contam confirmações, falhas, pedidos, descartes e saturação. Ausência de contador significa zero; tempo ausente significa sem primeira voz registrada.

Compare somas de ativações por tentativa e descartes por pedido entre janelas de deploy, separando `mode`, `party` e `averageFps` e conferindo `samples`. Mantenha os filtros de produção, conectividade, DNT, desktop, prévia e debug. Não há mensagem de rede por som na telemetria, gravação de áudio ou identificação do jogador. O aceite artístico exige escuta.

## Telemetria · audio / navegar

Em `play_summary`, o prefixo `audio_nav_` agrupa `accepted`, `muted`, `responded` (após `source.start`), `dropped`, `duplicates`, `unlock_attempt`, `unlock_failed` e `overflow`. Compare a soma de respostas com a de ações aceitas menos silenciadas. Separe janela de deploy, modo, composição, FPS e amostra; uma resposta pode chegar na janela seguinte. O menu acumula até entrar na partida ou encerrar (`mode=menu`, zero amostras, FPS desconhecido). O jogo mantém até 12 amostras de cinco segundos ativos por janela. O descarte dos contadores evita repetição entre `pagehide` e desmontagem.

Mantêm-se a retenção e elegibilidade do tracker existente. Desktop, offline, DNT, prévias, debug, bloqueadores e encerramentos incompletos limitam a cobertura. Os contadores não incluem campos livres, convites ou identidades. Iniciar uma voz não comprova percepção humana.

## Telemetria · audio / impacto

Contatos de uma ocorrência coletiva disputam uma voz, mesmo com materiais diferentes. A partir do primeiro contato o grupo cobre o limite de voo da flecha na arena e permanece válido enquanto a voz tocar. No mesmo passo, prevalece a prioridade local e, em empate, defesa, crítico e contato comum, nessa ordem. Um perigo local posterior pode ultrapassar uma voz comum já despachada. A interceptação de Edno preserva a ocorrência do projétil e identifica o defensor como vítima. A manifestação de fogo de Banguela acompanha o FX confirmado.

Na réplica, a decisão de tocar ou aguardar o quadro considera também a vítima. O mestre pode ser um participante ou um companheiro registrado na formação. A morte deve identificar o mesmo mestre e a mesma invocação como origem e vítima, com mestre observado e ponto visível. Se o sprite foi removido, valem a visibilidade e o prazo registrados na remoção, mesmo quando o quadro da morte se perdeu. Sem registro de remoção, a réplica usa a primeira chegada do quadro referenciado para limitar o atraso. A ressincronização limpa o histórico.

Em `play_summary`, `audio_impact_eligible` é a soma de `audio_impact_played` (voz iniciada), `audio_impact_grouped` (representada por uma voz iniciada) e `audio_impact_dropped` (recusa, atraso ou falha). Atribua o grupo inteiro ao intervalo em que o mixer decide seu resultado. Só entram contatos com vítima, canal audível e contexto ativo. Uma expulsão posterior continua no descarte geral. O limite é compartilhado pelos três resultados. Cada impacto excedente incrementa `audioOverflow` até a saturação, independentemente do tamanho do lote.

Compare a soma de reproduzidos e agrupados dividida pela soma de elegíveis, deixando sem estimativa janelas sem denominador. Segmente por implantação, `mode`, `party` e `audio_impact_fps`; confira `audio_impact_samples`. Na Torre entram amostras em combate. Na Aventura só entram intervalos de amostragem com contato elegível, inclusive na réplica. Desktop, offline, bloqueadores, DNT e debug ficam fora. Os dados não contêm chaves de som, identidades, texto livre ou coordenadas. A cobertura mede início da reprodução técnica.

## Luna

Luna seleciona espada, arco ou cajado pelo aspecto. A salva usa um lançamento sagrado coletivo e a retomada silenciosa de Projectile.

## Silvano (GRI-264)

O pacote `alcateia-264` registra disparo, impacto, Chamado por espécie, Luto, patada, mordida e rasante. A fonte procedural está em `assets-src/audio/packages/alcateia-264/forja.py`.

## Bolor

O perfil de combate combina martelo e madeira. `PoisonAbilityAudio` envia o hospedeiro como vítima da implantação visível. A colheita tem uma assinatura coletiva centrada no druida e um retorno condicionado à recuperação efetiva. A restauração dos contatos é silenciosa. As variantes de `bolor-263` usam síntese procedural própria.

## Legião dos Caídos (GRI-266)

`legiao-maximus` cobre convocação, reforços, lança coletiva, ordem, marcha, esmagamento e dissipação. Cada conjuração agrupa as vozes por ocorrência para cancelamento. A preparação interrompida perde a ocorrência anterior. As camadas de escudo são compostas offline. Procurar o pacote em Debug → Sons.
