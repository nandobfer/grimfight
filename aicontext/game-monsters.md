# Game Monsters

O [bestiário sonoro](../docs/evidence/gri-243/README.md) acompanha o elenco original de `MonsterRegistry.normalDefinitions()` e `towerMonsters`. A ação de jogo confirma cada emissão. A divisão acontece uma vez após posicionar a metade; o ritual depende de uma invocação aceita. Drenagem acompanha o vínculo e a cura efetiva. Abóbora e Nevasca têm preparação cancelável, execução por área e contatos agrupados. Restaurar uma ocorrência só permite ouvir os acontecimentos futuros.

Desde a sexta versão do catálogo, a Torre só sorteia uma espécie criada para a Aventura na arena do tema dela. Os monstros originais continuam em todas as arenas. Os parágrafos seguintes sobre versões anteriores descrevem o que cada uma acrescentou; elas ignoram o tema e só servem para reproduzir andares de saves antigos.

A quinta versão do catálogo da Torre acrescenta `kobold_raider`, `drake` e `kobold_bomber` aos comuns e reserva `elder_dragon` aos andares de chefe. As versões anteriores excluem a família. `DragonStrike` fixa as posições das habilidades comuns, `UnderworldStrike` as resolve e `dragonStrikes` descreve a rotação original compartilhada. Na Aventura, a composição do andar vem de `AdventureBossPlan`.

O quarto catálogo da Torre acrescenta Sentinela Celestial, Construto Solar, Rastejante Abissal e Observador do Vazio. Serafim e Devorador entram apenas no conjunto de chefes. Os catálogos anteriores continuam disponíveis para runs antigas. As classes usam os padrões comuns de `MonsterAttacks` nos dois modos.

`ExpeditionRuntime` configura a escala base, as barras e o controlador dos chefes da Aventura. O tamanho sobrevive à reconstrução dos atributos e à retomada. O chefe de cada andar é procedural (ver `game-adventure-expedition.md`): qualquer espécie da pool do tema, promovida por `AdventureBossPromotion`, alterna o ataque básico com a rotação sorteada. Todo dano do chefe ao herói passa por golpe anunciado: só as conjurações nativas que não ferem heróis (divisão e cura do Slime, invocação do Necromante, escudo do Esqueleto Blindado) continuam, e as versões telegrafadas da Aventura (Bote, Teia, Ruptura, Nevasca) usam o mesmo aviso e janela de esquiva. O Slime chefe divide-se pelo evento `split` (inócuo na Torre) e o Necromante chefe invoca aliados do time inimigo.

O Criomante permanece compartilhado: a Nevasca (`CryomancerBlizzard`) é a mesma habilidade por mana na Torre e na Aventura, e os disparos básicos de `IceShard` não mudam. Na Aventura, `AdventureEnemy` só autoriza a conjuração e aplica a mana própria do modo (ver [combate da Aventura](game-adventure-combat.md)). O cooldown e a geometria pendente dos especiais temporizados (Lobo, Aranha e Elemental) são reconstruídos pelo relógio do andar.

## Espécies das masmorras na Torre

O `MonsterRegistry` separa os papéis: `normalDefinitions()` (catálogo legado da Torre), `encounterDefinitions()` (legado mais os comuns de todas as masmorras), `bossDefinitions()` (os comuns mais os chefes de todas as masmorras), `towerDefinitions()` (pré-carga) e `definitions()` (catálogo completo da Aventura). `encounterCatalog(tema, versão)` devolve as listas de um catálogo versionado; o legado (`LEGACY_ENCOUNTER_CATALOG`) reproduz exatamente o sorteio original. Na versão atual, as listas trazem os monstros originais e as espécies cujo `exclusiveTheme(nome)` é o tema da arena, na ordem de registro. Só `encounterCatalog` filtra por tema: `encounterDefinitions()` e `bossDefinitions()` reúnem todas as arenas. Os chefes das masmorras só aparecem em andares de chefe; os comuns também podem ser promovidos por `makeBoss`. CR, escala e itens seguem o fluxo normal; os chefes de masmorra declaram `Monster.maxScale`, aplicado do mesmo jeito no planejamento (`MonsterDefinition.maxScale`) e na instância.

