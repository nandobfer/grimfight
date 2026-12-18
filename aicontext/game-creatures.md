# Game Creatures

## Features

### Antonio
Antonio é um personagem jogável registrado como `antonio`, um bruiser corpo a corpo ligado às identidades de veneno e feral. Ele usa spritesheet SVG e portrait WebP próprios.

Passiva: cada ataque básico injeta ovos de formiga no alvo atingido. Acertos críticos injetam mais ovos, de acordo com o multiplicador de crítico arredondado para baixo. Os ovos persistem no alvo até serem consumidos, até o alvo morrer ou ser destruído, até Antonio resetar stats ou até Antonio ser destruído. Enquanto existirem, Antonio desenha com `Graphics` ovos verdes grudados em cada alvo afetado.

Ativa: Antonio morde o alvo, injetando sempre um ovo extra antes de chocar a ninhada. A mordida consome todos os ovos do alvo, cura Antonio por ovo consumido de forma proporcional à própria vida máxima e invoca formiguinhas gráficas equivalentes ao número de ovos. Cada formiguinha dura poucos segundos, persegue o alvo e causa dano de veneno híbrido continuamente enquanto viva.

As formiguinhas são desenhadas com `Phaser.GameObjects.Graphics`, atualizadas por Antonio em um único laço por frame e limpas ao expirar, quando o alvo morre ou é destruído, quando a rodada sai de combate, quando Antonio reseta stats ou é destruído. O dano de veneno das formiguinhas é creditado a Antonio, integrando com as traits acionadas por dano causado. As fórmulas puras de ovos por acerto, dano por tick das formiguinhas e cura por ovo ficam em `src/game/creature/classes/AntonioAnts.ts` para permitir testes sem carregar Phaser.

### Archer
Archer é um personagem jogável registrado como `laherce`. Ele mantém ataque básico à distância usando `Arrow` e sua habilidade dispara uma rajada em cone na direção do alvo atual ou da direção em que está virado.

A habilidade cria projéteis independentes, configura o dano no `onHit` de cada flecha e usa o cálculo padrão de dano do `Creature`. A regra deve permanecer na classe do personagem e nos projéteis, sem mover a lógica de combate para UI.

### Arthas
Arthas é um personagem jogável registrado como `arthas`, ligado às identidades de nobreza, gelo e morte. Ele possui lifesteal passivo e uma sequência de conjurações de `Frost Strike` que alterna entre golpe no alvo, golpe em área frontal e pilares de gelo em inimigos.

A classe mantém um contador de casts para avançar a sequência e reseta esse estado em `refreshStats`. O efeito visual de luz (`FollowingLight`) acompanha o personagem durante o ciclo de vida dentro do orçamento de luzes do preset gráfico, é readquirido ao trocar de preset e remove listener, tween e luz quando o personagem é destruído.

### Banguela
Banguela é um personagem jogável registrado como `banguela`. Ele usa `Fireball` no ataque básico à distância e sua habilidade cria orbes de fogo temporários que disparam contra o alvo atual após um atraso.

Cada fireball da habilidade define seu próprio `onHit`, aplica dano de fogo via cálculo padrão de dano e destrói o projétil ao acertar. Os orbes entram no grupo de FX por rodada para limpeza junto ao combate.

Cada orbe preparado tem um `Lifetime` próprio (`src/game/tools/Lifetime.ts`) que reúne o sprite do orbe com sua luz, o tween de rotação, o fireball ainda oculto e o timer de disparo. No momento do disparo, `resolveBanguelaOrbTarget` (`BanguelaOrbs.ts`, sem Phaser) exige Banguela ativo e alvo atual ativo: sem isso o orbe é liberado inteiro sem disparar. Com alvo válido, o fireball sai do `Lifetime` e passa a seguir o ciclo de `Projectile`, enquanto orbe, rotação e timer são liberados. A morte ou destruição de Banguela e qualquer mudança de estado da rodada (vitória, derrota, volta a `idle`) também liberam os orbes ainda não disparados; fireballs já disparados seguem normalmente.

O visual do Banguela é o atlas exportado do rig de criaturas, com o visual LPC antigo disponível pela reversão do menu de debug. No atlas ele é um dragãozinho sempre voando: paira no repouso, voa ao se deslocar e ataca e canaliza no ar, com a sombra no chão sob ele. Com o atlas ele alterna, por unidade e sem usar o gerador aleatório do jogo, entre os dois ataques padrão (uma cuspida rápida de bola de fogo e uma cuspida mais forte depois de bater as asas); com a folha LPC ele volta a tocar o ataque único e o canal do contrato de conjurador compartilhado com Megumin e Jadis (`LpcSpellcasterLayout`). Nos dois visuais o ataque dura o mesmo tempo, acerta no mesmo momento da animação e o `Fireball` sai da posição do Banguela.

### Barbarian
Barbarian é um personagem jogável registrado como `grok`. Ele não usa mana para conjurar e opera com uma passiva de berserker que escala velocidade e attack speed conforme sua vida muda.

`refreshStats` guarda os valores base usados pela passiva e `update` recalcula os atributos enquanto o personagem está ativo. O efeito visual de tint indica o estado de vida conforme a regra atual da classe.

Visual: Grok usa o atlas exportado do rig (`characters/grok-rig.{png,json}`, portrait `grok-rig.webp`), registrado por `rigAtlasVisualOrDefault("grok")`; a folha LPC `characters/grok.png` e o retrato `portraits/grok.webp` continuam para a reversão pelo menu de debug ou pela remoção da entrada em `RIG_ATLAS_MIGRATIONS`. A classe não muda com o visual: a escolha entre as duas variantes de ataque continua a herdada (o mesmo sorteio com os dois visuais) e o tint do Berserker é aplicado ao sprite do atlas como era ao da folha LPC.

### Chichi
Chichi é um personagem jogável registrado como `chichi`. Sua habilidade cria um clone temporário que herda estado de combate do mestre, é adicionado aos minions do time e muda o comportamento de ataque conforme a posição inicial do personagem.

Na posição frontal, o clone atua como tanque e pode receber cura dos ataques do mestre. Na posição do meio, o clone avança para um inimigo distante e viabiliza disparos de `WindRazor`. Na posição traseira, o clone canaliza cura no aliado de menor vida com `SoothingMist` e `Hot`.

`destroyClone` remove o clone, limpa beams/status de cura, destrava mana do mestre e restaura o ataque padrão. Qualquer FX ou status criado pela habilidade deve ser limpo quando o clone termina.

### Clover
Clover é um personagem jogável registrado como `clover`, ligado às identidades de atacante e feitiçaria. Ele atua como lutador corpo a corpo híbrido, usando ataques físicos e uma habilidade de corte sombrio que escala com o dano de ataque atual.

Ao conjurar `Dark Cleave`, Clover mantém o alvo atual ou retargeta pelo fluxo padrão e lança um projétil em linha reta com pequena variação aleatória limitada pela área de acerto do alvo. O visual de lâmina em meia-lua é gerado com `Graphics` no preload e reutilizado como textura compartilhada. O projétil atravessa inimigos e minions, causando dano sombrio uma única vez por inimigo, e continua após a morte do alvo original. O estado de conjuração termina com a animação de Clover, independentemente do tempo de voo.

