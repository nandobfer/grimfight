# Game Creatures

### Remulo

`startAttack` reserva a vez de uma conjuração válida com mana cheia e da sequência inteira, incluindo a preparação e os intervalos. Um básico iniciado termina com seu impacto. `selfUpdate` avança a fila no relógio de combate e tenta usar a mana acumulada assim que termina a última memória. Canalizações e deslocamentos próprios de `Replay` participam da espera. Uma condição ausente consome só a vez daquela entrada. A ficha mostra a rolagem de Destiny, a parcela de cada aliado, os totais e a fase derivada do cursor, do limite e da execução atual.

`RemuloAssimilationFx` usa os quadros gelatinosos do atlas em sprites independentes. Todas as essências partem na morte; somente as silhuetas e legendas aguardam sua vez. O mesmo ouvinte de pós-física acompanha as essências e o vórtice e é removido no fim dos efeitos ou na interrupção.

Belzebu fixa o grupo hostil ao abrir na Aventura e salva esse vínculo com o prazo. Sem mira válida, usa o último grupo com contato direto no combate individual, inclusive pelo mestre de uma invocação, enquanto houver um participante válido ou uma ameaça pendente desse grupo. Caso contrário, prioriza quem mira Remulo entre os participantes locais e usa a distância para desempatar. A ordem de lançamento não influencia a seleção. Slam é interceptável antes do dano; a abóbora sai do registro ao detonar, mesmo enquanto a ruptura ainda aparece.

Cada acerto básico de Remulo em um inimigo sobrevivente planta esporos por memória de Bolor, mesmo quando a assimilação começou sem colônias. O plantio usa `onBasicAttackLanded`, exclusivo do atacante; golpes recebidos e chamadas de `onHit` por habilidades como Frozen Blades não plantam. A Colheita consome os esporos disponíveis. O clone de Chichi usa a postura da memória. Aurora usa o segundo contato da animação longa, revalida a vítima original e salva a referência entre golpes. Eclipse consome sua camada ao expirar. Fervor termina com o confronto individual.

`Remulo` guarda uma entrada por aliado real derrotado. `GeneticMemory` classifica as ativas e fixa o fim da fila no início da conjuração. Uma morte posterior concede atributos imediatamente e entra na próxima fila. `Replay` mantém o estado particular de cada doador e delega a execução à habilidade original quando possível. O contexto usa um proxy sobre o combatente, com campos locais explícitos; ao mudar uma ativa, confira seus inicializadores de instância, pré-requisitos e ações pendentes em `Replay` e `AdventurePendingCombat`. Passivas e a própria sequência de Remulo ficam fora da fila.

Serginho e Filomena concedem atributos e suas silhuetas ao Grande Assimilador. A Guarda Real e a transformação vinculada a ela pertencem ao Monarca das Sombras; a evolução e a teia vinculada a ela pertencem a Filomena.

### Cássio · Últimos Ritos

No impacto, a marca tem prioridade enquanto a vítima permanecer elegível. Só a perda de elegibilidade permite nova seleção. A chegada tenta as costas e depois o entorno, calculando o contato direcional com as extensões atuais de ambos os corpos Arcade. Se o espaço estiver ocupado, Cássio reaparece onde está e aplica a mesma adaga, com a cruz na vítima. A exposição e o retorno seguro seguem o ciclo normal. O medidor contabiliza a adaga e o disparo de Echo Tempest na conjuração por fontes independentes.

O sumiço oculta também os ícones equipados. Ao reaparecer, Cássio libera o bloqueio de mira do ritual. Se Night Edge ativar em seguida, a proteção do item segue seu próprio prazo, inclusive após retorno e retomada da Aventura. A preferência pela vítima sobrevivente acompanha o encontro enquanto o controlador verifica alcance e mira a cada decisão.

O congelamento preserva o retorno ao sincronizar o corpo físico. Na Torre, se a adaga encerrar a batalha, o retorno acontece na transição para preparação. A fragmentação da cruz pode terminar durante a preparação e é descartada ao iniciar outra rodada.

`Cassio` compartilha a execução da Torre e da Aventura. A mana inicial pertence à preparação. `canStartAbility` reserva a vítima antes de gastar mana; `LastRites` compara frações de vida em ordem estável. Sem vítima, a barra permanece cheia. O desaparecimento bloqueia dano e mira mantendo a unidade ativa. A adaga resolve um único golpe Holy crítico elegível, com AD e AP efetivos. Os cortes da cruz são visuais. O retorno revalida o espaço, mantém a formação de preparação e libera o controle. Cada execução possui seu próprio `Lifetime`.

## Congelamento em combate

O congelamento interrompe o canal de Dranho, as investidas e o retorno de Rukia, o salto e o golpe pendente de Fandral e as preparações de Jacrost, Yue e Robilton. As correntes de Silvia ainda causam dano, mas o puxão e a atração do buraco negro não movem vítimas congeladas. Saulo suspende a corrida, a correção de borda e a emissão de gás. As nuvens existentes, a Blizzard e a onda de Ymir já lançada continuam.

Ragnaros não consome a recarga de retaliação durante o gelo. Helyna suspende as habilidades animais e, se a transformação terminar durante o congelamento em combate, volta à forma humana após a liberação.

## Nome exibido e chave interna

Na Torre e na Aventura, o campo de nome do personagem exibe apenas o nome próprio (por exemplo, **Bolor** e **Abel**). As descrições das habilidades podem incluir títulos, como **Abel, o Flagelante**, inclusive no cooperativo. Recordes já gravados preservam o texto original.

O nome de registro de cada personagem (`CharacterRegistry`, `CharacterDto.name`, retrato, atlas, comparações da Aventura e rede) é uma chave interna estável e nunca muda. O texto que o jogador vê passa por `characterDisplayName(key)` (`src/game/creature/CharacterDisplayName.ts`, módulo puro sem Phaser): a tabela `CHARACTER_DISPLAY_NAMES` dá o nome novo dos personagens renomeados na auditoria de PI da Steam e os demais aparecem com a inicial maiúscula. `renamedCharacter(key)` devolve só o nome novo (ou `undefined`) para lugares que também mostram monstros e minions, que continuam como estão. `CharacterDefinition.displayName` e `CharacterSheet.displayName` expõem o mesmo valor. Menus de debug e de prévia continuam mostrando a chave. Textos de habilidade (`describeAbility`) citam o nome exibido, nunca a chave. Na Aventura, o que vai pela rede é a chave, e o cliente que exibe resolve o nome; o nome e a descrição da habilidade replicados para a ficha (`characterDetails`) viajam com os nomes anteriores à renomeação (`formerCharacterText`), que versões antigas exibem como recebem, e esta versão os exibe na ficha e no HUD por `localizeCharacterText`, que troca os nomes anteriores pelos atuais. As seções abaixo usam o nome da classe/chave.

## Features

### Godric · Bispo da Guerra

`Godric` é Holy / Attacker, corpo a corpo. Alterna os cortes por instância. A mana cheia aguarda o golpe em curso e um alvo válido; a oração ocupa a próxima oportunidade antes de outro ataque. O cast normal dispara Holy e o sino. `DivineFervor` controla a preparação e a espada consagrada, inclusive na Aventura.

### Rodolfo — Fate Sorcery

`Rodolfo` seleciona o alvo e resolve `rollDestiny` pelas faixas de `RodolfoDestiny`. Água e terra usam projéteis. A corrente resolve os contatos imediatamente por `ChainLightning.strike`, com pulsos de Rodolfo e acompanhamento visual dos pontos ainda ativos. O Statikk usa os pontos fixos originais. `RodolfoNukeFx` captura o centro na conjuração, consulta as vítimas na detonação e continua após a morte do conjurador enquanto a luta durar. O contador interpolado decide a passagem da preparação para a detonação, inclusive se o sprite se perder. `Game.onHitFx` continua responsável por `FireHit` e `LightningHit`.

### Mordred
`Rogue.castAbility` emite a saída do Shadow Step antes de `teleportTo` e a chegada após `takeDamage`, na posição corrigida pela arena. `ShadowStepSmokeFx` mantém as nuvens fixas mesmo com movimento ou morte das unidades. Sem alvo válido, a proteção inicial permanece e nenhum dos dois efeitos começa. O dano e a atualização de direção são síncronos e independentes dos clipes.

### Bolor

Bolor, o Decompositor, é um druida corpo a corpo com Poisoner e Deatheater. Simbiose Fúngica lê continuamente o poder mágico das fontes e o bônus de Druida, incorporando-os ao ataque antes da amplificação física. A ficha mostra o poder já convertido. Cada contato básico confirmado, dado ou recebido, planta um esporo no adversário antes da reação de mana. O vínculo pertence ao par dono e hóspede, sobrevive a recálculos e à morte do dono e termina com o hóspede, a colheita ou a rodada.

Colheita Macabra guarda a mana na ausência de infecções. Quando há hospedeiros, consome o conjunto antes de qualquer reação, cura o dono em conjunto e causa veneno em cada hospedeiro, sem exigir alvo atual. O crescimento visual por hospedeiro é limitado e independe da contagem do combate. A incubação é silenciosa.