O tema de uma espécie tem uma única fonte, `dungeons` em `DungeonThemeRegistry`, lida pelos dois modos: os encontros, os guardas de tesouro e a pool de chefes da Aventura e o sorteio da Torre. `exclusiveTheme` procura a espécie na família e no chefe de cada masmorra e só responde para as de `adventureOnly`; um monstro original que participa de uma família continua sem tema. A ordem de `family` faz parte dos sorteios por seed da Aventura.

A pré-carga da Torre traz todas as espécies, e não só as do tema: ela roda antes da leitura do save, um andar salvo por um catálogo anterior pode ter monstros de outro tema e o teste de arena troca o tema sem recarregar os assets.

As classes de masmorra estendem `DungeonMonster`/`DungeonBoss` (o Rei Esqueleto replica os mesmos overrides sobre `Skeleton`, sem herdar o Slam). Com um controlador da Aventura (`control`) nada muda; na Torre `canStartAbility()` planeja o golpe antes de qualquer gasto de mana (sem alvo válido a barra cheia espera) e `castAbility()` anuncia o aviso em `TowerMonsterAbility` (`src/game/systems/MonsterAttacks/`). Durante o aviso o monstro fica parado; no fim, o impacto resolve a geometria anunciada pela posição real das vítimas, uma vez por vítima. Congelamento, morte, destruição, fim de rodada e encerramento da cena cancelam o aviso sem devolver mana e sem impacto atrasado, pelo mesmo ponto de limpeza que remove o contorno e a arte temática do aviso. Dano e controle por vítima passam por `applyStrikeImpact`, o mesmo usado pela Aventura.

- Ruptura: círculo ao redor do Elemental, dano de frio e congelamento por `bind`.
- Bote: faixa até o inimigo válido mais distante (desempate por id), fixada no anúncio; o salto vai por `teleportTo` a uma chegada livre, testada primeiro no lado de aproximação à distância de contato direcional dos dois corpos (o corpo do Lobo, com escala e offset, não sobrepõe nenhum corpo ativo nem as paredes), revalidada no impacto contra os corpos atuais, e não acontece se o Lobo estiver enraizado ou sem chegada válida.
- Teia: círculo na posição do alvo no anúncio, dano e teia por `bind`.
- Chefes: `TowerBossPattern` executa os quatro golpes do padrão original em ordem, um por barra de mana, recomeçando a cada rodada; golpes impossíveis de posicionar são pulados antes do gasto. `TowerStrikePlacement` adapta cones, círculos direcionados, faixas paralelas/radiais e investidas ao tabuleiro real; `TowerMonsterBalance` guarda a mana efetiva, os avisos e a parcela do fator de dano da Torre, sem alterar a Aventura. O tema visual (`fx-boss-*`) vem da espécie.

### Monstro ou chefe novo da Aventura

Regra do dono: toda espécie nova criada para a Aventura, comum ou chefe, entra também na Torre Infinita na mesma entrega, nunca só na Aventura, e aparece somente na arena do seu tema. Lista de conferência:

- O nome entra em `monsterNames` e `adventureOnly` (`MonsterRoster.ts`) e em exatamente um tema de `dungeons`: `family` para comum, `boss` para chefe. Sem tema, a espécie não é sorteada em nenhuma arena da Torre e os testes falham.
- O catálogo de encontros ganha uma versão: incremente `ENCOUNTER_CATALOG`, mantenha a anterior em `ENCOUNTER_CATALOGS` e exclua a espécie nova das versões anteriores em `encounterCatalog`, que continuam com as mesmas listas e a mesma ordem (`MonsterThemes.test.ts` as congela; acrescente a versão que deixou de ser a atual). Da sexta em diante, elas também filtram por tema.
- A classe estende `DungeonMonster` (comum) ou `DungeonBoss` (chefe) e é registrada no `MonsterRegistry` com papel na Torre: `register(nome, classe, false, "common")` para entrar em `encounterDefinitions()` ou `register(nome, classe, false, "boss")` para entrar só nos andares de chefe por `bossDefinitions()`. Chefes declaram `Monster.maxScale`. Nunca registrar sem papel na Torre. O `LEGACY_ENCOUNTER_CATALOG` continua só com o catálogo original.
- A habilidade é uma implementação só, com a mesma geometria, o mesmo dano e efeito e o mesmo visual nos dois modos. O dano passa por `applyStrikeImpact`, e na Torre o golpe é anunciado por `TowerMonsterAbility`/`TowerBossPattern`, posicionado por `TowerStrikePlacement` e balanceado em `TowerMonsterBalance`. Diferenças de gatilho ou de balanceamento entre os modos ficam explícitas e documentadas aqui.
- O atlas do rig, o tema visual `fx-boss-*` (chefes) e a pré-carga por `towerDefinitions()` valem para a Torre.
- Os testes cobrem a espécie na Torre (planejamento do encontro e aviso/impacto da habilidade), além dos testes da Aventura.