`DarkCleave` estende `Projectile` e verifica a área percorrida entre frames, encerrando na primeira parede e impedindo dano além dela. O projétil limpa timers, colliders e listeners ao bater em parede, mudar de rodada, Clover morrer ou ser destruído, ou ocorrer shutdown da cena. Um timer de segurança limpa disparos que escapem da arena. A fórmula pura de dano e helpers de geometria ficam em `src/game/creature/classes/CloverDarkCleave.ts` para permitir testes sem carregar Phaser.

O visual de Clover é o atlas exportado do rig de criaturas, com reversão pelo menu de debug para `clover.svg`. Com qualquer um dos dois visuais, ele alterna as duas animações de ataque por unidade (`AttackVariant`), sem sortear pelo gerador de gameplay, que também sorteia o loot. A conjuração toca o clipe de casting pelo nome com taxa própria e sem repetição, então dura na tela o mesmo nos dois visuais (mesma contagem de quadros). O `Dark Cleave` sai do mesmo ponto do peito nos dois visuais.

### Dracula
Dracula é um personagem jogável registrado como `dracula`. Ele possui lifesteal passivo, observa a morte do alvo atual e ganha benefício de sustain/ofensivo quando esse alvo morre.

A habilidade ativa troca o alvo para um inimigo de menor vida e modifica temporariamente o próximo ataque para aplicar dano sombrio adicional. Observers de morte são removidos em `refreshStats`, ao trocar de alvo ou quando o personagem é destruído.

### Dranho
Dranho é um personagem jogável registrado como `dranho`, ligado às identidades de arcano e cleric. Ele não usa ataques básicos, mana ou o evento `cast`; em vez disso, permanece canalizando enquanto houver um alvo válido em alcance.

A canalização causa dano periódico no alvo atual usando uma contribuição do AP do próprio Dranho e uma contribuição agregada do AP dos aliados ativos do time principal, sem contar Dranho e sem incluir summons/minions. O efeito visual é desenhado com `Graphics` persistente como energia roxa fluindo desses aliados válidos até Dranho, energia convergindo nele e feixes em arco até o alvo, e deve limpar o gráfico ao perder alvo, sair de combate, resetar stats ou destruir o personagem.

O visual usa dois `Graphics`: o feixe, redesenhado a cada quadro e sempre terminando no alvo atual do canal, e a decoração (halo, partículas em órbita e fluxo de AP dos aliados), redesenhada no intervalo do preset gráfico. A quantidade de fios, camadas, segmentos e detalhes vem de `planDranhoChannelFx` (`DranhoChannelFx.ts`, sem Phaser) e do preset ativo; a lista de aliados da decoração fica em cache e é reconstruída em intervalo fixo, e os pontos das curvas são escritos num buffer reutilizado. O preset não altera cadência, dano nem regras de alvo, que continuam só em `DranhoChannel.ts`; o dano usa a média de AP dos aliados, que não depende da ordenação.

A cadência e a identidade do alvo ficam em `DranhoChannelController` (`DranhoChannel.ts`, sem Phaser). Os pulsos do canal não são ataques básicos e não ativam os espinhos do Bramble Vest. O dano de cada tick pode mudar o mundo no meio do quadro (divisão de Slime, Night Edge, morte do alvo com fim de rodada), então o controlador revalida depois do tick que o alvo continua ativo, alvejável e ainda é o alvo atual, e que Dranho continua vivo; se algo falhar, devolve `lost`. Nesse caso Dranho encerra o canal (gráfico, travas e cadência) sem desenhar o raio e, se ainda estiver vivo em combate, procura outro inimigo no mesmo quadro. Se o alvo for invalidado entre quadros por outra fonte (por exemplo o golpe de um aliado ativando Night Edge), `Dranho.update` encerra o canal antes de delegar a busca de alvo, porque `Creature.update` chama `newTarget()` direto quando o alvo some; ao voltar ao mesmo inimigo, a cadência recomeça do zero. Trocar de alvo reinicia a cadência, sem dano residual. `cleanupChannel` só devolve as travas de ataque e movimento quando foi o próprio canal que as pegou, e `die()` encerra o canal antes da morte, porque criaturas inativas não recebem mais `update`.

### Helyna
Helyna é uma personagem jogável registrada como `helyna`, ligada ao druidismo. Ela usa a habilidade `Druidism` para alternar entre forma humana, urso ou gato conforme a posição inicial.

Na posição traseira, Helyna não se transforma. Ela mantém ataque à distância e conjura curas em sequência, priorizando aliados feridos diferentes quando possível. Cada cura combina `Regrowth`, uma cura imediata, e `Rejuvenation`, um `Hot` no mesmo alvo.

Na posição frontal, Helyna assume temporariamente a forma de urso. A transformação aumenta seus atributos defensivos e ofensivos, preserva a proporção de vida ao entrar e sair da forma, troca mana por rage e aplica `Regrowth` com `Rejuvenation` em si mesma após ganhar a vida máxima da forma. Em forma de urso, o ataque básico é substituído por um cleave físico em área usando o envelope visual do corte de Fandral sem efeitos elementais adicionais. Quando ferida e com rage suficiente, ela usa `Regeneração Frenética` para aplicar um `Hot` em si mesma.

Na posição central, Helyna assume temporariamente a forma de gato. A transformação preserva a proporção de vida ao entrar e sair da forma, troca mana por energy, salta para perto do alvo sem causar dano inicial e usa `Rake` apenas quando está corpo a corpo. `Rake` consome energy, respeita cooldown próprio, desenha uma mordida com `Graphics` e aplica um `Dot` físico severo.

`refreshStats` retorna Helyna para a forma humana, remove timers de transformação, restaura caches de atributos, reseta recursos temporários e garante que a barra volte para mana. O nome de textura/animação deve refletir a forma ativa.

### Frank
Frank é um personagem jogável registrado como `frank`. Ele não usa mana para conjurar e possui uma passiva que conta ataques para periodicamente drenar vida do alvo.

Quando o ataque configurado da sequência é alcançado, `drainLife` aplica dano venenoso calculado pela regra atual e cura Frank com base no resultado. `refreshStats` reseta o contador para evitar acúmulo indevido entre rounds.

### Fandral
Fandral é um personagem jogável registrado como `fandral`, ligado a fogo, druidismo e assassinato. Ele permanece em forma felina, emite uma luz fraca e constante de fogo (`FollowingLight`, dentro do orçamento de luzes do preset gráfico), e usa uma habilidade de corte flamejante em área fixa ao redor do alvo atual.