### Antonio
Antonio é um personagem jogável registrado como `antonio`, um bruiser corpo a corpo ligado às identidades de veneno e feral. Ele usa atlas e portrait do rig.

Passiva: ataques básicos implantam ovos por hospedeiro e por Antonio. Críticos podem aumentar a quantidade. `AntonioInfestationFx` prende os ovos às laterais do alvo depois da física. O limite visual preserva a contagem integral. O consumo rompe as cascas; morte e destruição do alvo removem os ovos silenciosamente.

Ativa: Antonio morde o alvo, injetando sempre um ovo extra antes de chocar a ninhada. A mordida consome todos os ovos do alvo, cura Antonio por ovo consumido de forma proporcional à própria vida máxima e invoca formiguinhas gráficas equivalentes ao número de ovos. Cada formiguinha dura poucos segundos, persegue o alvo e causa dano de veneno híbrido continuamente enquanto viva.

`AntonioAntling` parte de Antonio, conserva o alvo original e calcula movimento, expiração e pulsos no tempo de combate. `AntonioAntlingFx` acompanha posição e ângulo. Interromper o sprite preserva o dano de veneno creditado a Antonio e a integração com traits. A morte do dono oculta a ninhada enquanto o grupo suspende suas atualizações; reviver restaura a apresentação. Reset, descarte de rodada, destruição e shutdown liberam os vínculos. As fórmulas ficam em `src/game/creature/classes/AntonioAnts.ts`.

### Archer
Archer é um personagem jogável registrado como `laherce`. Ele mantém ataque básico à distância usando `Arrow` e sua habilidade dispara uma rajada em cone na direção do alvo atual ou da direção em que está virado.

A habilidade cria projéteis independentes, configura o dano no `onHit` de cada flecha e usa o cálculo padrão de dano do `Creature`. A regra deve permanecer na classe do personagem e nos projéteis, sem mover a lógica de combate para UI.

### Arthas
Arthas é um personagem jogável registrado como `arthas`, ligado às identidades de nobreza, gelo e morte. Ele possui lifesteal passivo e uma sequência de conjurações de `Frost Strike` que alterna entre cortes sucessivos, corte ampliado e pilares de gelo em inimigos. Cada corte nasce no alvo atual e mantém sua área fixa. Os overlaps da equipe e das invocações compartilham o controle de acertos por corte. A janela usa tempo de combate independente do atlas. Nos pilares, `Arthas.castAbility` aplica o dano por sorteio e `IceSpike` apenas representa a erupção ajustada ao porte do alvo. Os efeitos usam a família `iceVisuals` e são liberados na interrupção ou no fim da rodada.

A classe mantém um contador de casts para avançar a sequência e reseta esse estado em `refreshStats`. O efeito visual de luz (`FollowingLight`) acompanha o personagem durante o ciclo de vida dentro do orçamento de luzes do preset gráfico, é readquirido ao trocar de preset e remove listener, tween e luz quando o personagem é destruído.

### Banguela
Banguela é um personagem jogável registrado como `banguela`. Ele usa `Fireball` no ataque básico à distância e sua habilidade cria orbes de fogo temporários que disparam contra o alvo atual após um atraso.

Cada fireball da habilidade define seu próprio `onHit`, aplica dano de fogo via cálculo padrão de dano e destrói o projétil ao acertar. Os orbes entram no grupo de FX por rodada para limpeza junto ao combate.

Cada preparação mantém `FlamingOrbFx` fixo no ponto sorteado. O `Lifetime` reúne o sprite, o tween de formação, a Fireball oculta e o timer individual. Ao vencer o timer, `resolveBanguelaOrbTarget` exige Banguela e alvo atual ativos. Com alvo válido, a Fireball sai do `Lifetime` e parte desse ponto sob o ciclo de `Projectile`. Sem alvo, a preparação inteira é descartada. Morte ou destruição do dono, mudança de estado e `Game.onRoundDispose` cancelam preparações pendentes. A morte do dono preserva os disparos em voo. O ataque básico mantém dano `normal`.

Na saída de Flaming Orbs, o sprite radial acompanha o núcleo em `postupdate` e perde opacidade conforme a Fireball avança e revela a cauda. Esse trecho visual fica ligado ao voo e termina também na destruição do projétil ou no descarte da rodada.

O ataque básico e Flaming Orbs usam a mesma escala reduzida de voo. No básico, `basicAttackHitFx` troca a reação normal por `FireHit` apenas no acerto principal. Bloqueios e danos secundários seguem o tipo resolvido. O dano de fogo da habilidade já produz o impacto pelo fluxo comum de `CreatureCombat.takeDamage`.

Banguela voa em todas as ações, com sombra no chão. Alterna os ataques por unidade sem consumir RNG de gameplay.

### Barbarian
Barbarian é um personagem jogável registrado como `grok`. Ele não usa mana para conjurar e opera com uma passiva de berserker que escala velocidade e attack speed conforme sua vida muda.

`refreshStats` guarda os valores base usados pela passiva e `update` recalcula os atributos enquanto o personagem está ativo. O efeito visual de tint indica o estado de vida conforme a regra atual da classe.

Grok mantém a escolha herdada de ataques e o tint de Berserker sobre o atlas.

### Chichi
Chichi é um personagem jogável registrado como `chichi`. Sua habilidade cria um clone temporário que herda estado de combate do mestre, é adicionado aos minions do time e muda o comportamento de ataque conforme a posição inicial do personagem.

Na posição frontal, o clone atua como tanque e pode receber cura dos ataques do mestre. Na posição do meio, o clone avança para um inimigo distante e viabiliza disparos de `WindRazor`. Na posição traseira, o clone canaliza no aliado com menor proporção de vida. `RenewingMistChannel` desenha o fluxo; `Hot` controla a cura periódica e cria `WindBreeze` a cada pulso. Os ataques da mestre acionam `Vivify` separadamente.

`LeavesFx` distingue a entrada da saída. A invocação pertence à rodada e sobrevive à morte da mestre. Ao terminar, cancela as preparações de orbe e encerra a cura vinculada. O descarte administrativo restaura o ataque sem produzir folhas de saída.

`destroyClone` remove o clone, limpa beams/status de cura, destrava mana do mestre e restaura o ataque padrão. Qualquer FX ou status criado pela habilidade deve ser limpo quando o clone termina.

### Clover
Clover é um personagem jogável registrado como `clover`, ligado às identidades de atacante e feitiçaria. Ele atua como lutador corpo a corpo híbrido, usando ataques físicos e uma habilidade de corte sombrio que escala com o dano de ataque atual.

Ao conjurar `Dark Cleave`, Clover mantém o alvo atual ou retargeta pelo fluxo padrão e lança um projétil em linha reta com pequena variação aleatória limitada pela área de acerto do alvo. A meia-lua de necromancia usa o atlas compartilhado `dark-cleave` do FX Rig e repete o clipe durante o voo. O projétil atravessa inimigos e minions, causando dano sombrio uma única vez por inimigo, e continua após a morte do alvo original. O estado de conjuração termina com a animação de Clover, independentemente do tempo de voo.

`DarkCleave` estende `Projectile` e verifica a área percorrida entre frames, encerrando na primeira parede e impedindo dano além dela. O projétil limpa timers, colliders e listeners ao bater em parede, mudar de rodada, Clover morrer ou ser destruído, ou ocorrer shutdown da cena. Um timer de segurança limpa disparos que escapem da arena. A fórmula pura de dano e helpers de geometria ficam em `src/game/creature/classes/CloverDarkCleave.ts` para permitir testes sem carregar Phaser.

O visual de Clover é o atlas exportado do rig de criaturas. Ele alterna as duas animações de ataque por unidade (`AttackVariant`), sem sortear pelo gerador de gameplay, que também sorteia o loot. A conjuração toca o clipe de casting pelo nome com taxa própria e sem repetição, então dura na tela o mesmo (mesma contagem de quadros). O `Dark Cleave` sai do mesmo ponto do peito.

### Dracula
Dracula é um personagem jogável registrado como `dracula`. Ele possui lifesteal passivo, observa a morte do alvo atual e ganha benefício de sustain/ofensivo quando esse alvo morre.

A habilidade ativa troca o alvo para um inimigo de menor vida e modifica temporariamente o próximo ataque para aplicar dano sombrio adicional. Observers de morte são removidos em `refreshStats`, ao trocar de alvo ou quando o personagem é destruído.

### Dranho
Dranho é um personagem jogável registrado como `dranho`, ligado às identidades de arcano e cleric. Ele não usa ataques básicos, mana ou o evento `cast`; em vez disso, permanece canalizando enquanto houver um alvo válido em alcance.