## Congelamento

A divisão passiva de Slime preserva o congelamento do original. O gelo cancela a investida do Skeleton Assassin antes do golpe de chegada, interrompe o canal de Life Drain, descarta disparos de Demonic que ainda aguardavam lançamento e cancela a Nevasca anunciada do Skeleton Cryomancer, sem impacto atrasado. Os projéteis em voo continuam ativos.

`EncounterPlan` recebe o teto de comuns da [arena](game-arena.md). `EnemyPlacement` distribui preferências e excedentes na zona inimiga sem sortear vagas. Chefes e invocações têm regras próprias.

Quando o sorteio pede um grupo no teto e o orçamento comporta uma reserva, o planejamento inclui um candidato extra antes da correção de CR. Só o grupo final limitado é instanciado e recebe equipamentos. O roteiro de demonstração já inclui sua reserva e mantém o sorteio anterior.

## Features

### Monster
`Monster` é a base de inimigos combatentes. Ele estende `Creature`, calcula challenge rating pelo sistema de CR uma vez no construtor (a partir do perfil estático; subclasses não repetem esse cálculo), permite escalonamento para encounters e bosses, e mantém a posição preferencial usada pelo `EnemyTeam`.

Monstros podem receber itens gerados pelo encounter. Ao equipar, o item perde handlers de drag e é reposicionado no monstro. Ao desequipar, o sprite do item é destruído para evitar persistência visual indevida no time inimigo.

FX criados por monstros, como glow, partículas, smoke e timers auxiliares, devem ser limpos em `clearFX` e também quando o monstro é destruído. `reset` reaplica augments inimigos para manter o estado de round consistente.

### EnemyTeam
`EnemyTeam` é o grupo de monstros do encounter atual. Ao resetar, ele reposiciona monstros no tabuleiro conforme `preferredPosition` e reposiciona itens já equipados.

Ao receber augment, o time inimigo aplica `onPick` no próprio grupo e emite eventos para a UI. O grupo também expõe emissão de augments e mantém acesso tipado aos filhos como `Monster`.

### MonsterRegistry
`MonsterRegistry` centraliza criação e listagem dos monstros disponíveis para encounters e summons. `create` instancia pela chave registrada, `entries` fornece os construtores, `definitions`/`normalDefinitions`/`definition` expõem `MonsterDefinition` (perfil estático, stats base e CR em cache, sem construir o monstro) e `getBaseStats` retorna uma cópia dos stats de referência para o sistema de CR.

O registry registra o atlas de cada espécie no `CreatureVisualRegistry`, inclusive para chefes e invocações.

### Encounters
`generateEncounter` primeiro planeja o encontro com `planEncounter` (`src/game/tools/EncounterPlan.ts`), só com as definições de monstro e o RNG determinístico por floor: escolha de boss, quantidade, divisão do CR alvo, pesos, diversidade, ajuste do último e descarte do menor acontecem sem construir monstros. Depois instancia apenas os monstros finais, repete neles os passos de escala planejados (ou `makeBoss` no floor de boss) e equipa itens conforme CR com o mesmo RNG, então o mesmo floor e seed geram o mesmo encontro.

Os candidatos seguem o tema da arena visível (`scene.appearance.theme`), lido só quando há sorteio: o registro salvo e o roteiro de demonstração não o consultam.

`planFloorEncounter` expõe o plano de um floor em um tema para consultas. `invalidateEncounterCRCache` limpa os parâmetros de CR e o CR em cache de cada definição para refletir alterações de balanceamento.

### Challenge Rating
`ChallengeRating` calcula a força relativa de monstros a partir dos stats base e de parâmetros derivados de uma referência registrada. O cache de parâmetros pode ser invalidado, e `computeCR` (que recebe apenas os stats base, servindo tanto ao monstro vivo quanto à definição) garante que o resultado permaneça dentro de um domínio válido para o gerador de encounters.