A habilidade calcula uma linha curta de células centrada no alvo e perpendicular à direção de Fandral, então usa uma margem expandida ao redor dessa faixa para desenhar o efeito. O dano usa o envelope completo do visual animado e interseção com o corpo do inimigo, para que inimigos visualmente sobrepostos pelo corte também sejam afetados. O visual aparece diretamente nessa área como marcas de garra feitas com `Graphics`, sem projétil saindo do personagem. Inimigos na área recebem dano direto de fogo e um `Dot` de burning com fonte separada para damage chart. O FX deve limpar tween, gráfico e listener de estado ao terminar ou ao mudar a rodada.

Se o alvo atual de Fandral ficar inválido no momento do cast, ele tenta retargetar para outro inimigo ativo. Quando o novo alvo está fora de alcance, Fandral salta para perto dele com tween e então executa o corte normalmente. Se não houver nenhum alvo válido, o cast aborta sem emitir gatilhos de cast nem reembolsar mana cheia, evitando reentrância de traits e saltos repetidos.

O visual de Fandral é o atlas do rig quadrúpede de criaturas (`docs/creature-rig.md`, "Fandral on the quadruped rig"). Ele é o felino negro do Druida das Chamas, no mesmo rig, na mesma biblioteca de poses e na mesma anatomia da onça da Helyna: pelagem negra da folha SVG com brilho azulado no dorso, runa de brasa no flanco, olhos de fogo, garras em brasa, e chamas na crista, na juba, nas orelhas, na ponta da cauda e nas quatro patas. As chamas são animadas: cada uma tem três fases e cada quadro de cada animação acende uma fase diferente da anterior, então elas tremulam também parado. Os ataques, a caminhada e o casting mantêm a contagem de quadros e o quadro de impacto da folha SVG; o repouso mantém a duração do loop em mais quadros: patada de garras de fogo no primeiro ataque, mordida de fogo no segundo e rugido com anel de fogo no casting. O portrait sai do mesmo rig (`portraits/fandral-rig.webp`). A silhueta é nova de propósito (felino grande em pé no lugar do gato sentado): o gato de `fandral.svg` continua em `public/` para a prévia lado a lado e para a reversão. O interruptor "visual anterior" do menu de debug volta sprite e portrait para `fandral.svg` e `portraits/fandral.webp`. Remover a entrada de `RIG_ATLAS_MIGRATIONS` faz o registro voltar para a folha SVG sem outra edição. O Flame Slash e seu FX não dependem do visual.

### Freud
Freud é um personagem jogável registrado como `freud`. Ele não usa mana para conjurar e possui duas passivas: uma de retarget corpo a corpo quando inimigos entram em alcance adjacente, e outra de dano sombrio adicional em críticos.

Ao entrar em combate, Freud observa movimento dos inimigos para tentar retarget imediato. Ao sair de combate, fazer refresh ou destruir o personagem, remove todos os observers registrados. Em críticos, `SoulKnife` aplica o dano normal e, se o alvo continuar ativo, aplica dano sombrio adicional e concede escudo baseado no dano efetivamente causado.

Visual: Freud usa o atlas do rig de criaturas (`characters/freud-rig`, portrait `freud-rig.webp`). O visual LPC anterior continua disponível pelo menu de debug e pela remoção da entrada em `RIG_ATLAS_MIGRATIONS`: a classe só sobrescreve o getter `legacyAttackSheet` (`FREUD_ATTACK_SHEET`, com uma linha por ataque em `rows`), e `Character` extrai as duas variantes de ataque das linhas próprias da folha de ataque grande, com o impacto de cada linha e a troca de origem e corpo Arcade. Nos dois visuais a variante de ataque alterna por unidade, sem consumir o gerador de gameplay, e o `SoulKnife` nasce na posição de Freud no quadro de impacto. No atlas, Freud fica de mãos vazias: os dois ataques conjuram a adaga psíquica na mão e a soltam no quadro de impacto, sem arma nem rastro de corte.

### Lalatina
Lalatina é uma personagem jogável registrada como `lalatina`. Ela arremessa `HolyShield` no alvo atual e aplica um voto adicional conforme sua posição inicial.

Na posição frontal, concede escudo a aliados próximos. Na posição do meio, configura o escudo para critar e aplicar burn. Na posição traseira, cura o aliado de menor vida. Sua passiva aplica uma aura de time por posição e substitui a aura anterior quando a posição muda. O voto segue a fileira da aura ativa, para que voto e aura nunca divirjam.

A posição considerada é a casa confirmada no tabuleiro (`boardX`/`boardY`), nunca o deslocamento durante o combate. `onPlacementChange` delega ao `PaladinAuraController`, cuja sincronização é idempotente: só recria a aura quando a fileira confirmada muda ou quando a aura não está registrada no time atual, e não troca a aura durante o combate. A sincronização é disparada em todos os pontos em que Lalatina entra no time ou muda de casa: `CreatureGroup.add`, o posicionamento automático de `PlayerTeam.add`, `PlayerTeam.deleteFuckedUpCharacter`/`placeInOpenCell`, o `dragend` do personagem arrastado e a troca indireta em `Grid.snapCharacter`. Os reposicionamentos usam `relocateBoardUnit` (`src/game/tools/boardRelocation.ts`): atualiza a casa, reseta, sincroniza a posição e, na troca do `Grid`, recalcula os atributos da unidade deslocada, porque o reset restaura os valores base e nada mais a recalcula depois (sem isso, um aliado trocado na mesma fileira perderia o bônus da aura). Nos caminhos do `PlayerTeam`, o recálculo fica com o reset do time logo em seguida. `refreshStats` não sincroniza a aura.

Na ativação, a aura antiga é removida (FX e registro no time), a aura da fileira é criada, adicionada ao time e os stats do grupo são atualizados; o anúncio do FX é agendado para o próximo tick, quando o time já foi montado e posicionado. Ao destruir Lalatina, a aura ativa é removida do time, o anúncio pendente é cancelado, seus FX são encerrados e os aliados restantes recalculam stats para perder o bônus, exceto durante a hidratação do save ou com a cena inativa.

### Lizwan
Lizwan é um personagem jogável registrado como `lizwan`. Ele aplica veneno a cada ataque e usa mana para catalisar venenos ativos no alvo atual.

`landAttack` preserva o ataque base, cria feedback visual de veneno e aplica um `Dot` do tipo poison no alvo atual. O status carrega usuário, alvo e nome da habilidade para integração com damage chart e cleanup do sistema de status.

Ao conjurar, Lizwan soma o dano bruto restante dos `Dot` poison ativos no alvo atual e aplica uma parcela desse potencial como dano poison imediato creditado a uma fonte separada da passiva no damage chart. Se o alvo estiver inválido ou não houver veneno restante, o cast aborta sem emitir gatilhos de conjuração.

### Lucio
Lucio é um personagem jogável registrado como `lucio`, ligado a veneno e morte. Ele atua como caster venenoso de ataques lentos: ataques básicos não causam dano instantâneo padrão, mas lançam uma bolha venenosa lenta contra o alvo atual.

A colisão da bolha básica emite `basic-attack-taken` sem dano direto, ativando os espinhos do Bramble Vest no contato. As bolhas de `Poison Nova` e os pulsos de veneno de ambas as origens não emitem essa reação.