A canalização causa dano periódico no alvo atual usando uma contribuição do AP do próprio Dranho e uma contribuição agregada do AP dos aliados ativos do time principal, sem contar Dranho e sem incluir summons/minions. `DranhoArcaneChannelFx` compõe os fragmentos azulados que convergem em Dranho, o glifo e o canal violeta até a vítima validada. Cada vínculo termina junto com o canal; o compositor libera os sprites e o acompanhamento ao perder a vítima, sair de combate, resetar stats ou destruir o personagem.

No `postupdate`, os dois `Graphics` traçam as curvas de `ArcanePath` e os sprites seguem suas tangentes. `planDranhoChannelFx` aplica o orçamento do preset ao desenho. Apenas a decoração usa a lista em cache ordenada por AP. O dano considera todos os contribuintes a cada pulso, inclusive no Econômico.

A cadência e a identidade do alvo ficam em `DranhoChannelController` (`DranhoChannel.ts`, sem Phaser). Os pulsos do canal não são ataques básicos e não ativam os espinhos do Bramble Vest. O dano de cada tick pode mudar o mundo no meio do quadro (divisão de Slime, Night Edge, morte do alvo com fim de rodada), então o controlador revalida depois do tick que o alvo continua ativo, alvejável e ainda é o alvo atual, e que Dranho continua vivo; se algo falhar, devolve `lost`. Nesse caso Dranho encerra o canal (gráfico, travas e cadência) sem desenhar o raio e, se ainda estiver vivo em combate, procura outro inimigo no mesmo quadro. Se o alvo for invalidado entre quadros por outra fonte (por exemplo o golpe de um aliado ativando Night Edge), `Dranho.update` encerra o canal antes de delegar a busca de alvo, porque `Creature.update` chama `newTarget()` direto quando o alvo some; ao voltar ao mesmo inimigo, a cadência recomeça do zero. Trocar de alvo reinicia a cadência, sem dano residual. `cleanupChannel` só devolve as travas de ataque e movimento quando foi o próprio canal que as pegou, e `die()` encerra o canal antes da morte, porque criaturas inativas não recebem mais `update`.

### Helyna
Helyna é uma personagem jogável registrada como `helyna`, ligada ao druidismo. Ela usa a habilidade `Druidism` para alternar entre forma humana, urso ou gato conforme a posição inicial.

Na posição traseira, Helyna não se transforma. Ela mantém ataque à distância e conjura curas em sequência, priorizando aliados feridos diferentes quando possível. Cada cura combina `Regrowth`, uma cura imediata, e `Rejuvenation`, um `Hot` no mesmo alvo.

Na posição frontal, Helyna assume temporariamente a forma de urso. A transformação aumenta seus atributos defensivos e ofensivos, preserva a proporção de vida ao entrar e sair da forma, troca mana por rage e aplica `Regrowth` com `Rejuvenation` em si mesma após ganhar a vida máxima da forma. Em forma de urso, o ataque básico é substituído por um cleave físico em área usando o envelope visual do corte de Fandral sem efeitos elementais adicionais. Quando ferida e com rage suficiente, ela usa `Regeneração Frenética` para aplicar um `Hot` em si mesma.

Na posição central, Helyna assume temporariamente a forma de gato. A transformação preserva a proporção de vida ao entrar e sair da forma, troca mana por energy, salta para perto do alvo sem causar dano inicial e usa `Rake` apenas quando está corpo a corpo. `Rake` consome energy, respeita cooldown próprio, exibe `RakeBiteFx` uma vez no contato e aplica um `Dot` físico independente do sprite e da forma atual.

`DruidMistFx` fica no ponto de entrada da transformação. O retorno é silencioso. No urso, o contador de `drawBearCleave` fornece o progresso de `BearCleaveFx` e decide quando consultar os corpos para o impacto único. A cura compartilhada acompanha o aliado; o `Hot` segue seu próprio ciclo.

`refreshStats` retorna Helyna para a forma humana, remove timers de transformação, restaura caches de atributos, reseta recursos temporários e garante que a barra volte para mana. O nome de textura/animação deve refletir a forma ativa.

### Frank
Frank é um personagem jogável registrado como `frank`. Ele não usa mana para conjurar e possui uma passiva que conta ataques para periodicamente drenar vida do alvo.

Quando o ataque configurado da sequência é alcançado, `drainLife` aplica dano venenoso calculado pela regra atual e cura Frank com base no resultado. `refreshStats` reseta o contador para evitar acúmulo indevido entre rounds.

### Fandral
Fandral é um personagem jogável registrado como `fandral`, ligado a fogo, druidismo e assassinato. Ele permanece em forma felina, emite uma luz fraca e constante de fogo (`FollowingLight`, dentro do orçamento de luzes do preset gráfico), e usa uma habilidade de corte flamejante em área fixa ao redor do alvo atual.

A habilidade fixa uma faixa de células centrada no alvo e perpendicular à direção de Fandral após a aproximação. O contador de `drawFlameSlash` controla o deslocamento das garras cruzadas do atlas `flame-slash` e o instante de contato. `FlameSlashFx` apenas posiciona e amostra o sprite. No contato, Fandral verifica a interseção dos corpos atuais com o envelope completo da varredura, inclusive na borda. Inimigos atingidos recebem dano direto de fogo e um `Dot` de burning com fonte separada para damage chart. O encerramento ou interrupção libera tween, sprite, listeners e `casting`. A queimadura aplicada segue seu próprio ciclo de vida.

Se o alvo atual de Fandral ficar inválido no momento do cast, ele tenta retargetar para outro inimigo ativo. Quando o novo alvo está fora de alcance, Fandral salta para perto dele com tween e então executa o corte normalmente. Se não houver nenhum alvo válido, o cast aborta sem emitir gatilhos de cast nem reembolsar mana cheia, evitando reentrância de traits e saltos repetidos.

Fandral usa a anatomia da onça da Helyna com chamas que alternam por pose de forma determinística. Flame Slash e seu FX são independentes da animação.

### Freud
Freud é um personagem jogável registrado como `freud`. Ele não usa mana para conjurar e possui duas passivas: uma de retarget corpo a corpo quando inimigos entram em alcance adjacente, e outra de dano sombrio adicional em críticos.

Ao entrar em combate, Freud observa movimento dos inimigos para tentar retarget imediato. Ao sair de combate, fazer refresh ou destruir o personagem, remove todos os observers registrados. Em críticos, `SoulKnife` aplica o dano normal e, se o alvo continuar ativo, aplica dano sombrio adicional e concede escudo baseado no dano efetivamente causado.

Freud alterna ataques ampliados por unidade sem consumir RNG de gameplay. Cada variante lança SoulKnife no próprio impacto.

### Lalatina
Lalatina é uma personagem jogável registrada como `lalatina`. Ela arremessa `HolyShield` no alvo atual e aplica um voto adicional conforme sua posição inicial.

Na posição frontal, concede escudo a aliados próximos. Na posição do meio, configura o escudo para critar e aplicar burn. Na posição traseira, cura o aliado de menor vida. Sua passiva aplica uma aura de time por posição e substitui a aura anterior quando a posição muda. O voto segue a fileira da aura ativa, para que voto e aura nunca divirjam.

A posição considerada é a casa confirmada no tabuleiro (`boardX`/`boardY`), nunca o deslocamento durante o combate. `onPlacementChange` delega ao `PaladinAuraController`, cuja sincronização é idempotente: só recria a aura quando a fileira confirmada muda ou quando a aura não está registrada no time atual, e não troca a aura durante o combate. A sincronização é disparada em todos os pontos em que Lalatina entra no time ou muda de casa: `CreatureGroup.add`, o posicionamento automático de `PlayerTeam.add`, `PlayerTeam.deleteFuckedUpCharacter`/`placeInOpenCell`, o `dragend` do personagem arrastado e a troca indireta em `Grid.snapCharacter`. Os reposicionamentos usam `relocateBoardUnit` (`src/game/tools/boardRelocation.ts`): atualiza a casa, reseta, sincroniza a posição e, na troca do `Grid`, recalcula os atributos da unidade deslocada, porque o reset restaura os valores base e nada mais a recalcula depois (sem isso, um aliado trocado na mesma fileira perderia o bônus da aura). Nos caminhos do `PlayerTeam`, o recálculo fica com o reset do time logo em seguida. `refreshStats` não sincroniza a aura.

Na ativação, a aura antiga é removida (FX e registro no time), a aura da fileira é criada, adicionada ao time e os stats do grupo são atualizados; o anúncio do FX é agendado para o próximo tick, quando o time já foi montado e posicionado. Ao destruir Lalatina, a aura ativa é removida do time, o anúncio pendente é cancelado, seus FX são encerrados e os aliados restantes recalculam stats para perder o bônus, exceto durante a hidratação do save ou com a cena inativa.

### Lizwan
Lizwan é um personagem jogável registrado como `lizwan`. Ele aplica veneno no contato confirmado do próprio ataque básico e usa mana para catalisar venenos ativos no alvo atual. Esquivas e contatos avulsos de itens, como a investida da Garra do Espreitador, não aplicam esse veneno.