### Skeleton
`Skeleton` é o monstro base da família de esqueletos. Ele atua na linha frontal, possui uma habilidade de golpe direto no alvo atual e usa um FX próprio de impacto sem sangue.

A lista ponderada de esqueletos serve como fonte para summons que invocam variantes esqueléticas. A habilidade preserva o fluxo padrão de casting e usa o cálculo de dano da criatura.

O visual do skeleton usa o atlas do rig de criaturas. O atlas `monsters/skeleton-rig.{png,json}` é compartilhado por todas as instâncias. O esqueleto é leve e chacoalhante: postura ereta, passo curto e seco, uma estocada com o braço e um golpe de garra por cima. Os ataques mantêm o momento de impacto. A ação `casting` existe no atlas (poeira de osso), embora a habilidade não toque essa animação. O Slam continua sendo um tween de escala sobre o mesmo sprite, mas cresce sobre os pés: enquanto o tween roda, a criatura move a origem para que a linha dos pés do atlas fique parada e compensa o deslocamento do corpo, então posição, hitbox e momento do dano não mudam (`FeetAnchor`, `Creature.anchorScaleOnFeet`). O esqueleto guarda os tweens do Slam em andamento e os para ao ser destruído (por exemplo na limpeza do floor), o que devolve origem e corpo ao repouso antes de o sprite sair, sem callbacks depois disso. Os esqueletos invocados (por Zairon, com tint, e pelo Skeleton Necromancer) e os chefes usam o mesmo atlas, sem textura nem animação nova. Cada variante da família tem seu próprio atlas.

### Slime

Após posicionar o clone, `Slime.split` transfere a ele cada congelamento ativo pelo tempo restante. Cada metade mantém sua própria casca e pode morrer ou descongelar independentemente. O fim do respingo restaura a seleção como alvo, mas só retoma a animação se a criatura já descongelou. Descongelar durante o respingo preserva as travas da divisão. Divisões recusadas não alteram os efeitos.

Cada metade entra no estado de divisão após a resolução do spawn e emite um `SlimeSplitSplashFx` na própria linha dos pés e escala. O atlas fica fixo no piso, atrás da fileira, inclusive quando a profundidade do clone ainda não foi atualizada. Conclusão, interrupção, morte, reset ou fim da rodada descartam o sprite sem liberar travas de combate. `playBloom` usa o piso anterior ao crescimento e continua independente desses respingos.

`Slime` é um monstro frontal com atlas do rig gelatinoso. Ao dividir, Ooze Bloom reproduz `casting` na direção atual. O volume que cresceu derrete sobre a linha dos pés durante o splash, enquanto as metades já existem. Na cura sem divisão, um brilho acompanha a unidade sem interromper o ataque em curso. Divisão por dano só produz o splash. O reset e a destruição descartam os efeitos; os clones compartilham texturas e animações.

Sua passiva divide o slime quando ele cruza o limite de vida definido pela regra da criatura sem morrer. A vida atual vira a nova vida máxima das duas metades, ambas reduzem o tamanho visual, e o slime deixa de dividir ao atingir o tamanho mínimo. A divisão chama `removeFromEnemyTarget` para permitir que os inimigos redistribuam alvo entre as metades. A nova metade sempre nasce como o slime azul original, herda os stats base de encontro do pai (já escalonados por mini-boss/boss, sem herdar a flag de boss, a aura nem o CR), recebe cópias independentes dos itens do original e passa pelo mesmo pipeline de stats do pai (`refreshStats`: base, itens, augments e auras) antes de receber a vida e o tamanho da divisão.

Toda divisão, por dano ou por habilidade, passa por uma única decisão pura em `SlimeSplitPolicy` (`evaluateSlimeSplit`), tomada antes de instanciar o clone, criar itens ou tocar no pai. A política combina três limites: gerações por linhagem (o slime do encontro começa na geração zero e as duas metades avançam uma geração a cada divisão, então uma linhagem tem um teto finito de clones por rodada), teto de clones de divisão ativos no time (trava compartilhada entre linhagens simultâneas, contada na hora a partir dos membros do time) e o tamanho mínimo. Quando a divisão é recusada nada acontece: sem clone parcial, sem splash, sem itens novos e sem alteração de vida, tamanho, travas ou alvo do pai. A recusa por dano só é avaliada no cruzamento do limiar de vida e a do cast só no cast, nunca por quadro. Slimes inativos ou fora do estado de combate nunca dividem, e um slime morto não lança a habilidade: a mana concedida pelo golpe letal (que chega depois do dano) não o reativa nem gera clone. Os valores dos limites ficam como constantes nomeadas no módulo da política.