Cada bolha venenosa é um projétil desenhado com `Graphics`, usando um hitbox físico mínimo, luz própria e rastro pegajoso temporário. Ao colidir com um inimigo, a bolha aplica um `Dot` poison que escala com AP de Lucio e credita o dano no damage chart como fonte de ataque básico. Ao colidir com parede ou terminar seu ciclo, limpa gráficos, rastro, listener de update, luz, tween e colliders pelo fluxo de `Projectile`.

Ao conjurar `Poison Nova`, Lucio dispara bolhas venenosas simultâneas ao redor de si. As bolhas da habilidade usam a mesma regra de dano das bolhas de ataque básico, mas creditam o `Dot` no damage chart como fonte da habilidade para manter a leitura separada.

### Nala
Nala é uma personagem jogável registrada como `nala`, ligada a veneno e ataque. Ela usa ataque básico à distância com `Arrow` e participa das traits `Poisoner` e `Attacker`.

Ao conjurar `Serpent Volley`, Nala cria cobras venenosas desenhadas com `Graphics` e hitboxes próprios. As cobras saem em direções aleatórias, ignoram paredes e colidem apenas com inimigos e minions inimigos. Depois de uma curta janela inicial, cada cobra passa a perseguir sempre o alvo atual de Nala; se ela trocar de alvo, as cobras ajustam o homing para o novo alvo válido. Se não houver alvo válido, o efeito encerra com cleanup.

Ao colidir, cada cobra causa dano venenoso direto e aplica um `Dot` poison. Tanto o impacto quanto o dano ao longo do tempo escalam com AD e AP atuais de Nala para preservar sua identidade híbrida. Cobras, gráficos, hitboxes, overlaps, timers e listeners de update/gamestate limpam ao acertar, expirar, sair de combate, resetar stats ou destruir Nala. As fórmulas puras da habilidade ficam em `src/game/creature/classes/NalaSerpents.ts` para permitir testes sem carregar Phaser.

O visual de Nala vem do atlas do rig de criaturas (`characters/nala.{png,json}`, portrait `portraits/nala-rig.webp`), escrito ao lado do SVG legado, que continua em `public/` com o portrait antigo para a reversão. O menu de debug volta o sprite e o portrait ao SVG; remover a entrada de `RIG_ATLAS_MIGRATIONS` reverte de vez, porque o registro (`rigAtlasVisualOrSvg`) cai no SVG sem lançar erro. A troca de visual não altera saves. Ela alterna os dois tiros do atlas (carregado e inclinado) por unidade (`attackVariantAt`) com qualquer visual, sem consumir o gerador de gameplay; a `Arrow` sai no quadro de impacto do visual ativo e as cobras do Serpent Volley saem da posição dela. A conjuração toca o clipe `casting` uma vez, com a taxa própria da classe: o clipe do atlas mantém a mesma quantidade de quadros da linha do SVG, então a conjuração dura o mesmo nos dois visuais.

### Maricuri
Maricuri é uma personagem jogável registrada como `maricuri`, ligada às traits `Poisoner` e `Sorcerer`. A alquimista usa o atlas do rig e o portrait do repouso frontal. `rigAtlasVisualOrSvg` e `characterPortraitPath` restauram juntos a folha SVG e o retrato originais pelo menu de debug ou na ausência da migração. Os frascos na mão e os brilhos do rig fazem parte da pose: a classe lança o frasco pequeno no impacto do ataque e o grande na entrada da conjuração, inclusive no recast.

Cada ataque lança um frasquinho alquímico desenhado com `Graphics`, seguindo o mesmo mecanismo da habilidade em escala menor: ele voa até um ponto aleatório ao redor do alvo, pulsa por uma janela de telegraph e então detona, liberando uma pequena nuvem de veneno. A nuvem aplica periodicamente novas instâncias de `Dot` poison aos inimigos dentro do raio, creditadas à fonte de ataque básico, e o ataque credita o fluxo de on-hit do dono. O ataque básico não causa dano direto; toda a pressão vem do veneno ao longo do tempo. Cada aplicação empilha uma instância independente de veneno, como em outros personagens de veneno.

Ao conjurar sua habilidade, Maricuri escolhe um inimigo válido aleatório, define um ponto aleatório ao redor dele limitado à arena e arremessa um frasco grande desenhado com `Graphics`, uma versão muito maior do frasco do ataque básico. O frasco voa até o ponto, pulsa por uma janela de telegraph e então detona, liberando uma nuvem de veneno de raio bem maior que permanece por uma duração própria. Enquanto a nuvem existir, ela aplica periodicamente novas instâncias de `Dot` poison aos inimigos dentro do raio, creditadas ao nome da habilidade e empilháveis pela reaplicação. A detonação em si não causa dano direto; toda a pressão vem do veneno ao longo do tempo.

Um recast concedido por trait de feitiçaria usa o mesmo fluxo com um multiplicador de eficácia, gerando um segundo frasco com dano de veneno escalado. Frascos, nuvens, gráficos, listeners de update/gamestate e timers limpam ao detonar, expirar, sair de combate, resetar stats ou destruir Maricuri. As fórmulas puras do frasquinho e da nuvem ficam em `src/game/creature/classes/MaricuriAlchemy.ts` para manter a regra testável sem instanciar Phaser.

### Mage
Mage é uma personagem jogável registrada como `megumin`. Ela usa `Fireball` no ataque básico e sua habilidade causa explosão de fogo no alvo atual.

`castAbility` calcula dano pelo fluxo padrão do `Creature`, aplica dano fire ao alvo e cria `Explosion` para afetar inimigos adjacentes conforme a implementação do FX/sistema. `refreshStats` inicializa mana conforme a regra atual da personagem. A escolha da animação de ataque vem de `LpcSpellcasterCharacter`, compartilhada com Melo.

### Knight
Knight é um personagem jogável registrado como `maximus`. Sua habilidade cria um escudo mágico em si mesmo e trava mana enquanto o escudo existir.

`castAbility` cria `MagicShieldFx`, chama `gainShield` com a fórmula atual da classe e registra listener de `shield-broken` para destravar mana. O teste desse contrato deve focar no estado de mana e no registro do listener, não no valor do escudo.

### Melo
Melo é um personagem jogável registrado como `melo`. Ele usa `Holybolt` no ataque básico e sua habilidade cura aliados priorizando os que têm menor proporção de vida.

`castAbility` ordena aliados pela fração de vida, cura os alvos selecionados com o cálculo padrão e cria `HolyHeal` na posição de cada aliado curado para feedback visual. `refreshStats` inicializa mana conforme a regra atual do personagem. Estende `LpcSpellcasterCharacter`: com a folha LPC toca o único ataque da linha de spellcast; com o atlas do rig alterna as duas variantes de ataque sem consumir o gerador aleatório de gameplay.

### Melisandre
Melisandre é uma personagem jogável registrada como `melisandre`, ligada às identidades de suporte, cleric e incendiary. Ela usa `Fireball` no ataque básico à distância e começa o combate com mana inicial pelo fluxo padrão de ganho de mana.