`landAttack` preserva o ataque base, cria `PoisonAttack` e aplica um `Dot` do tipo poison no alvo atual. O status carrega usuário, alvo e nome da habilidade para integração com damage chart e cleanup do sistema de status. O primeiro pulso já está disponível na primeira atualização. A catálise consulta o potencial restante sem gastar as cargas; seu contato vem do mesmo caminho de dano dos pulsos, sem FX extra no cast.

Ao conjurar, Lizwan soma o dano bruto restante dos `Dot` poison ativos no alvo atual e aplica uma parcela desse potencial como dano poison imediato creditado a uma fonte separada da passiva no damage chart. Se o alvo estiver inválido ou não houver veneno restante, o cast aborta sem emitir gatilhos de conjuração.

### Lucio
Lucio é um personagem jogável registrado como `lucio`, ligado a veneno e morte. Ele atua como caster venenoso de ataques lentos: ataques básicos não causam dano instantâneo padrão, mas lançam uma bolha venenosa lenta contra o alvo atual.

A colisão da bolha básica emite `basic-attack-taken` sem dano direto, ativando os espinhos do Bramble Vest no contato. As bolhas de `Poison Nova` e os pulsos de veneno de ambas as origens não emitem essa reação.

`PoisonBubble` usa a direção inicial da mira e pode atingir o primeiro inimigo ou minion elegível no caminho. A bolha continua após a morte de Lucio enquanto houver combate. O contato básico emite o evento de ataque com dano zero e aplica um `Dot` de veneno que escala com AP e credita o ataque básico. O FX Rig compartilha película, gotas e ruptura entre os disparos; o ângulo diferencia as fases na Nova. `PoisonHit` acompanha os pulsos e a interceptação pelo escudo de Edno.

Ao conjurar `Poison Nova`, Lucio dispara bolhas venenosas simultâneas ao redor de si. As bolhas da habilidade usam a mesma regra de dano das bolhas de ataque básico, mas creditam o `Dot` no damage chart como fonte da habilidade para manter a leitura separada.

### Nala
Nala é uma personagem jogável registrada como `nala`, ligada a veneno e ataque. Ela usa ataque básico à distância com `Arrow` e participa das traits `Poisoner` e `Attacker`.

Ao conjurar `Serpent Volley`, Nala cria cobras venenosas com hitboxes próprias e peças do FX Rig. As cobras saem em direções aleatórias, ignoram paredes e colidem apenas com inimigos e minions inimigos. Depois de uma curta janela inicial, cada cobra persegue o alvo ativo de Nala ou, na ausência dele, o inimigo mais próximo de Nala. Sem alvo válido, o voo termina.

Ao colidir, cada cobra causa dano venenoso direto e aplica um `Dot` poison. Tanto o impacto quanto o dano ao longo do tempo escalam com AD e AP atuais de Nala. O descarte libera sprites, hitbox, overlaps, timer e listeners ao acertar, expirar, sair de combate, resetar stats ou destruir Nala. O respingo segue seu próprio ciclo visual. As fórmulas puras ficam em `src/game/creature/classes/NalaSerpents.ts`.

O visual de Nala vem do atlas do rig de criaturas (`characters/nala.{png,json}`, portrait `portraits/nala-rig.webp`). Ela alterna os dois tiros do atlas (carregado e inclinado) por unidade (`attackVariantAt`), sem consumir o gerador de gameplay; a `Arrow` sai no quadro de impacto do visual ativo e as cobras do Serpent Volley saem da posição dela. A conjuração toca o clipe `casting` uma vez, com a taxa própria da classe: o clipe do atlas mantém a mesma quantidade de quadros da linha do SVG, então a conjuração dura o mesmo.

### Maricuri

As duas nuvens compartilham o atlas de vapor alquímico. A fumaça se desfaz em pontas difusas, sem linhas ou partículas demarcando o alcance. A silhueta varia ao longo do loop; a elegibilidade continua definida pela distância ao centro.

`MaricuriFlaskThrow` conserva origem, destino e relógio da detonação. `MaricuriGasCloud` consome o tempo ativo restante antes de expirar, reavalia a área circular inclusiva e aplica `Dot` independentes. Os sprites amostrados em `MaricuriFlaskFx` e `MaricuriGasCloudFx` podem desaparecer sem cancelar esses processos. A morte da dona preserva os efeitos lançados. Descarte de rodada, atualização de atributos, destruição da dona ou fim da cena liberam os controladores, seus ouvintes e os sprites restantes. Ver a seção da Maricuri no [guia do FX Rig](../docs/fx-rig.md).

Maricuri é uma personagem jogável registrada como `maricuri`, ligada às traits `Poisoner` e `Sorcerer`. A alquimista usa o atlas do rig e o portrait do repouso frontal. Os frascos na mão e os brilhos do rig fazem parte da pose: a classe lança o frasco pequeno no impacto do ataque e o grande na entrada da conjuração, inclusive no recast.

Cada ataque lança o frasco estreito de `Acid Flask` até um ponto aleatório ao redor do alvo. O reagente ganha brilho durante a preparação e a ruptura libera uma pequena nuvem de veneno. O ataque básico aciona `onHit` sem dano direto e o veneno é creditado a `Acid Flask`.

Ao conjurar `Alchemical Detonation`, Maricuri sorteia um inimigo válido e um ponto ao redor dele limitado à arena. O frasco arredondado com cinta de latão libera uma nuvem maior, creditada à habilidade, também sem dano direto.

O recast de feitiçaria gera um segundo frasco com dano de veneno escalado. As fórmulas puras estão em `src/game/creature/classes/MaricuriAlchemy.ts`.

### Mage
Mage é uma personagem jogável registrada como `megumin`. Ela usa `Fireball` no ataque básico e sua habilidade causa explosão de fogo no alvo atual.

`castAbility` calcula dano pelo fluxo padrão do `Creature`, aplica dano fire ao alvo e cria `Explosion` para afetar inimigos adjacentes conforme a implementação do FX/sistema. `refreshStats` inicializa mana conforme a regra atual da personagem. A escolha da animação de ataque vem de `AlternatingAttackCharacter`, compartilhada com Melo.

### Knight — Maximus, o Último Centurião

`maximus` mantém Colossi/Noble e o ataque básico corpo a corpo. `FallenLegion` captura a proteção concedida e os reforços por AP sobre a base do nível. A absorção consome primeiro a parcela da Legião. Os pares entram nos marcos da parcela própria. A quebra ordena o avanço na última direção anunciada e trava a mana até a conclusão lógica. A dissolução permite uma nova conjuração.

A formação e as lanças compartilham `Formation` e `Battlefield` com a apresentação. O impacto básico captura os contatos antes do ganho de mana. Cada vítima recebe um dano físico agregado por estocada. Durante a marcha recebe um único empurrão, com esmagamento e atordoamento somente em parede sólida. Legionários não são unidades do time.

### Melo
Melo é um personagem jogável registrado como `melo`. Ele usa `Holybolt` no ataque básico e sua habilidade cura aliados priorizando os que têm menor proporção de vida.

`castAbility` ordena aliados pela fração de vida, cura os alvos selecionados com o cálculo padrão e cria `HolyHeal` na posição de cada aliado curado para feedback visual. `refreshStats` inicializa mana conforme a regra atual do personagem. Estende `AlternatingAttackCharacter` para alternar ataques por unidade.

### Melisandre
Melisandre é uma personagem jogável registrada como `melisandre`, ligada às identidades de suporte, cleric e incendiary. Ela usa `Fireball` no ataque básico à distância e começa o combate com mana inicial pelo fluxo padrão de ganho de mana.

Sua habilidade prioriza aliados ativos com menor proporção de vida, com desempate aleatório, incluindo invocações e a própria Melisandre. O bônus temporário é proporcional à cadência do aliado no momento da aplicação. O poder mágico de Melisandre determina o dano de fogo adicional, e o aliado que atacou recebe o crédito. Se a conjuradora ficar inativa, cessam os novos danos adicionais dessa fonte, mas a cadência e a aura do atlas `melisandre-fire-aura` continuam até o término do status.

### Jacrost
Jacrost é um personagem jogável registrado como `jacrost`, ligado às identidades de suporte, neve e controle. Ele usa `Snowball` no ataque básico à distância e participa das traits `Cleric` e `Winter`.

Na `Geada Protetora`, Jacrost controla o tween e consulta os dois times, incluindo invocações, uma única vez ao cruzar o meio da conjuração. Aliados ativos recebem escudos individuais pelo cálculo padrão de AP, variação e crítico; inimigos ativos recebem `Freeze`. `ProtectiveFrostFx` posiciona rajadas do atlas conforme a arena e o progresso. A frente de neve não escolhe alvos. Interromper a conjuração libera faixas, tween, listeners e travas sem desfazer os estados já aplicados.

O visual de Jacrost vem do atlas do rig de criaturas. Ele alterna os dois ataques padrão do atlas por unidade (`attackVariantAt`), sem consumir o gerador de gameplay; a `Snowball` sai no quadro de impacto que o visual ativo declara.