Sua ativa faz o slime crescer, curar a si mesmo com base em AP e então acionar a divisão imediatamente. A política é avaliada com o tamanho que o slime teria após crescer: se a divisão for recusada (limite de gerações, teto de clones ou tamanho), o cast apenas cura, sem crescer nem dividir, para que o tamanho não aumente indefinidamente depois do limite. O cast não cria proxies ou transformação em outra unidade; ele reutiliza a regra de divisão existente, de modo que o tamanho aumentado influencia diretamente o tamanho das metades resultantes. Durante o splash da divisão, tanto o slime original quanto o clone ficam temporariamente invulneráveis, sem atacar, sem mover e não-alvejáveis. Crescimento e stats de divisão são mutações temporárias de combate: o slime original restaura a vida, o tamanho base do encontro e a geração zero no reset do floor. Clones criados pela divisão são marcados como temporários e removidos pelo `EnemyTeam` no reset do floor, antes do reposicionamento dos monstros do próximo encontro.

### ArmoredSkeleton
`ArmoredSkeleton` é uma variante defensiva de `Skeleton`. Sua habilidade cria um FX de escudo, concede shield ao próprio monstro e trava mana até o escudo ser quebrado.

O contrato estável é o vínculo entre shield, estado de mana e listener de `shield-broken`, não o valor do escudo.

### SkeletonArcher
`SkeletonArcher` é uma variante de backline da família de esqueletos. Seu ataque básico dispara `Arrow`, e sua habilidade dispara uma flecha especial no alvo atual.

O projétil da habilidade define `onHit`, aplica dano normal pelo cálculo padrão e se destrói ao acertar.

### SkeletonAssassin
`SkeletonAssassin` é uma variante móvel da família de esqueletos. Sua habilidade escolhe um inimigo distante, faz dash para uma posição ao redor desse alvo e aplica dano normal ao completar o deslocamento.

Ao conjurar, o monstro atualiza seu alvo para o inimigo escolhido e libera o estado de casting ao final do fluxo.

### SkeletonNecromancer
`SkeletonNecromancer` é uma variante invocadora da família de esqueletos. Seu ataque básico usa `Deathbolt`, e sua habilidade invoca um esqueleto aliado via `Summon` usando a lista ponderada da família.

O summon recebe atributos derivados do estado atual do caster e é integrado ao fluxo normal de minions do time.

O Necromancer alterna os ataques por instância, sem consumir RNG. O impacto de `Deathbolt` vem do JSON. A invocação e o círculo mágico não aguardam a animação.

`VitalDrainChannel` liga a vítima original ao Drainer mesmo após troca de mira. Cada canal libera suas peças na expiração, na perda de uma extremidade ou no fim da rodada. A morte do conjurador encerra o feixe e preserva a duração independente do `Dot`. Cada pulso lógico procura novamente o aliado com menor proporção de vida. `SoulParticles` aparece na posição da cura; os traits Cleric e Death Eater reutilizam o atlas no clérigo beneficiado e no local da ressurreição, respectivamente.

### SkeletonDrainer
`SkeletonDrainer` alterna os gestos de `Deathbolt` por instância no atlas. Life Drain inicia `VitalDrainChannel` e o `Dot` sombrio imediatamente. Se já houver um ataque em curso, só a troca de pose espera o fim desse ataque. A canalização mantém os pés parados, usa `casting` na direção do alvo e libera os bloqueios quando termina o último dreno. O visual das invocações e dos chefes vem do mesmo registro.

A cada tick do status, a habilidade cura o aliado de menor vida do time do caster e cria feedback visual de alma. Ao expirar, o status destrói o FX de drain, encerra channeling e libera casting.

### SkeletonPyromancer
`SkeletonPyromancer` é uma variante de fogo da família de esqueletos. Seu ataque básico usa `Fireball`, e sua habilidade cria `ExplosivePumpkinFx` em uma posição ao redor do alvo.