Sua habilidade escolhe aliados ativos priorizando menor proporção de vida e resolve empates por ordem aleatorizada. Os aliados afetados recebem um status temporário de fortalecimento flamejante que aumenta a cadência de ataques e faz ataques causarem dano adicional de fogo atribuído à Melisandre. O status também controla o visual de aura flamejante em `Graphics` e limpa bônus, listeners e desenho ao expirar, quando o alvo sai de combate ou quando a rodada termina.

### Jacrost
Jacrost é um personagem jogável registrado como `jacrost`, ligado às identidades de suporte, neve e controle. Ele usa `Snowball` no ataque básico à distância e participa das traits `Cleric` e `Winter`.

Sua habilidade `Geada Protetora` cria uma rajada visual de névoa, neve e vento atravessando o board. No meio da animação, aliados ativos recebem escudo calculado pelo fluxo padrão de dano do caster para preservar AP atual, variação e crítico, enquanto inimigos ativos recebem `Freeze` temporário. O FX deve limpar graphic, tween e listeners ao completar, ao ser interrompido por mudança de estado ou quando Jacrost deixa o combate.

O visual de Jacrost vem do atlas do rig de criaturas, escrito ao lado do SVG legado, que continua em `public/` com o portrait antigo para a reversão. O menu de debug volta o sprite e o portrait ao SVG; remover a entrada de `RIG_ATLAS_MIGRATIONS` reverte de vez, porque o registro cai no SVG sem lançar erro. A troca de visual não altera saves. Ele alterna os dois ataques padrão do atlas por unidade (`attackVariantAt`) com qualquer visual, sem consumir o gerador de gameplay; a `Snowball` sai no quadro de impacto que o visual ativo declara.

### Rogue
Rogue é um personagem jogável registrado como `mordred`. Sua habilidade remove temporariamente o personagem da lista de alvos inimigos, escolhe o inimigo mais distante, teleporta para uma posição em torno dele e aplica dano normal imediato.

A habilidade cria fumaça de teleporte antes e depois do deslocamento, agenda cleanup das partículas e sempre libera o estado de casting ao final.

### Necromancer
Necromancer é um personagem jogável registrado como `zairon`. Ele usa ataque básico sombrio à distância e sua habilidade invoca um esqueleto aliado via `Summon`.

Zairon usa um atlas e um portrait gerados do mesmo rig; a reversão no menu de debug recupera o sprite LPC e o retrato anterior. Os dois visuais usam as variantes padrão de ataque: no atlas, o impacto vem dos metadados do clipe; no LPC, das animações padrão da criatura.

O summon recebe atributos derivados do estado atual do necromancer e é integrado ao time como minion. Se houver trait `Deatheater` ativa, a trait é aplicada ao esqueleto recém-invocado. A função de mapeamento de escala deve retornar valores finitos para entradas válidas.

### Reno
Reno é um personagem jogável registrado como `reno`. Ele não usa mana para conjurar, mantém attack speed travado e converte bônus de attack speed em attack damage.

`scaleAdFromAs` recalcula o dano convertido a partir do attack speed atual, `update` detecta mudanças nesse atributo e `refreshStats` reseta a conversão e o contador de ataques. Periodicamente, seu ataque transforma o projétil em um disparo especial com dano frio adicional.

O visual do Reno usa o atlas do rig de criaturas. O atlas `characters/reno-rig.{png,json}` substitui a folha LPC `reno.png`, e o portrait `portraits/reno-rig.webp` sai do mesmo rig. A folha e o portrait antigos continuam no projeto para a comparação e para voltar ao visual antigo. A identidade segue as linhas de caminhada e estocada da folha: cabelo prateado espetado, regata branco-azulada, luvas de gelo. Ele carrega um arco longo de gelo, quase da altura dele, em todas as ações e direções e no portrait (o idle da folha antiga já mostrava um arco). Na folha antiga, a classe toca um único soco (`attacking`, contrato em `LegacyClassAttacks.ts`). Com o atlas, ela alterna os dois ataques padrão, ambos tiros com o arco: um tiro carregado e um tiro rápido inclinado que lança uma rajada de estilhaços. A alternância é por ataque e não usa o sorteio de jogo, então trocar o visual não muda a sequência de sorteios da run. Os dois soltam a flecha no mesmo momento do soco antigo, e o projétil do Frozen Fingers sai do ponto de soltura do arco (`RenoBowShot.ts`). Na folha antiga, sem arco, ele sai da origem do sprite, como antes. O portrait sai da primeira pose de idle na vista de frente. A ação `casting` existe no atlas (halo de gelo), embora a classe não conjure (ver `creature-visual-assets.md`).

### Rokmora
Rokmora é um personagem jogável registrado como `rokmora`, com os traits `Druid` e `Colossi`. Ele usa os atributos base de Lalatina para vida, ataque, velocidade e cadência, mas não usa mana para conjurar e opera como personagem de habilidade passiva.

Enquanto está ativa, Rokmora navega em ciclo pelas constelações `archer`, `dragon` e `chalice`, inclusive durante `idle`; `refreshStats` sempre retorna o ciclo para `archer`. A constelação do Arqueiro adiciona uma estrela temporária ao fim da própria constelação e, depois de um pequeno atraso configurável, essa estrela se desprende, avança brilhando contra o alvo atual capturado no ataque e causa dano radiante ao colidir. A constelação do Dragão concede escudo ao receber dano, calculado a partir do dano pré-mitigação e da armadura atual de Rokmora. A constelação da Taça pulsa periodicamente durante combate, distribuindo cura entre todos os aliados feridos, incluindo ele próprio.

O FX visual da constelação acompanha Rokmora em `update`, interpola a cor entre uma constelação e outra e inverte o sentido da órbita a cada mudança. As estrelas temporárias do Arqueiro reutilizam o mesmo desenho das estrelas da constelação enquanto orbitam e também quando se tornam projéteis. Os tweens de órbita, pulso e transição devem ser removidos junto com o personagem, e os timers/tweens/colliders/lights das estrelas temporárias devem ser limpos quando o FX ou o projétil termina.

As fórmulas puras da passiva ficam em `src/game/creature/classes/RokmoraConstellations.ts` para manter a regra testável sem instanciar Phaser. O ciclo avança em tempo de combate por `stepRokmoraConstellations`, que divide o quadro nas fronteiras das constelações: cada uma recebe só a parte do quadro que lhe pertence, então trocas e pulsos da Taça não dependem do tamanho do quadro nem da velocidade. Um pulso da Taça que coincide com o fim dela não é entregue (a troca vence), de modo que a Taça pulsa a cada período completo estritamente dentro da sua duração.

### Robilton
Robilton é um personagem jogável registrado como `robilton`, ligado às identidades de arqueiro arcano e atacante veloz. Ele usa ataque básico à distância com projétil desenhado em `Graphics`, participa das traits `Arcanist` e `Swift`.