### Rogue
Rogue é um personagem jogável registrado como `mordred`. Sua habilidade remove temporariamente o personagem da lista de alvos inimigos, escolhe o inimigo mais distante, teleporta para uma posição em torno dele e aplica dano normal imediato.

A habilidade cria fumaça de teleporte antes e depois do deslocamento, agenda cleanup das partículas e sempre libera o estado de casting ao final.

### Necromancer
Necromancer é um personagem jogável registrado como `zairon`. Ele usa ataque básico sombrio à distância e sua habilidade invoca um esqueleto aliado via `Summon`.

Zairon usa o impacto declarado no clipe e invoca esqueletos pelo registro de monstros.

O summon recebe atributos derivados do estado atual do necromancer e é integrado ao time como minion. Se houver trait `Deatheater` ativa, a trait é aplicada ao esqueleto recém-invocado. A função de mapeamento de escala deve retornar valores finitos para entradas válidas.

### Reno
Reno é um personagem jogável registrado como `reno`. Ele não usa mana para conjurar, mantém attack speed travado e converte bônus de attack speed em attack damage.

`scaleAdFromAs` recalcula o dano convertido a partir do attack speed atual, `update` detecta mudanças nesse atributo e `refreshStats` reseta a conversão e o contador de ataques. Periodicamente, seu ataque transforma o projétil em um disparo especial com dano frio adicional.

Reno mantém o arco de gelo em todas as ações e no retrato. Cada disparo usa o ponto de soltura da variante correspondente.

Frozen Fingers anuncia o próximo tiro especial com uma carga presa ao personagem. A carga acompanha o movimento após a física, some durante o congelamento e volta ao descongelar se o disparo continuar pendente em combate. Morte, reinicialização, fim de rodada e soltura encerram a carga. O clarão fica na origem capturada do arco. Cada unidade usa o próprio contador de ataques.

### Rokmora
Rokmora é um personagem jogável registrado como `rokmora`, com os traits `Druid` e `Colossi`. Ele usa os atributos base de Lalatina para vida, ataque, velocidade e cadência, mas não usa mana para conjurar e opera como personagem de habilidade passiva.

Enquanto está ativa, Rokmora navega em ciclo pelas constelações `archer`, `dragon` e `chalice`, inclusive durante `idle`; `refreshStats` sempre retorna o ciclo para `archer`. A constelação do Arqueiro adiciona uma estrela temporária ao fim da própria constelação e, depois de um pequeno atraso configurável, essa estrela se desprende, avança brilhando contra o alvo atual capturado no ataque e causa dano radiante ao colidir. A constelação do Dragão concede escudo ao receber dano, calculado a partir do dano pré-mitigação e da armadura atual de Rokmora. A constelação da Taça pulsa periodicamente durante combate, distribuindo cura entre todos os aliados feridos, incluindo ele próprio.

`RokmoraConstellationFx` acompanha a criatura em `update`, liga as posições orbitais e mistura as figuras do FX Rig durante a inversão de sentido. A estrela temporária integra a cadeia até ser liberada para `RokmoraStarFlightFx`. A órbita permanece na preparação, é desmontada ao morrer e volta na reativação. A onda de `RokmoraChaliceWaveFx` acompanha o emissor e pode ser interrompida sem interferir na distribuição de cura. Seu raio é visual; cada aliado elegível recebe `Heal` no pulso.

As fórmulas puras da passiva ficam em `src/game/creature/classes/RokmoraConstellations.ts` para manter a regra testável sem instanciar Phaser. O ciclo avança em tempo de combate por `stepRokmoraConstellations`, que divide o quadro nas fronteiras das constelações: cada uma recebe só a parte do quadro que lhe pertence, então trocas e pulsos da Taça não dependem do tamanho do quadro nem da velocidade. Um pulso da Taça que coincide com o fim dela não é entregue (a troca vence), de modo que a Taça pulsa a cada período completo estritamente dentro da sua duração.

### Robilton
Robilton é um arqueiro arcano registrado como `robilton`, com as traits `Arcanist` e `Swift`. Seu ataque à distância só dispara em combate, inclusive quando a animação alcança o quadro de impacto depois do fim da rodada.

O visual de Robilton vem do atlas do rig de criaturas (`characters/robilton.{png,json}`). Ele alterna os dois ataques padrão por unidade (`attackVariantAt`), sem consumir o gerador de gameplay; a flecha de gravidade sai da posição dele no quadro de impacto do ataque escolhido. A canalização da Estrela de Nêutrons toca explicitamente o clipe `casting` na direção atual, em laço, com a taxa calculada pela quantidade de quadros do clipe que está tocando (`robiltonCastingFrameRate`), de modo que um laço dure a canalização inteira com o atlas ou com o SVG.

Cada acerto aplica um Orbe de Gravidade ao alvo. As marcas acumulam sem limite, por atacante e alvo. `RobiltonGravityOrbsFx` distribui os sprites em órbita usando a fase sorteada na primeira marca. As marcas desaparecem no consumo, morte ou destruição do alvo, reset ou destruição de Robilton e saída de combate.

A habilidade `Estrela de Nêutrons` canaliza uma estrela roxa crescente por uma janela que diminui conforme a velocidade de ataque atual de Robilton. Ao fim da conjuração, se o alvo original não estiver mais válido, Robilton retargeta antes de disparar. A estrela é lançada como projétil gráfico com rastro, explode ao colidir, causa dano sombrio em área, detona apenas os Orbes de Gravidade dos inimigos atingidos pela explosão e cria um buraco negro temporário centrado no impacto. O buraco negro puxa todos os inimigos ativos do tabuleiro em direção ao centro com força total, sem tratamento especial para monstros grandes ou bosses.

Os atlas de `robiltonVisuals` acompanham a lógica de `Robilton`. Flecha e estrela conservam zonas Arcade independentes da arte; a primeira colide só com o alvo original e a segunda detona ao encontrar um inimigo elegível, parede ou ao expirar. A carga segue o tween da conjuração e é interrompida na morte. O clarão de dano e a atração começam juntos. O vórtice já criado continua após a morte do conjurador e a perda de sprites. Reset, destruição definitiva e encerramento da cena liberam os controladores. As fórmulas permanecem em `src/game/creature/classes/RobiltonNeutronStar.ts`.

O descarte direto da rodada interrompe a carga e a atração mesmo sem mudança de estado. Quando o dano da estrela ou dos orbes encerra a rodada, o primeiro quadro do clarão permanece até a renderização e nenhum vórtice novo é iniciado.

### Saulo
Saulo é um personagem jogável registrado como `saulo`, ligado às identidades de veneno, resistência colossal e suporte clerical. Ele usa atlas e portrait do rig, nunca executa ataques básicos e transforma movimento em fonte principal de pressão no combate.

Durante combate, Saulo mira sempre o inimigo válido mais distante. Quando alcança distância corpo a corpo, atravessa a célula do alvo até a borda oposta antes de trocar novamente para o inimigo mais distante. Se restar apenas um alvo válido, ele patrulha entre bordas opostas da célula desse alvo para atravessá-lo repetidamente e cobrir a área com veneno.

Se o último inimigo estiver perseguindo Saulo, ele escolhe uma direção inicial aleatória e corre entre bordas da arena, invertendo o percurso ao chegar à parede. Componentes apontando para fora são refletidos nas paredes e cantos para garantir uma rota útil. Limites e destinos consideram tamanho, escala, offset físico e âncora do sprite; o corpo chega à borda sem sair da arena. A chegada reconhece também o deslocamento entre frames e a ultrapassagem do destino. Destinos de patrulha e travessia são limitados ao espaço alcançável. Bloqueios de movimento e freeze continuam impedindo a corrida.

Saulo pode atravessar outras criaturas e respeita os limites da arena. Durante o combate, deixa nuvens imóveis de gás venenoso. Cada pulso aplica um `Dot` de veneno por inimigo elegível para cada Saulo, mesmo em cruzamentos do próprio rastro. Reaplicações se acumulam no tempo e mantêm o crédito do emissor para o damage chart e as traits.

`SauloPoisonGasFx` amostra `poisonVisuals.gas` e `poisonVisuals.gasFront` pela idade de uma única nuvem lógica. O vapor posterior fica sob as criaturas; o frontal sobe à frente das fileiras alcançadas e ajusta sua transparência conforme os bancos de vapor vizinhos. Ambos permanecem no local de origem. A morte interrompe novas emissões; o ciclo da cena continua processando as nuvens existentes. Destruir qualquer sprite preserva os pulsos. O descarte da rodada invalida as nuvens e libera ambos os planos e os registros de densidade local.

A duração da nuvem no mapa é independente da duração do veneno aplicado ao inimigo. A configuração da nuvem controla sua expiração, dissipação visual e tempo exibido na descrição da habilidade.

Os pulsos do gás são avaliados no instante simulado em que vencem dentro do quadro (`planSauloGasPulses`): participam as nuvens ainda vivas naquele instante, mesmo que expirem mais adiante no mesmo quadro. Só depois dos pulsos as nuvens envelhecem e as vencidas são removidas.