A abóbora permanece no ponto sorteado mesmo quando o alvo se move ou o conjurador morre. Na detonação, `SkeletonPyromancer` consulta os adversários ativos, incluindo invocações, dentro do círculo de combate (borda inclusiva). Cada vítima recebe seu próprio cálculo de dano de fogo com a habilidade como fonte. O raio independe da textura. `ExplosivePumpkinTiming` preserva o marco de combate e `FxLifecycle` cancela a resolução pendente quando a rodada ou o efeito é interrompido.

### SkeletonCryomancer
O atlas do Cryomancer reutiliza a família Skeleton. As variantes de ataque alternam por instância, sem sorteio, e disparam pelo impacto declarado no atlas. A Nevasca toca explicitamente o clipe de conjuração do atlas, na direção do alvo. As invocações usam o visual registrado pelo `MonsterRegistry`.

`SkeletonCryomancer` é uma variante de gelo da família de esqueletos. Seu ataque básico usa `IceShard`: cada shard aplica dano cold pelo cálculo padrão e é destruído no contato.

A única habilidade é a Nevasca, em `src/game/systems/MonsterAttacks/CryomancerBlizzard.ts`, executada por `TowerMonsterAbility` nos dois modos e disparada só pela barra cheia de mana:

- `canStartAbility()` decide antes de qualquer gasto: criatura viva, ativa e livre de congelamento, combate em curso, nenhuma Nevasca pendente, nenhum ataque básico antes do impacto e um alvo selecionável. Recusada, a barra continua cheia e nada é anunciado. Com a barra cheia, a Nevasca vem antes de um novo ataque básico; um golpe já iniciado chega ao impacto e a barra cheia espera por ele. Só na Aventura, cujo controlador decide quando a mana pode subir, o Criomante também não começa um golpe que sua própria regeneração terminaria antes do impacto, para manter a cadência; na Torre os ataques básicos começam como antes.
- O círculo fica no ponto em que o alvo estava no início da conjuração. Durante o aviso o Criomante fica parado, voltado para esse ponto, no clipe de conjuração, sem trocar de alvo.
- No impacto, os adversários do time atual (invocações e clones incluídos) dentro do círculo pela posição real recebem, uma vez cada, dano de frio determinístico e o congelamento de `bind`. Invulneráveis são poupados; inalvejáveis não. A morte ou a fuga do alvo original não move nem cancela o círculo.
- O dano cresce só com o poder de habilidade efetivo, por um coeficiente derivado do perfil original da classe (`CryomancerBlizzardBalance`); a escala de andar ou dificuldade entra uma única vez.
- Congelamento, morte, destruição, fim ou reset de rodada e encerramento da cena cancelam o aviso pelo ponto de limpeza do executor, sem devolver mana e sem impacto atrasado.
- Cópias invocadas (Zairon e Skeleton Necromancer) usam a mesma Nevasca, com o poder recebido do invocador.

### Zombie
`Zombie` é um monstro frontal. Sua habilidade aplica dano poison ao alvo atual e cura o próprio monstro com base no dano resolvido.

A habilidade mantém o fluxo de casting local e não cria objetos auxiliares persistentes.

O visual do zombie é o primeiro monstro do rig de criaturas. O atlas `monsters/zombie-rig.{png,json}` é compartilhado por todas as instâncias. O corpo é curvado, com braços longos estendidos à frente, um passo arrastado e ataques pesados. Os ataques mantêm o momento de impacto. A ação `casting` existe no atlas (dreno venenoso), embora a habilidade não toque essa animação (ver `creature-visual-assets.md`).

### Demonic
`Demonic` é um caster de backline. Seu ataque básico usa `Fireball`, e sua habilidade agenda disparos de fireballs contra alvos do time do jogador.

Cada fireball da habilidade configura `onHit`, aplica dano fire pelo cálculo padrão e destrói o projétil ao acertar.

## Fixes


## Trono Infernal e Necrópole

Bruto Infernal e Espectro dividem `UnderworldStrike` entre a Torre e a Aventura. O primeiro acerta em cone e o segundo drena em área. Arquidemônio e Lich usam os padrões de chefe compartilhados. O catálogo da Torre anterior continua disponível para partidas já geradas.