O visual de Robilton vem do atlas do rig de criaturas (`characters/robilton.{png,json}`), escrito ao lado do SVG legado, que continua em `public/` com o portrait antigo para a reversão. O menu de debug volta o sprite e o portrait ao SVG; remover a entrada de `RIG_ATLAS_MIGRATIONS` reverte de vez, porque o registro (`rigAtlasVisualOrSvg`) cai no SVG sem lançar erro. A troca de visual não altera saves. Ele alterna os dois ataques padrão por unidade (`attackVariantAt`) com qualquer visual, sem consumir o gerador de gameplay; a flecha de gravidade sai da posição dele no quadro de impacto do ataque escolhido. A canalização da Estrela de Nêutrons toca explicitamente o clipe `casting` na direção atual, em laço, com a taxa calculada pela quantidade de quadros do clipe que está tocando (`robiltonCastingFrameRate`), de modo que um laço dure a canalização inteira com o atlas ou com o SVG.

Cada ataque aplica um Orbe de Gravidade ao alvo atingido. Os orbes não possuem limite máximo de stacks e são renderizados por um `Graphics` persistente como esferas roxas orbitando cada inimigo afetado. O estado dos orbes é limpo quando o alvo morre ou é destruído, quando Robilton reseta, quando a rodada sai de combate ou quando Robilton é destruído.

A habilidade `Estrela de Nêutrons` canaliza uma estrela roxa crescente por uma janela que diminui conforme a velocidade de ataque atual de Robilton. Ao fim da conjuração, se o alvo original não estiver mais válido, Robilton retargeta antes de disparar. A estrela é lançada como projétil gráfico com rastro, explode ao colidir, causa dano sombrio em área, detona apenas os Orbes de Gravidade dos inimigos atingidos pela explosão e cria um buraco negro temporário centrado no impacto. O buraco negro puxa todos os inimigos ativos do tabuleiro em direção ao centro com força total, sem tratamento especial para monstros grandes ou bosses.

Todos os efeitos de Robilton são desenhados com `Phaser.GameObjects.Graphics`. Projéteis, hitboxes, tweens, timers e listeners de update/gamestate devem limpar explicitamente ao terminar, mudar a rodada, resetar stats ou destruir o personagem. As fórmulas puras de tempo de conjuração, dano, raio e força ficam em `src/game/creature/classes/RobiltonNeutronStar.ts` para manter a regra testável sem instanciar Phaser.

### Saulo
Saulo é um personagem jogável registrado como `saulo`, ligado às identidades de veneno, resistência colossal e suporte clerical. Ele usa spritesheet SVG e portrait WebP próprios, nunca executa ataques básicos e transforma movimento em fonte principal de pressão no combate.

Durante combate, Saulo mira sempre o inimigo válido mais distante. Quando alcança distância corpo a corpo, atravessa a célula do alvo até a borda oposta antes de trocar novamente para o inimigo mais distante. Se restar apenas um alvo válido, ele patrulha entre bordas opostas da célula desse alvo para atravessá-lo repetidamente e cobrir a área com veneno.

Se o último inimigo estiver perseguindo Saulo, ele escolhe uma direção inicial aleatória e corre entre bordas da arena, invertendo o percurso ao chegar à parede. Componentes apontando para fora são refletidos nas paredes e cantos para garantir uma rota útil. Limites e destinos consideram tamanho, escala, offset físico e âncora do sprite; o corpo chega à borda sem sair da arena. A chegada reconhece também o deslocamento entre frames e a ultrapassagem do destino. Destinos de patrulha e travessia são limitados ao espaço alcançável. Bloqueios de movimento e freeze continuam impedindo a corrida.

Saulo não desvia de outras criaturas e pode atravessar unidades livremente, mas continua respeitando os limites da arena. Enquanto se move, emite nuvens temporárias de gás venenoso desenhadas com `Graphics`; inimigos dentro dessas nuvens recebem novas instâncias empilháveis de `Dot` venenoso creditadas a Saulo a cada aplicação periódica, permitindo integração com damage chart e traits acionadas por dano causado. A sobreposição é temporal por reaplicação do veneno, não multiplicada pela quantidade de nuvens sobrepostas no mesmo alvo.

A duração da nuvem no mapa é independente da duração do veneno aplicado ao inimigo. A configuração da nuvem controla sua expiração, dissipação visual e tempo exibido na descrição da habilidade.

Os pulsos do gás são avaliados no instante simulado em que vencem dentro do quadro (`planSauloGasPulses`): participam as nuvens ainda vivas naquele instante, mesmo que expirem mais adiante no mesmo quadro. Só depois dos pulsos as nuvens envelhecem e as vencidas são removidas.

Ao conjurar, Saulo aplica `Hot` em si mesmo, recebe aumento temporário de velocidade e provoca o alvo atual usando o contrato de taunt da criatura. Nuvens de gás, timers de velocidade, referências de patrulha e efeitos temporários devem limpar ao sair de combate, resetar stats ou destruir o personagem.

### Silvia
Silvia é uma personagem jogável registrada como `silvia`, ligada a magia arcana, feitiçaria e resistência colossal. Ela atua como tanque conjuradora de linha de frente, usando correntes mágicas para proteger aliados pressionados e manipular alvo inimigo.

Sua passiva converte AP atual em vida máxima e vida máxima atual em AP usando os atributos externos aos bônus da própria passiva, evitando retroalimentação entre as duas conversões. A passiva é sincronizada durante combate para que AP ou vida máxima recebidos por traits, itens, augments ou outros efeitos atualizem os bônus já aplicados sem resetar a criatura. A habilidade procura o inimigo que está atacando o aliado ativo mais ferido; se nenhum inimigo estiver pressionando outro aliado, escolhe o inimigo válido mais distante. Recasts adicionais da habilidade devem priorizar inimigos ainda não escolhidos na sequência atual, mas podem repetir alvos quando todos os inimigos válidos já foram escolhidos.

Ao conjurar, Silvia lança duas correntes roxas desenhadas com `Graphics` em trajetórias curvas e perseguidoras. As correntes colidem somente com o alvo escolhido, causam dano sombrio, puxam esse alvo para a frente de Silvia e usam o contrato reutilizável de taunt da criatura para forçar o alvo a atacá-la. Hitboxes, gráficos, listeners, timers e tweens criados pela habilidade devem limpar ao atingir, ao mudar de estado, ao resetar stats ou ao destruir Silvia.

As fórmulas puras da passiva, dano e geometria ficam em `src/game/creature/classes/SilviaChains.ts` para manter a regra testável sem instanciar Phaser.

O visual de Silvia é o atlas exportado do rig de criaturas, com reversão pelo menu de debug para `silvia.svg`. Com qualquer um dos dois visuais, ela alterna as duas animações de ataque por unidade (`AttackVariant`), sem sortear pelo gerador de gameplay, que também sorteia o loot. As correntes saem dos pontos de mão declarados em `SilviaChains.ts`, os mesmos nos dois visuais; no atlas, as poses de conjuração põem os punhos sobre esses pontos. A conjuração toca o laço de `casting` na taxa da própria classe, e o clipe do atlas tem o mesmo número de quadros da linha do SVG, mantendo a cadência.