Ao conjurar, Saulo aplica `Hot` em si mesmo, recebe aumento temporário de velocidade e provoca o alvo atual usando o contrato de taunt da criatura. Nuvens de gás, timers de velocidade, referências de patrulha e efeitos temporários devem limpar ao sair de combate, resetar stats ou destruir o personagem.

### Silvia
Silvia é uma personagem jogável registrada como `silvia`, ligada a magia arcana, feitiçaria e resistência colossal. Ela atua como tanque conjuradora de linha de frente, usando correntes mágicas para proteger aliados pressionados e manipular alvo inimigo.

Sua passiva converte AP atual em vida máxima e vida máxima atual em AP usando os atributos externos aos bônus da própria passiva, evitando retroalimentação entre as duas conversões. A passiva é sincronizada durante combate para que AP ou vida máxima recebidos por traits, itens, augments ou outros efeitos atualizem os bônus já aplicados sem resetar a criatura. A habilidade procura o inimigo que está atacando o aliado ativo mais ferido; se nenhum inimigo estiver pressionando outro aliado, escolhe o inimigo válido mais distante. Recasts adicionais da habilidade devem priorizar inimigos ainda não escolhidos na sequência atual, mas podem repetir alvos quando todos os inimigos válidos já foram escolhidos.

Ao conjurar, Silvia lança duas correntes arcanas em curvas que perseguem o alvo escolhido. Apenas ele pode acionar o contato. O primeiro acerto causa dano sombrio uma vez, dispara `onHit`, encerra as duas zonas de colisão e libera a canalização. Se o alvo sobreviver, o puxão o leva à frente de Silvia e a conclusão aplica a provocação da criatura.

Cada lançamento tem um `SilviaChainsFx`. A composição lê as posições do voo e depois acompanha o tween do alvo até o fim do puxão. A perda de uma peça encerra apenas a apresentação. A morte de Silvia desfaz o vínculo visual e preserva o deslocamento já iniciado. Perda do alvo, descarte da rodada, troca de estado, atualização de atributos e destruição da personagem liberam os recursos da fase ativa.

As fórmulas puras da passiva, dano e geometria ficam em `src/game/creature/classes/SilviaChains.ts` para manter a regra testável sem instanciar Phaser.

O visual de Silvia é o atlas exportado do rig de criaturas. Ela alterna as duas animações de ataque por unidade (`AttackVariant`), sem sortear pelo gerador de gameplay, que também sorteia o loot. As correntes saem dos pontos de mão declarados em `SilviaChains.ts`,  no atlas, as poses de conjuração põem os punhos sobre esses pontos. A conjuração toca o laço de `casting` na taxa da própria classe, e o clipe do atlas tem o mesmo número de quadros da linha do SVG, mantendo a cadência.

### Ragnaros
Ragnaros é um personagem jogável registrado como `ragnaros`, ligado a fogo, arcano e resistência colossal. Ele usa habilidade passiva, mantém mana travada para não conjurar pelo fluxo padrão e preserva mana máxima apenas como integração com efeitos que leem esse atributo.

Ao receber dano em combate, Ragnaros pode retaliar com um cone de lava na direção do atacante. A retaliação define temporariamente o atacante como alvo atual e emite `cast`, permitindo que Incendiary e itens acionados por conjuração resolvam pelo mesmo contrato dos demais personagens. Em seguida, inimigos ativos dentro do cone recebem dano de fogo baseado no AP atual de Ragnaros.

`RagnarosLavaFx` acompanha posição e profundidade no `postupdate`, suspende o loop quando o personagem fica inativo ou oculto e libera o sprite com a criatura ou a cena. `RagnarosLavaConeFx` recebe a origem e o ângulo usados na seleção de inimigos. O jato permanece nesse ponto até a animação terminar, ser interrompida ou a rodada acabar. Os dois atlas usam `ragnarosVisuals` e não participam do cálculo de dano.

As fórmulas e a geometria pura da passiva ficam em `src/game/creature/classes/RagnarosLavaRetaliation.ts` para manter a regra testável sem instanciar Phaser.

O visual de Ragnaros é o atlas exportado do rig de criaturas. Ele alterna as duas animações de ataque por unidade (`AttackVariant`), sem sortear pelo gerador de gameplay, que também sorteia o loot. A passiva mantém a origem no peito.

### Rukia
Rukia é uma personagem jogável registrada como `rukia`. Ela aplica dano frio passivo após ataques e sua habilidade executa uma cadeia de dashes atacando inimigos escolhidos pelo sistema de RNG.

Durante Frozen Blades, Rukia trava mana e se desloca entre os alvos. Cada investida aplica dano normal, dano frio e `onHit` enquanto a batalha continua. Ao completar a sequência em combate, ela libera `casting` e `manaLocked` e retorna às proximidades do alvo original. O retorno não altera os bloqueios de uma conjuração posterior.

Cada execução mantém a cadeia e o retorno em um `Lifetime`. Mudança de `gamestate`, descarte da rodada, destruição da personagem ou encerramento da cena cancelam o movimento pendente sem iniciar outro. Um golpe que encerra o combate interrompe os passos restantes do impacto. `Character.reset()` restaura a casa confirmada no tabuleiro.

Auditoria de deslocamentos por tween: Fandral e Silvia cancelam seus tweens na mudança de estado e no descarte da rodada. Helyna e Prowler's Claw usam `Creature.pounceToTarget`, que cancela na mudança de estado, morte ou destruição, sem vínculo direto com `onRoundDispose`. `Creature.dashTo` não cancela seu tween: há risco de movimento residual no clone descartado de Chichi e de movimento ou callback de dano tardio no Skeleton Assassin. Esses casos ficam para acompanhamento.

Rukia mantém a animação corrente durante os dashes, sem mudar textura, origem ou corpo.

### Sorcerer
Sorcerer é uma personagem jogável registrada como `jadis`. Ela usa `IceShard` no ataque básico e canaliza `Blizzard` no alvo atual.

`castAbility` inicia channeling, cria o efeito de blizzard com os parâmetros atuais da classe e libera o estado de casting. A própria `Blizzard` encerra o channeling do conjurador uma única vez quando termina, por qualquer caminho (expiração própria, fim de rodada ou destruição), mesmo sem ter atingido ninguém. `refreshStats` garante que mana e ataque não permaneçam travados após resets de round.

### Statikk
Statikk é um personagem jogável registrado como `statikk`. Ele não usa mana para conjurar e conta ataques para periodicamente disparar uma corrente elétrica.

No impacto do ataque configurado, Statikk resolve o básico antes de chamar `ChainLightning.strike`. Se o básico eliminar o alvo, a cadeia começa pelo adversário válido mais próximo da posição capturada antes do golpe. O disparo e `refreshStats` reiniciam o contador. A descarga instantânea não interage com paredes, interceptação nem atração de projéteis.

Statikk alterna por unidade os dois golpes ampliados, sem consumir RNG. Guinsoo’s Rage segue o impacto da variante em curso.

### Vania
Vania é uma personagem jogável registrada como `vania`. Ela não usa mana para conjurar e conta ataques para periodicamente transformar seu projétil em `Silver Bolt`.

`landAttack` usa o mesmo contador para escolher o atlas da `Arrow`, o clarão e a ativação de `makeSilverBolt`. O clarão marca a ponta da besta da pose atual via `vaniaShotFrame` e `vaniaMuzzle`; sem pose válida, só a flecha é lançada. A origem física continua na personagem. O disparo especial pede uma luz opcional, aplica dano verdadeiro no contato e encaminha a vítima real a `onHit`. `refreshStats` reinicia o contador.

### Ymir
Ymir é um personagem jogável registrado como `ymir`. Ele possui passiva de congelar atacantes conforme chance configurada e uma habilidade ativa que emite uma onda congelante ao redor de si.

A onda consulta o grupo adversário e seus minions durante toda a expansão. Um clone que herda o gelo daquela onda já conta como atingido, sem novo impacto ou escudo pela divisão. Outra onda pode atingi-lo normalmente. A Geada Protetora de Jacrost considera os inimigos presentes no instante do impacto, inclusive Slimes em respingo.

`castAbility` solta a onda imediatamente na posição de lançamento. Se houver um ataque em curso, apenas o clipe de conjuração aguarda o fim do ataque. Ao terminar ou interromper o clipe, Ymir volta a andar, atacar e regenerar mana, mesmo com escudo ativo.

A passiva escuta `freeze-applied` no próprio Ymir. Em combate, enquanto vivo, ele ganha escudo pelo AP atual a cada `Freeze` que aplica a um inimigo ou invocação inimiga, inclusive em alvos já congelados. Isso vale para a reação ao dano, a onda e Winter. `gainShield` registra a proteção em Freezing Nova. A destruição de Ymir remove os ouvintes de dano recebido e congelamento aplicado.

Cada onda usa seu próprio contador para desenhar `FreezingNovaFx` e consultar os inimigos no raio atual. Cada alvo recebe congelamento e contato uma vez por onda. A morte encerra a conjuração e preserva as ondas em curso. A conclusão ou parada do contador libera apenas a respectiva onda; a mudança de estado, o descarte da rodada e o encerramento da cena limpam os recursos pendentes.