### Ragnaros
Ragnaros é um personagem jogável registrado como `ragnaros`, ligado a fogo, arcano e resistência colossal. Ele usa habilidade passiva, mantém mana travada para não conjurar pelo fluxo padrão e preserva mana máxima apenas como integração com efeitos que leem esse atributo.

Ao receber dano em combate, Ragnaros pode retaliar com um cone de lava na direção do atacante. A retaliação define temporariamente o atacante como alvo atual e emite `cast`, permitindo que Incendiary e itens acionados por conjuração resolvam pelo mesmo contrato dos demais personagens. Em seguida, inimigos ativos dentro do cone recebem dano de fogo baseado no AP atual de Ragnaros.

O cone e o efeito constante de lava derretendo são desenhados com `Graphics`. O cone é temporário e limpa tween e gráfico ao terminar ou mudar o estado da rodada. A lava constante acompanha o personagem em `update`, reutiliza gotículas internas em vez de criar objetos por quadro e destrói o gráfico junto com Ragnaros.

As fórmulas e a geometria pura da passiva ficam em `src/game/creature/classes/RagnarosLavaRetaliation.ts` para manter a regra testável sem instanciar Phaser.

O visual de Ragnaros é o atlas exportado do rig de criaturas, com reversão pelo menu de debug para `ragnaros.svg`. Com qualquer um dos dois visuais, ele alterna as duas animações de ataque por unidade (`AttackVariant`), sem sortear pelo gerador de gameplay, que também sorteia o loot. Os FX da passiva continuam desenhados pela classe, com a mesma origem no peito nos dois visuais.

### Rukia
Rukia é uma personagem jogável registrada como `rukia`. Ela aplica dano frio passivo após ataques e sua habilidade executa uma cadeia de dashes atacando inimigos escolhidos pelo sistema de RNG.

Durante a habilidade, Rukia trava mana, se move por tween entre alvos, aplica dano normal e frio por ataque e retorna ao alvo original quando a cadeia termina ou é interrompida. A mudança de `gamestate` deve parar a cadeia e acionar cleanup do estado de casting/mana.

O visual de Rukia é o atlas exportado do rig (`characters/rukia-rig.{png,json}`), registrado por `rigAtlasVisualOrDefault("rukia")`; a folha LPC `characters/rukia.png` e o retrato `portraits/rukia.webp` continuam para a reversão pelo menu de debug ou pela remoção da entrada em `RIG_ATLAS_MIGRATIONS`. A habilidade não toca animação de casting: os dashes mantêm a animação corrente e só movem o sprite, sem mudar textura, origem ou corpo.

### Sorcerer
Sorcerer é uma personagem jogável registrada como `jadis`. Ela usa `IceShard` no ataque básico e canaliza `Blizzard` no alvo atual.

`castAbility` inicia channeling, cria o efeito de blizzard com os parâmetros atuais da classe e libera o estado de casting. A própria `Blizzard` encerra o channeling do conjurador uma única vez quando termina, por qualquer caminho (expiração própria, fim de rodada ou destruição), mesmo sem ter atingido ninguém. `refreshStats` garante que mana e ataque não permaneçam travados após resets de round.

### Statikk
Statikk é um personagem jogável registrado como `statikk`. Ele não usa mana para conjurar e conta ataques para periodicamente disparar uma corrente elétrica.

Quando o ataque configurado da sequência é alcançado, cria `LightningBolt`, dispara no alvo atual e reseta o contador. `refreshStats` também reseta o contador para não carregar progresso entre rounds.

Visual: Statikk usa o atlas do rig de criaturas (`characters/statikk-rig`, portrait `statikk-rig.webp`). O visual LPC anterior continua disponível pelo menu de debug e pela remoção da entrada em `RIG_ATLAS_MIGRATIONS`: a classe só sobrescreve o getter `legacyAttackSheet` (`STATIKK_ATTACK_SHEET`, com uma linha por ataque em `rows`), e `Character` extrai as duas variantes de ataque das linhas próprias da folha de ataque grande, com o impacto de cada linha e a troca de origem e corpo Arcade. A folha de ataque não é mais carregada pelo `Preloader`; só o visual legado a baixa. Nos dois visuais a variante de ataque alterna por unidade, sem consumir o gerador de gameplay, e o `LightningBolt` nasce na posição de Statikk no quadro de impacto do ataque que completa a sequência. No atlas, Statikk carrega a espada dourada em todos os clipes, e os dois ataques deixam arcos de corte dourados que passam do quadro, dentro das margens de desenho.

### Vania
Vania é uma personagem jogável registrada como `vania`. Ela não usa mana para conjurar e conta ataques para periodicamente transformar seu projétil em `Silver Bolt`.

O disparo especial configura pipeline de luz, adiciona light vinculada ao projétil, aplica dano true no `onHit`, encaminha a vítima real pelo fluxo de acerto do personagem e remove listener de update quando o projétil é destruído. `refreshStats` reseta o contador.

### Ymir
Ymir é um personagem jogável registrado como `ymir`. Ele possui passiva de congelar atacantes conforme chance configurada e uma habilidade ativa que emite uma onda congelante ao redor de si.

`castAbility` trava movimento durante a onda, congela inimigos atingidos, concede escudo ao resolver a habilidade e registra cleanup para mudança de `gamestate`. O listener de dano recebido é removido quando Ymir é destruído.

### Yue
Yue é uma personagem jogável registrada como `yue`, com os traits `Arcanist` e `Incendiary`. Ela usa os assets duplicados de Megumin como base visual, usa mana para conjurar sua habilidade e mantém um ataque básico à distância com `Fireball`.

A habilidade `Fire Ray` escolhe um inimigo ativo e alvejável aleatório, define esse inimigo como alvo atual da Yue para manter traits acionadas por cast alinhadas ao mesmo alvo, desenha uma linha de fogo reta até ele e aplica dano de fogo ao final da animação. O dano passa pelo cálculo padrão de dano/crit do `Creature`. O raio é apenas visual, sem colisão física, e cria uma luz laranja pulsante equivalente ao perfil visual do `Fireball` enquanto cresce.

### Rodolfo
Rodolfo é um personagem jogável registrado como `rodolfo`, ligado às identidades de feitiçaria e destino. Ele usa spritesheet SVG e portrait WebP próprios e atua como caster de longo alcance, com ataque básico de projétil de água e participação na trait `Sorcerer`.

Ao conjurar, Rodolfo rola o destino e libera um de quatro feitiços, cada um com alvo, área, dano e nome próprios no damage chart: uma esfera de água no alvo atual com respingo, uma broca de terra que atravessa inimigos em linha, um relâmpago encadeado que liga vários inimigos e, raramente, uma bola de fogo nuclear em área. O resultado é resolvido por uma rolagem única por cast, escalada pelo multiplicador de recast de feitiçaria, e o alvo é retargetado quando o alvo atual fica inválido. A descrição da habilidade apresenta a chance, o nome e o dano de cada feitiço.

O relâmpago encadeado desenha a cadeia inteira de uma vez, ligando o conjurador e todos os alvos escolhidos ao mesmo tempo, em vez de mover um projétil de um inimigo para o outro. Os alvos são escolhidos do mais próximo ao mais distante a partir do alvo inicial, sem repetir, e cada salto sucessivo causa menos dano. A cadeia é limitada a um número fixo de inimigos.

A trait `Destiny` faz Rodolfo rolar o destino múltiplas vezes e manter o maior valor, tornando resultados raros mais prováveis conforme a composição. A contagem de rolagens é fornecida pela trait, exposta pelo personagem e limpa no reset de stats e no cleanup, sem acumular entre rounds.

A esfera de água e a broca são projéteis próprios desenhados com `Graphics`, e o relâmpago encadeado e o nuclear são efeitos desenhados com `Graphics`. Projéteis, efeitos, luzes, tweens, timers, colliders e listeners de `gamestate` limpam ao terminar, ao mudar a rodada, ao resetar stats ou ao destruir Rodolfo. As fórmulas puras do destino ficam em `src/game/creature/classes/RodolfoDestiny.ts` para manter a regra testável sem instanciar Phaser.

### Sorita
Sorita é uma personagem jogável registrada como `sorita`, ligada às identidades de assassina e destino. Ela usa spritesheet SVG e portrait WebP próprios, luta corpo a corpo com uma adaga e carrega vários dados como elemento icônico.

Sua habilidade ativa rola um dado de seis lados pelo fluxo de destino da criatura e golpeia imediatamente o alvo atual, causando dano físico proporcional ao dano de ataque e ao valor rolado, com um piso de dano de ataque mesmo no menor resultado. A face máxima transforma o golpe em crítico garantido e em dano verdadeiro. Se o alvo atual estiver inválido, ela retargeta para o inimigo válido mais próximo; sem alvo válido, o cast aborta sem publicar gatilhos de conjuração. Ao conjurar, o resultado aparece como um dado isométrico desenhado com `Graphics` em um ponto aleatório ao redor de Sorita, com os pips da face sorteada no topo e o número em destaque ao lado; a face crítica recebe destaque dourado com estrela. O efeito entra no grupo de FX por rodada e limpa tweens, `Graphics`, texto e listeners ao terminar, ao mudar o estado da rodada ou ao destruir Sorita.

Sua passiva observa as mortes de criaturas de encontro do time oposto enquanto Sorita está viva, ignorando invocações com master e cópias temporárias de clone. A cada morte válida, ela rola um dado de cem lados pelo mesmo fluxo de destino e só dropa algo quando o resultado cai exatamente em uma das faces premiadas da tabela: a face perfeita dropa um artefato aleatório, uma faixa de faces altas específicas dropa um item completo e faces baixas específicas dropam um componente. A maioria dos resultados não dropa nada, então a passiva é um payoff raro. Os drops entram no estoque de itens disponíveis da run pelo fluxo de spawn da cena e são salvos junto ao progresso. O observer de morte é removido quando Sorita é destruída.

As fórmulas puras do dado carregado, da tabela de drops, dos pips e do filtro de alvo ficam em `src/game/creature/classes/SoritaDice.ts` para manter a regra testável sem instanciar Phaser.

### Iago
Iago é um personagem jogável registrado como `iago`, ligado às identidades de atacante e destino. Ele usa portrait WebP próprio, luta corpo a corpo com uma katana e canaliza vento como elemento icônico. Seu visual é um dos pilotos do rig de criaturas: o atlas `iago.{png,json}` vem do rig humanoide com um osso de arma na mão. Os ataques transferem o peso do corpo: um corte horizontal com antecipação alta e uma estocada com passo à frente. O SVG anterior continua disponível para a comparação e para voltar ao visual antigo pelo menu de debug (ver `creature-visual-assets.md`).

Sua habilidade é composta por duas passivas, sem cast ativo e com mana travada. A primeira faz sua chance de crítico ser guiada pelo destino: o fluxo de rolagem do destino é aplicado ao próprio teste de crítico, de modo que a chance efetiva corresponde à probabilidade de ao menos uma das rolagens do destino acertar, crescendo conforme a trait `Destiny` fornece mais rolagens. A segunda faz cada ataque básico rolar um dado de vinte lados pelo mesmo fluxo de destino; a face máxima libera um furacão de vento em linha reta na direção do alvo, causando dano a todos os inimigos que ele cruza, escalado por dano de ataque e poder de habilidade. Assim como o crítico, a chance de disparar o furacão cresce conforme a trait `Destiny` fornece mais rolagens.

O furacão é desenhado inteiramente com `Graphics`, avança em linha reta a partir de Iago na direção do alvo, atinge cada inimigo uma única vez e para ao sair da arena. Ele entra no grupo de FX por rodada e limpa tweens, luz, `Graphics` e listeners de `update` e `gamestate` ao terminar, ao mudar o estado da rodada ou ao destruir Iago.

As fórmulas puras do dado, do gatilho do furacão, do dano escalado e da chance efetiva de crítico ficam em `src/game/creature/classes/IagoDice.ts` para manter a regra testável sem instanciar Phaser.

### Edno
Edno é um personagem jogável registrado como `edno`, ligado às identidades de destino e resistência colossal. Ele usa spritesheet SVG e portrait WebP próprios, luta corpo a corpo com um escudo lendário e atua como tanque de linha de frente.

Ao conjurar, Edno ergue uma égide espectral e rola um dado de destino de poucas faces. Cada ponto sorteado conjura um escudo espectral largo e fino à sua frente, empilhado um na frente do outro, e concede a Edno um escudo temporário proporcional ao valor sorteado e à própria vida máxima. A trait `Destiny` aplica sua rolagem de múltiplas tentativas ao mesmo dado, tornando faces altas mais prováveis conforme a composição.

Enquanto a égide existir, a mana de Edno fica travada, limitando novos casts a janelas espaçadas, e todo projétil inimigo que colidir com os escudos é interceptado e bloqueado sem atingir o alvo; projéteis aliados são ignorados. O escudo concedido é temporário: quando a égide expira, ele é removido pelo fluxo normal de escudo, podendo quebrar e acionar efeitos ligados à quebra de escudo.

Os escudos são desenhados com `Phaser.GameObjects.Graphics` com mistura aditiva e alpha translúcido, com aro dourado e gema central. Como efeito persistente, a égide vive por sua própria duração e permanece ativa mesmo se Edno morrer, dissipando apenas ao expirar ou quando a rodada sai de combate. Gráficos, hitbox, colliders e listeners de `update` e `gamestate` limpam ao terminar a duração ou quando a rodada sai de combate, sem desfazer a égide na morte do personagem. As fórmulas puras do número de escudos e do valor do escudo temporário ficam em `src/game/creature/classes/EdnoAegis.ts` para manter a regra testável sem instanciar Phaser.

## Fixes