### Yue
Yue é uma personagem jogável registrada como `yue`, com os traits `Arcanist` e `Incendiary`. Ela usa os assets duplicados de Megumin como base visual, usa mana para conjurar sua habilidade e mantém um ataque básico à distância com `Fireball`.

A habilidade `Fire Ray` sorteia um inimigo ativo e alvejável, incluindo invocações, e define o alvo atual da Yue para as traits de conjuração. O contador conserva a referência sorteada. Se ambos estiverem ativos na conclusão, aplica um único dano de fogo pelo cálculo padrão de dano e crítico de `Creature`. O contato continua pelo `FireHit` de `Game.onHitFx`.

`FireRayFx` acompanha as duas unidades com emissor, trechos e ponta do FX Rig, sem colisão. A luz dinâmica é opcional. A morte interrompe a apresentação sem adiantar o fim da conjuração. O descarte da rodada cancela a formação; uma descarga já confirmada permanece até a renderização do acerto.

### Rodolfo
Rodolfo é um personagem jogável registrado como `rodolfo`, ligado às identidades de feitiçaria e destino. Ele usa atlas e portrait do rig e atua como caster de longo alcance, com ataque básico de projétil de água e participação na trait `Sorcerer`.

Ao conjurar, Rodolfo rola o destino e libera um de quatro feitiços, cada um com alvo, área, dano e nome próprios no damage chart: uma esfera de água no alvo atual com respingo, uma broca de terra que atravessa inimigos em linha, um relâmpago encadeado que liga vários inimigos e, raramente, uma bola de fogo nuclear em área. O resultado é resolvido por uma rolagem única por cast, escalada pelo multiplicador de recast de feitiçaria, e o alvo é retargetado quando o alvo atual fica inválido. A descrição da habilidade apresenta a chance, o nome e o dano de cada feitiço.

Rodolfo e Statikk compartilham `systems/ChainLightning`, com fonte, limite e dano definidos por personagem. A partir do alvo inicial, cada elo escolhe o adversário ativo e alvejável mais próximo do anterior, incluindo invocações e sem repetir. A sequência e as posições são capturadas antes do primeiro dano elétrico. Todos os contatos são resolvidos imediatamente, com redução progressiva e crítico individual. A resolução pula unidades desativadas e para se o combate terminar. `ChainLightningFx` liga as posições de uma vez, com pulsos do atlas e traço dinâmico. A dissipação independe da sobrevivência do conjurador e termina no descarte da rodada.

A trait `Destiny` faz Rodolfo rolar o destino múltiplas vezes e manter o maior valor, tornando resultados raros mais prováveis conforme a composição. A contagem de rolagens é fornecida pela trait, exposta pelo personagem e limpa no reset de stats e no cleanup, sem acumular entre rounds.

A esfera de água e a broca são projéteis próprios desenhados com `Graphics`, e o relâmpago encadeado e o nuclear são efeitos desenhados com `Graphics`. Projéteis, efeitos, luzes, tweens, timers, colliders e listeners de `gamestate` limpam ao terminar, ao mudar a rodada, ao resetar stats ou ao destruir Rodolfo. As fórmulas puras do destino ficam em `src/game/creature/classes/RodolfoDestiny.ts` para manter a regra testável sem instanciar Phaser.

### Sorita
Sorita é uma personagem jogável registrada como `sorita`, ligada às identidades de assassina e destino. Ela usa atlas e portrait do rig, luta corpo a corpo com uma adaga e carrega vários dados como elemento icônico.

Sua habilidade ativa rola um dado de seis lados pelo fluxo de destino da criatura e golpeia imediatamente o alvo atual, causando dano físico proporcional ao dano de ataque e ao valor rolado, com um piso de dano de ataque mesmo no menor resultado. A face máxima transforma o golpe em crítico garantido e em dano verdadeiro. Se o alvo atual estiver inválido, ela retargeta para o inimigo válido mais próximo; sem alvo válido, o cast aborta sem publicar gatilhos de conjuração.

`SoritaDiceFx` recebe o resultado e o ponto sorteado ao redor de Sorita. O atlas de `soritaVisuals` mostra os pontos desde a entrada e o texto Phaser acompanha o dado. Só o resultado máximo recebe ouro e estrela, mesmo que outro golpe seja crítico. `FxLifecycle` e `perRoundFx` encerram a apresentação na conclusão, interrupção, morte ou destruição de Sorita e na limpeza da rodada ou cena. A morte isolada do alvo preserva o resultado visível.

Sua passiva observa as mortes de criaturas de encontro do time oposto enquanto Sorita está viva, ignorando invocações com master e cópias temporárias de clone. A cada morte válida, ela rola um dado de cem lados pelo mesmo fluxo de destino e só dropa algo quando o resultado cai exatamente em uma das faces premiadas da tabela: a face perfeita dropa um artefato aleatório, uma faixa de faces altas específicas dropa um item completo e faces baixas específicas dropam um componente. A maioria dos resultados não dropa nada, então a passiva é um payoff raro. Os drops entram no estoque de itens disponíveis da run pelo fluxo de spawn da cena e são salvos junto ao progresso. O observer de morte é removido quando Sorita é destruída.

As fórmulas puras do dado carregado, da tabela de drops, dos pips e do filtro de alvo ficam em `src/game/creature/classes/SoritaDice.ts` para manter a regra testável sem instanciar Phaser.

### Iago
Iago é um personagem jogável registrado como `iago`, ligado às identidades de atacante e destino. Ele usa portrait WebP próprio, luta corpo a corpo com uma katana e canaliza vento como elemento icônico. Seu visual é um dos pilotos do rig de criaturas: o atlas `iago.{png,json}` vem do rig humanoide com um osso de arma na mão. Os ataques transferem o peso do corpo: um corte horizontal com antecipação alta e uma estocada com passo à frente.

Sua habilidade é composta por duas passivas, sem cast ativo e com mana travada. A primeira faz sua chance de crítico ser guiada pelo destino: o fluxo de rolagem do destino é aplicado ao próprio teste de crítico, de modo que a chance efetiva corresponde à probabilidade de ao menos uma das rolagens do destino acertar, crescendo conforme a trait `Destiny` fornece mais rolagens. A segunda faz cada ataque básico rolar um dado de vinte lados pelo mesmo fluxo de destino; a face máxima libera um furacão de vento em linha reta na direção do alvo, causando dano a todos os inimigos que ele cruza, escalado por dano de ataque e poder de habilidade. Assim como o crítico, a chance de disparar o furacão cresce conforme a trait `Destiny` fornece mais rolagens.

O tornado mantém a direção do disparo e atinge cada inimigo elegível uma única vez, inclusive na origem. `IagoWhirlwindFx` move o centro pelo relógio de combate e testa o dano independentemente do loop do atlas `iago-whirlwind`. A morte de Iago ou do alvo inicial não cancela o tornado lançado. O fim do percurso, a saída da arena, a interrupção ou o encerramento da rodada ou cena liberam sprite, luz, tween e listeners.

As fórmulas puras do dado, do gatilho do furacão, do dano escalado e da chance efetiva de crítico ficam em `src/game/creature/classes/IagoDice.ts` para manter a regra testável sem instanciar Phaser.

### Edno

`EdnoSpectralShield` fixa a pilha na orientação e posição da conjuração. `EdnoSpectralShieldFx` usa o atlas compartilhado de `ednoVisuals` com fases defasadas por índice. O dano desgasta a proteção pessoal, e a zona continua interceptando mesmo quando ela se esgota. Nenhuma barreira é consumida por disparo. A vida lógica da égide independe dos sprites e termina também no descarte direto da rodada.

Edno é um personagem jogável registrado como `edno`, ligado às identidades de destino e resistência colossal. Ele usa atlas e portrait do rig, luta corpo a corpo com um escudo lendário e atua como tanque de linha de frente.

Ao conjurar, Edno ergue uma égide espectral e rola um dado de destino de poucas faces. Cada ponto sorteado conjura um escudo espectral largo e fino à sua frente, empilhado um na frente do outro, e concede a Edno um escudo temporário proporcional ao valor sorteado e à própria vida máxima. A trait `Destiny` aplica sua rolagem de múltiplas tentativas ao mesmo dado, tornando faces altas mais prováveis conforme a composição.

Enquanto a égide existir, a mana de Edno fica travada, limitando novos casts a janelas espaçadas, e todo projétil inimigo que colidir com os escudos é interceptado e bloqueado sem atingir o alvo; projéteis aliados são ignorados. O escudo concedido é temporário: quando a égide expira, ele é removido pelo fluxo normal de escudo, podendo quebrar e acionar efeitos ligados à quebra de escudo.

Os escudos são desenhados com `Phaser.GameObjects.Graphics` com mistura aditiva e alpha translúcido, com aro dourado e gema central. Como efeito persistente, a égide vive por sua própria duração e permanece ativa mesmo se Edno morrer, dissipando apenas ao expirar ou quando a rodada sai de combate. Gráficos, hitbox, colliders e listeners de `update` e `gamestate` limpam ao terminar a duração ou quando a rodada sai de combate, sem desfazer a égide na morte do personagem. As fórmulas puras do número de escudos e do valor do escudo temporário ficam em `src/game/creature/classes/EdnoAegis.ts` para manter a regra testável sem instanciar Phaser.

### Uriel

Na Torre e na Aventura, o perfil de Uriel define a mana máxima de Ira Celestial. A mana inicial é fixa e independe desse limite. Aumentar o limite espaça as conjurações e aumenta a queimadura de Incendiary por conjuração. O dano do corte é independente dos danos da aura, do impacto e do solo.

Nos dois cortes, a entrada na pose de impacto aplica o dano e posiciona o rastro no contato. O tween anima apenas a dissipação. A Aventura salva a orientação e o tempo de contato de cada varredura separadamente. Saves antigos com golpes pendentes conservam a temporização anterior. O anfitrião inclui a posição, o raio, a identidade e a idade de cada dissolução enquanto ela está visível. O convidado entra no quadro correspondente uma única vez, mesmo se perder as últimas atualizações do selo.

As proporções exibidas na ficha e o dano nascem da mesma definição em `UrielRules`. Ao continuar uma partida, a conjuração pendente e os solos já criados conservam os danos salvos. A luz pessoal acompanha a ocupação da aura e a preparação; cada solo ilumina sua posição original até a dissolução. `UrielLighting` respeita o orçamento gráfico e reutiliza a luz de exploração do herói na Aventura, preservando a visão do grupo.

`Uriel` compartilha com o urso de Helyna a varredura frontal de `CleaveCharacter`. O corte alterna a direção e resolve um contato básico por vítima. Calor Radiante acompanha o tamanho atual; Ira Celestial captura origem, alcance e danos ao iniciar a preparação. Congelamento ou morte interrompem a preparação. Cada Solo Consagrado permanece independente até seu último pulso, mesmo após a morte do autor. O encerramento da rodada desfaz todas as áreas. `UrielRules` concentra cálculos e validação; `UrielEffects` apresenta a mesma fase na simulação e nas réplicas.

## Fixes

### Luna

O rig próprio compartilha rosto, cabelo e anatomia entre as posturas. A Sacerdotisa fornece o retrato. A arma guia as poses e o instante de impacto segue o contrato independente de animação.

A posição confirmada escolhe a Guerreira de lâminas, a Caçadora passiva ou a Sacerdotisa de cajado. O Eclipse protege a conjuradora e atinge o setor frontal; a Bênção cura e protege o aliado mais ferido em proporção. A Aljava captura o poder no ataque e acompanha cada flecha até o contato.

O Eclipse e a Bênção aguardam o fim do ataque básico. Dano, cura e escudo são aplicados ao iniciar a conjuração. Luna pode continuar se deslocando e virar mantendo o quadro atual e a execução única do clipe. A caminhada visual e o próximo ataque aguardam o fim do clipe.

A espera de cada flecha da Aljava começa no instante do ataque pelo relógio de combate, inclusive em salvas sobrepostas. A Aventura salva só a espera restante. Se uma Luna ausente perder o alvo porque ele saiu do andar, o salvamento descarta o disparo básico e preserva a flecha arcana sem alvo para redirecionamento na retomada.

O ataque básico da Guerreira é físico. O corte do Eclipse causa dano Holy baseado em AD e concede um escudo próprio baseado em AP. `LunaEclipseShield` registra somente o ganho efetivo de cada conjuração e usa o relógio de combate. A absorção consome primeiro as parcelas com vencimento mais próximo. Ao expirar, cada parcela perde apenas o saldo restante por `loseShield`. A Bênção continua sem prazo. `LunaProtection` mantém uma esfera por destinatário enquanto houver proteção lunar; o fim da animação não determina a duração do escudo.

Na Aventura, Edno consome a Égide antes da Bênção. `CreatureCombat` informa em `shield-absorbed` o total absorvido e o que restou após a camada prioritária. A esfera lunar e o checkpoint refletem apenas o desconto dessa segunda parcela na Bênção.

### Abel

O Flagelante é um combatente Holy e Deatheater de alcance corpo a corpo. Martírio lê vida perdida e amplifica AD e AP depois dos modificadores. Renúncia encaminha a cura integral ao escudo e Proteção Divina calcula cada concessão com o AP daquele instante. Penitência preserva a vida mínima e consagra o mangual. Absolvição substitui o básico, compartilha a rolagem na área e reserva o contato para o alvo principal. O brilho acompanha a pose e a vida real.

Quando a mana completa durante um ataque, Abel termina o golpe e a recuperação. Se puder conjurar, `startAttack()` dá prioridade a Penitência antes do próximo básico. O ciclo normal de mana executa a habilidade no mesmo quadro da decisão. Na Aventura, o controlador do herói ou companheiro também precisa autorizar a conjuração.

### Silvano

`Silvano` é um druida Feral de ataque físico à distância. Cada cópia possui seu próprio `WildBond`. O Chamado renova a fúria das sobreviventes; a morte do mestre ativa Luto até o fim do combate. As fontes coexistem e uma nova morte não duplica o Luto.

A Patada Brutal do Urso Guardião usa a geometria compartilhada de `CleaveCharacter`, com consumo de raiva e dano de habilidade próprios.

`OmenRaven` regenera energia proporcionalmente à sua velocidade de ataque efetiva em relação à base. A velocidade efetiva já inclui as fúrias; o ganho de energia não as multiplica novamente. A barra cheia só inicia um novo rasante em órbita e com alvo válido. A velocidade de ataque não encurta a exposição.

O corvo mantém a presa enquanto ela estiver válida. Se ela morrer antes do impacto, inclusive por reação ao último deslocamento, o mesmo rasante segue para o menor percentual de vida entre os inimigos alcançáveis. Sem substituta, o corvo recupera a carga e cumpre a recuperação e a subida. Perder temporariamente a mira sobre uma presa viva não restitui energia. Um abate pelo próprio rasante conclui o ataque.

### Neryssa — Maré da Vida

`Neryssa` alterna ataques e libera uma `LifeTide` por lançamento. `lifeTideImpactCount` compara AP efetivo à base do nível, também disponível em `CharacterSheet`. O total fica fixo; cada chegada recalcula potência, dano ou proteção. O alvo válido permanece durante o voo. A troca por invalidação mantém o lado e o impacto pendente. Morte posterior e congelamento permitem continuar; descarte da rodada ou destruição da dona encerra a corrente.

### Filomena

A Catedral mantém o vínculo até em duelo. A seda ambiental se fixa ao piso na conjuração e usa a duração restante para abrir e dissolver. O perfil gráfico regula os detalhes. Apenas os vínculos entre vítimas distintas transmitem dano. Se o impacto eliminar todo o grupo, o efeito de abertura controla o descarte da trama. Quando o último abate encerra a rodada da Torre imediatamente, só a abertura no piso continua em `idle`, até terminar, iniciar outra rodada ou encerrar a cena.

Evolução Adaptativa usa o melhor dado de Destiny por lançamento físico e premia abates próprios. A transformação troca a textura no quadro corrente e recompõe contribuições sobre o perfil permanente. Tear da Perdição passa de projétil a área e rede. Cada impacto original distribui veneno entre sobreviventes distintos, inclusive quando a vítima original morre. A morte da autora encerra os fios; a rodada ou o desengajamento individual remove a evolução.

### Kirido

O Espadachim Negro combina Swift e Destiny. Instinto de Combate tenta esquivar de cada básico individual antes de qualquer contato e, se falhar, apara seu dano principal. Empunhadura Dupla desembainha Aurora, suspende o ganho de mana e acrescenta um golpe físico independente contra a vítima de Eclipse. Morte, fim de combate e expiração encerram a postura. Congelamento interrompe a sequência.

### Serginho e a Guarda Real

A Assimilação mantém a mana zerada até o término da forma, inclusive após o clipe de conjuração e durante recálculos de atributos. O ganho recusado é descartado. A regeneração volta no quadro seguinte, respeitando os bloqueios externos e a duração original dos itens.

Com a mana cheia, Serginho termina o golpe atual e prioriza a Assimilação antes de iniciar outro. Sua própria sombra sempre contribui, inclusive quando ele luta sozinho. Cada integrante viva da Guarda e cada candidata viva em campo acrescentam seus atributos no início da conjuração. A ficha distingue a contribuição própria das unidades suspensas.

Serginho é um duelista corpo a corpo de Destiny e Deatheater. `ShadowArmy` trata cada eliminação elegível pelo próprio herói ou por uma de suas sombras. A melhor rolagem define a qualidade. Chefes exigem o resultado máximo e usam o perfil normal da espécie. `ShadowAssimilation` suspende as sombras vivas e controla os bônus, o saldo do escudo e o retorno pelo relógio de combate.
