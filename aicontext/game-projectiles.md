# Game Projectiles

`GelatinOrb` conserva o alvo do lançamento, mesmo se o atacante mudar de alvo em voo. A geometria deriva do centro lógico do atlas. `Projectile.fireAtAngle` registra disparos inimigos em `CombatThreatRegistry`; a captura destrói o projétil antes do impacto e a trajetória até Belzebu é apenas visual. O primeiro contato com a parede encerra o registro. Uma flecha cravada termina de desaparecer sem influenciar a escolha do grupo de Belzebu.

### Virote de Cássio

`CassioBolt` estende `Arrow`, guarda a vítima no lançamento e só aceita contato com ela enquanto vulnerável. O contato é físico e usa o fluxo normal do ataque básico. `configureCassioBolt` compensa a resolução da arte ao centralizar o corpo no núcleo. O save da Aventura associa o voo à vítima por ID e descarta o disparo sem referência válida.

### Bônus do próximo ataque básico

O projétil comum resolve o bônus em `owner.onAttackLand`. A flecha gravitacional, Silver Bolt, Soul Knife e a bolha básica de Lucio usam `beginBasicHit` na colisão. O disparo perfurante de Reno considera apenas o primeiro acerto válido, mesmo se outro bônus for armado durante o voo. Parede, perda do disparo, Volley, Poison Nova e pulsos de veneno não consomem cargas.

Maricuri mantém `onHit` no lançamento. O primeiro contato válido da nuvem do frasco básico consome as cargas pendentes naquele instante, inclusive as armadas durante o voo. Apenas as cargas geradas pelo próprio `onHit` ficam reservadas para outro ataque. Se ninguém entrar, a carga permanece disponível. A nuvem da habilidade não participa.

### Deathbolt dos esqueletos

Drainer e Necromancer usam o mesmo `Projectile` sombrio. `fire` mira a partir da posição original; `DeathboltCombatGeometry` compensa o deslocamento legado após a mira e converte o raio pelo tamanho de exibição. O núcleo acompanha o centro físico. O primeiro inimigo ou invocado elegível intercepta o ataque e recebe o acerto via `owner.onAttackLand`. Parede, égide, prazo e fim de rodada descartam o disparo independentemente da animação.

### Rodolfo — água e terra

`WaterOrb` aceita a primeira colisão válida com inimigo ou invocação. O básico chama `Projectile.onHit`; a versão ampliada resolve o contato e depois `applySplash`, excluindo a vítima principal. A ruptura visual acontece uma vez por impacto. `EarthDrill` perfura e usa o registro de atingidos do projétil. Parede, prazo, morte ou destruição do proprietário encerram a broca. `RodolfoCombatGeometry` preserva os limites físicos desde o lançamento; o acompanhamento em `postupdate` orienta a arte sem alterar a velocidade. A luz opcional é liberada pelo ciclo comum de projéteis.

### Estrela de Rokmora

O ataque captura o alvo. A estrela temporária parte da posição orbital calculada na soltura e segue em linha reta mesmo durante a troca de fase. A `Zone` testa somente o alvo original e as paredes. `RokmoraStarFlightFx` e a luz opcional acompanham a zona após a física. A animação pode parar sem cancelar a colisão. O acerto passa por `takeDamage` sagrado e `onHit`, com o contato compartilhado de `HolyHit`. Descarte da zona, morte, parede, prazo e fim da rodada liberam os recursos do disparo.

### Interceptação pela égide de Edno

O overlap da zona única com `scene.projectiles` identifica a zona pela referência em qualquer ordem. Disparos do time protegido e de suas invocações atravessam. Para um disparo hostil, `Game.onHitFx` recebe o contato elemental de `projectileContactPosition`; `EdnoSpectralImpactFx` mostra um clarão na borda mais próxima do centro físico, preservando o contato de entrada nos ricochetes sagrados. A projeção é apenas visual. O disparo libera seus recursos por `destroy(true)` no próprio passo, mesmo se o feedback falhar. O clarão pode concluir após a expiração da zona e é removido no descarte da rodada.

O alcance de segurança do voo considera a diagonal de mundo da [arena](game-arena.md), independentemente do zoom.

## Features

### Serpent Volley

`NalaHomingSerpent` mantém a perseguição e os overlaps com os dois grupos inimigos. Uma invocação ou outro inimigo pode interceptar o disparo. A `Zone` em `perRoundFx` controla a vida do conjunto. `NalaSerpentFx` posiciona as peças do atlas em `postupdate` com o histórico de `NalaSerpentGeometry` e o tempo de combate. A colisão cria um respingo fixo, sem dano em área. `PoisonHit` continua sendo produzido pelo fluxo de dano, inclusive nos pulsos do `Dot`.

### Ki Clone

`WindRazor` aparece inativo no clone. No lançamento, mira no alvo atual a partir do ponto sorteado e aplica a compensação de `WindRazorCombatGeometry` para preservar a geometria de contato do projétil legado. O primeiro inimigo ou minion elegível pode interceptar o Ki Orb. A mestre calcula o dano. Depois do disparo, a expiração do clone não interrompe o voo.

`RenewingMistChannel` redesenha o percurso em `postupdate`, com extremidades e pulsos de atlas. `combatNow` controla o fluxo visual e o perfil gráfico ajusta os detalhes. A cura é independente do desenho.

### Magia natural
`natureVisuals` registra névoa, cura, mordida e garras. `Heal(target)` sincroniza posição, profundidade e luz opcional em `postupdate` após a física, inclusive no uso pela Taça de Rokmora e por `Creature.onHealFx`. O descarte remove listeners do alvo e da cena. A névoa e a mordida ficam fixas no mundo. `BearCleaveFx` usa os limites lógicos e o progresso do contador da Helyna, sem colisão ou relógio próprio.

### Melo e luz sagrada
`Holybolt` reproduz o atlas de voo com ida e volta e gira com a velocidade. `HolyCombatGeometry` reduz a arte e centraliza o círculo na âncora, com diâmetro independente da escala visual. `fire` vincula cada disparo ao alvo original de Melo; `canHit` ignora outras criaturas e invocações antes de registrar o contato. O voo é linear e pode errar se o alvo sair do caminho. Um lançamento direto por `fireAtAngle` remove o vínculo e permite contato livre. O contato segue por `Projectile` até `onAttackLand`; parede, interceptação, limite de voo e fim de rodada usam o descarte comum. `Projectile.addLightEffect` solicita uma luz dourada pulsante no centro visual do disparo. A luz compartilha o orçamento dos demais efeitos e pode ser revogada durante o voo sem interromper o ataque.

`HolyHeal` mostra uma bênção fixa no ponto de cada cura. Healing Prayer e o trait Holy criam a bênção após curar; o voto traseiro de Lalatina a cria antes. As curas permanecem independentes inclusive quando coincidem. `FxSprite` controla reprodução, orçamento de luz e limpeza. Interromper a animação não altera a vida do aliado.

### Necromancia
`DarkSlashFx` acompanha o alvo do ataque de Zairon ou de cada acerto de Unending Despair. `MagicCircleFx` fica no ponto resolvido por `Summon.summon` para Zairon e Skeleton Necromancer ou na posição do portador ao ativar Talisman Of Ascension. Apenas o círculo pede luz dinâmica; revogá-la interrompe o tween sem interromper a animação. `FxSprite` e `FxLifecycle` liberam os efeitos ao terminar, interromper ou voltar à preparação. O ataque, a invocação e os itens resolvem suas regras independentemente dos clipes. O fim do selo não remove a criatura.

### Flechas em atlas
`Arrow` compartilha `fx-arrow` entre Laherce (inclusive cada trajetória da saraivada), Nala, Helyna humana, Vania e Skeleton Archer. O clipe segue a velocidade, sem governar o voo. `ArrowCombatGeometry` aplica a variante básica ou ampliada de Piercing Shot depois da escala nativa e reconstrói o círculo Arcade e seu deslocamento no mundo. Na parede, a flecha para no primeiro quadro, sem rastro, antes do fade comum.

`SoulKnife` usa `fx-soul-knife`. `SoulKnifeCombatGeometry` preserva o círculo legado em coordenadas do mundo após a aplicação da escala e da âncora. A lâmina acompanha a velocidade atual, conserva a última orientação quando para e repousa no primeiro quadro durante o fade na parede. A luz psíquica usa o orçamento da cena; o rastro já faz parte do atlas. `Freud.landAttack` mantém o acerto, o crítico e o escudo da Mente Afiada. Mente Ágil muda o próximo ataque sem redirecionar as lâminas em voo.

Em WebGL, `Arrow` conserva o pipeline de iluminação herdado de `Projectile` durante o voo e o fade na parede. Cada flecha recebe a luz ambiente e dos efeitos próximos sem ocupar uma vaga do `LightBudget`. A Vania seleciona `fx-silver-bolt` independentemente da variante física e pede uma luz opcional. `Arrow.preUpdate` acompanha a luz enquanto disponível. Na parede, a flecha mantém o primeiro quadro do atlas escolhido e `Projectile` libera a luz. Canvas exibe o brilho e o rastro incorporados à textura.

### Projectile Lifecycle And Safety
A classe base `Projectile` estende Arcade Sprite e ignora a gravidade. Ela assegura que um mesmo alvo não receba danos múltiplos no mesmo frame de sobreposição mantendo um conjunto `alreadyOverlaped`.

O ciclo de vida é centralizado em `ProjectileLifecycle` (sem Phaser, com agendador injetado — na cena, `scene.time`):

*   **Descarte único:** colliders, overlaps, listener de `gamestate` no EventBus, luz (listener de `update`, tween e `removeLight`) e o tween de fade são registrados como disposers. `destroy` é idempotente: o primeiro chamado executa cada disposer uma vez e remove os timers; chamadas seguintes não fazem nada. A saída dos grupos (`scene.projectiles`, `scene.perRoundFx`) fica com o próprio Phaser, que remove o membro no evento de destroy; remover manualmente durante `Group.clear` pularia membros vizinhos.
*   **Lançamento comum:** todo disparo passa por `fireAtAngle(angle, startX?, startY?)`; `fire(target)` apenas calcula o ângulo. Ricochetes (`HolyShield`), rajadas (Volley of arrows da Laherce) e `PoisonBubble` usam o mesmo caminho. Um projétil já descartado não decola de novo, e um lançamento fora do estado `fighting` descarta o projétil, então disparos atrasados por `delayedCall` não atravessam para a rodada seguinte.
*   **Bolha do Lucio:** `PoisonBubbleFx` posiciona a película e a luz no centro do círculo Arcade em `postupdate` e deposita gotas por distância conforme o perfil gráfico. O descarte do projétil libera o voo e o rastro. Parede ou alvo iniciam `PoisonBubbleBurstFx` uma única vez antes dos gatilhos de contato. Se a retaliação encerrar a rodada, a ruptura aguarda a renderização ou o descarte do andar. Expiração e interceptação não produzem ruptura.
*   **Limite de voo de segurança:** cada perna de voo arma um único timer cuja duração deriva da diagonal da câmera, de uma folga e da velocidade no momento do disparo (`projectileFlightLimitMs`). Rearmar substitui o timer anterior. Ao expirar, o projétil é destruído mesmo com o combate em andamento; isso cobre tiros desviados ou presos em efeitos de puxão.
*   **Acertos:** o overlap só resolve dano enquanto o projétil está vivo, ativo e a cena está em `fighting`.
*   **Fim de rodada:** qualquer mudança de `gamestate` destrói os projéteis vivos; `clearFloor` (troca de floor e reset do jogo, que não muda `gamestate`) destrói o que estiver em `scene.projectiles` e em `scene.perRoundFx`.

### Wall Policy
O collider de parede age uma única vez por projétil. A política vem de `destroyOnWallHit` (`resolveWallPolicy`):

*   **destroy:** FX de impacto e destruição imediata. É o caso de `IceShard` (estilhaça), magias, ricochetes e perfurantes que terminam na parede (`EarthDrill`, tiro grande do Reno, `DarkCleave`).
*   **stick:** `Arrow` e `SoulKnife` ficam cravados: FX de impacto, velocidade zerada, body desligado, overlaps e luz descartados, objeto inativo e movido de `scene.projectiles` para `scene.perRoundFx` (escudo da Edno e buraco negro do Robilton o ignoram, e a limpeza do floor ainda o descarta durante o fade). Um fade curto acompanha a permanência e o timer de permanência destrói o objeto.

Perfurações e ricochetes são preservados: quem perfura sobrescreve `onHit` sem destruir; quem ricocheteia relança pelo caminho comum.

### Animation Keys
Cada classe de projétil ou FX usa uma chave de animação própria. O voo de `HolyShield` e o anúncio de `HolyShieldFx` também usam texturas independentes. O atlas de voo contém o giro e o rastro local; a velocidade do Arcade orienta o conjunto e a luz acompanha o sprite em `postupdate`. `configureHolyShield` fixa os limites de contato em unidades de mundo após a compensação de resolução. O escudo aceita overlaps com inimigos e minions no percurso e mantém o registro de atingidos entre relançamentos.

### FX Lifecycle
`FxSprite` termina ao completar a animação, quando a animação é interrompida antes de completar (`animationstop`, via `onAnimationInterrupted`) e também quando a rodada volta para `idle`. Essas condições ficam em `FxLifecycle` (`src/game/fx/FxLifecycle.ts`, sem Phaser), que delega os recursos a um `Lifetime` interno: escuta `gamestate` no EventBus, mantém o timer opcional de `setMaxLifetime`, o listener de `move` do alvo seguido e os recursos registrados por `addLightEffect` via `registerLightResources` (luz, tween e listener de `update`). No destroy, `release` remove tudo uma única vez.

### Combat Resolution
Projéteis transferem a responsabilidade do cálculo final e da emissão de acerto para o atirador original através da chamada a `owner.onAttackLand(damageType, target)`. A emissão de acerto deve acontecer uma única vez por impacto, porque `onAttackLand` já executa o fluxo de `onHit` do atirador. Acertos em paredes desencadeiam efeitos visuais de parede através da cena.

### Registered Visuals
`EffectVisualRegistry` carrega os atlas PNG + JSON do FX Rig. Cada animação respeita o clipe e a origem de seu atlas.


### Freezing Nova

`FreezingNovaFx` amostra o atlas radial registrado em `iceVisuals` pelo progresso de cada onda de Ymir. A escala acompanha o raio real em coordenadas de mundo, com centro fixo no lançamento. O sprite pertence a `perRoundFx` e usa `FxLifecycle`, sem corpo físico, luz própria ou relógio independente. `ColdHit` destaca o contato e `Freeze` administra a prisão compartilhada de `Frozen`, inclusive após a morte do conjurador. Enquanto Ymir estiver vivo, sua passiva concede escudo e cria um pulso de `MagicShieldFx` em sua posição atual a cada inimigo que ele congela, sem bloquear mana. O pulso pertence a `perRoundFx`.

### Feedback de proteção mágica

Armored Skeleton, Ymir, Jacrost e o voto frontal de Lalatina instanciam `MagicShieldFx` na posição de cada destinatário. A chave `magic_shield` resolve o atlas `magic-shield` pelo `EffectVisualRegistry`. Cada pulso usa a escala do chamador, não segue o alvo e termina pelo ciclo normal de `FxSprite`, independentemente das outras ativações. `CreatureCombat` controla ganho, absorção e quebra; o desbloqueio da mana continua nas habilidades. O clipe não cria área de bloqueio ou luz dinâmica.

### Fire Atlases
`Fireball`, `FireHit` e `Explosion` usam o FX Rig (`docs/fx-rig.md`, `pnpm atlas:fx`). `EffectVisualRegistry` centraliza o preload e a reprodução. `FireCombatGeometry` mantém os corpos no mundo independentes do recorte e da resolução. A Fireball acompanha a velocidade; FireHit apenas indica contato. A Megumin captura o alvo antes do dano direto; `ExplosionDamageWindow` exclui esse alvo, deduplica secundários entre grupos por conjuração e fecha a colisão pelo relógio de combate. Fumaça pode continuar sem dano; interrupção encerra tudo.

`Fireball` aceita uma escala visual por instância. Ela multiplica a escala do atlas antes de `applyFireBounds`, mantendo o corpo centrado no núcleo e com dimensões mundiais constantes. Banguela usa uma escala menor nos dois disparos; os demais consumidores mantêm a escala original.

Banguela usa `fireVisuals.flamingOrb` na preparação sem física. O projétil oculto fornece a luz opcional e assume o voo na mesma âncora quando o timer autoriza o lançamento.

`Projectile` e `FxSprite` usam o primeiro quadro registrado para o corpo nascer com o tamanho correto.

### Types Of Projectiles
*   **Linear:** Disparos de linha reta (`Arrow`, `Fireball`, `IceShard`, etc.) voam até o alvo ou limite. Variam majoritariamente em velocidade, animação, tipo de dano e iluminação.
*   **Piercing slash:** `DarkCleave` toca `necromancyVisuals.cleave` em loop. `configureDarkCleave` preserva o círculo Arcade original para interceptação externa, inclusive seu deslocamento em relação à âncora. A colisão com criaturas varre o deslocamento entre frames, limita o percurso à primeira parede e aplica o fluxo de dano da habilidade de Clover uma única vez por inimigo ou minion. A morte do alvo original não interrompe o voo; encerramento de combate, morte ou destruição do dono e shutdown da cena limpam o disparo e seu rastro.
*   **Snowball:** o `Projectile` invisível mantém textura física própria e o contato frio. O sprite do FX Rig recebe a iluminação da cena, segue a origem após o passo Arcade e aponta no sentido da velocidade. Giro e pó já estão no atlas. `ProjectileLifecycle` libera o sprite, o listener de `postupdate` e a iluminação ao fim do voo, mesmo quando o conjurador já morreu.
*   **Bounce:** `HolyShield` consulta `getRemainingTargets()` após o impacto, redireciona o voo para o inimigo ativo mais próximo e desconta um ricochete.
*   **Eletricidade:** a cadeia de Statikk e Rodolfo é instantânea, sem corpo de projétil (ver `game-creatures.md`). `Game.onHitFx` centraliza `LightningHit` para as fontes elétricas. O clarão pertence a `perRoundFx` e não resolve dano.
*   **Status Imbuement:** Alguns projéteis aplicam debuffs paralelos ao acerto. Por exemplo, versões aprimoradas do `HolyShield` geram e aplicam um `Dot` passivo nos alvos atingidos.

### FX Sprites And Area Effects
`FxSprite` é a base dos efeitos animados. Ele se limpa quando a rodada volta a `idle` por meio de um listener de `gamestate` no EventBus que é removido no `destroy`, mesmo quando o efeito termina antes. Overlaps de área devem ser criados com `addOverlap`, que registra o collider em `colliders` para que seja destruído junto com o efeito; overlaps criados diretamente pela física ficam no mundo após o efeito sumir.

`Blizzard` registra `addOverlap` no time adversário do conjurador e nos minions desse time, inclusive quando a tempestade começa sobre uma invocação. Cada tempestade acompanha separadamente os contatos de dano e de gelo: um clone que herdou seu `Freeze` ainda recebe o próprio `Dot` frio ao entrar, sem renovar o gelo. A casca acompanha linearmente a escala do alvo, inclusive no deslocamento vertical.

A tempestade tem expiração própria baseada na duração do dano configurada pelo conjurador, contada a partir da criação. A janela usa `combatDelta`, no mesmo relógio dos status em `Creature.selfUpdate`, inclusive na prorrogação. O fim da tempestade não depende dos efeitos aplicados nos alvos: ela termina mesmo sem atingir ninguém, devolve os colliders do mundo ao valor anterior e libera o channeling ou os locks do conjurador uma única vez. Como efeito persistente, continua ativa se o conjurador morrer até expirar ou a rodada terminar.

`iceVisuals` registra os atlas de `IceShard`, `ColdHit`, `Blizzard` e `Frozen`. O corpo do disparo comum e o do disparo ampliado do Reno são independentes do recorte visual. `ColdHit` sinaliza dano, sem aplicar condições. Os `Freeze` sobrepostos compartilham uma prisão por alvo, que acompanha posição, escala e profundidade após a física e é liberada com a última condição. A animação de formação não controla o tempo de congelamento.

O tiro especial de Reno seleciona `iceVisuals.renoLance` na construção de `IceShard`. `enlarge` compensa o pivô e reaplica `largeShardBounds` depois da escala. A ruptura glacial complementa o `ColdHit` em cada contato aceito pela perfuração. O rastro é parte da animação e termina com o projétil. A carga e os clarões são sprites sem corpo em `perRoundFx`.

## Fixes

- Liberação de efeitos temporários: `Blizzard` não registrava seus overlaps no ciclo do `FxSprite` e só terminava quando um `Dot` aplicado expirava; sem alvos atingidos, o efeito, os colliders e o channeling do conjurador ficavam ativos. Também foi corrigido o listener de `gamestate` do `FxSprite`, que era consumido pela primeira mudança de estado e não era removido no `destroy`.
*   **Flechas da Laherce e projéteis parados nas paredes:** a rajada criava, por flecha, um timer em loop que nunca era removido, e Arrow, IceShard e SoulKnife paravam na parede ainda ativos, com luz e capazes de acertar quem passasse até o fim da rodada. Agora a rajada usa o lançamento comum, todo voo tem limite de segurança, a parede segue a política por tipo e o descarte é centralizado no ciclo de vida. Também foi corrigido o acúmulo de timers a cada ricochete do `HolyShield`. Cobertura: `ProjectileLifecycle.test.ts`, `ProjectileFlight.test.ts` e `LaherceVolley.test.ts`.
*   **Pendente de conferência visual no jogo:** o fade da flecha cravada na parede e a leitura visual da rajada não foram vistos em navegador; os testes cobrem apenas contagens de recursos, trajetória e impactos.

## Contato de veneno

`Game.onHitFx` usa `PoisonHit` para o tipo resolvido `poison`, inclusive em pulsos, drenagem de Frank e contatos por coordenadas sem alvo. `PoisonAttack` indica somente a aplicação de Lizwan. Ambos usam `poisonVisuals` do FX Rig e o ciclo de limpeza de `FxSprite`; só a aplicação pede luz ao orçamento da cena. A reprodução independe dos status, projéteis e áreas que originaram o contato.
### Contato sagrado

`Game.onHitFx` cria um `HolyHit` por evento `holy`, inclusive em paredes, interceptações e absorções que preservem o elemento. Ricochetes e dano adicional de Smite mantêm seus próprios eventos. A estrela do atlas fica na posição informada mesmo após a morte da vítima; `FxSprite` e `perRoundFx` encerram a animação e liberam o pulso opcional de luz. O descarte sem contato e as curas não disparam o efeito.

Em paredes e interceptações, o contato sagrado inclui o deslocamento que o Arcade ainda vai aplicar ao sprite no `postUpdate`, preservando o deslocamento original da hitbox. Quando o golpe encerra a rodada, `HolyHit` aguarda a renderização da cena antes da limpeza. A troca de andar continua liberando o efeito mesmo se a renderização for omitida.

## Luna — Aljava Celestial

LunarArrow representa o tiro de arco, o orbe e as flechas Holy de Luna. LunaQuiver usa tempo de combate e apenas as extras podem mudar de alvo. Cada extra aplica o dano capturado com crítico independente, sem a dispersão nem os efeitos do ataque básico.

Quando Luna morre, a Aljava cancela as flechas extras. A flecha e o orbe básicos já lançados continuam até o contato ou a limpeza do combate, inclusive ao retomar um checkpoint da Aventura com Luna morta. A confirmação de contato escolhe um único som para a flecha arcana: bloqueio ou absorção têm prioridade sobre `holyTouch`.

No cooperativo, AdventureProtocol compacta as posições e os quadros das flechas arcanas e impactos lunares. O convidado reconstrói o rastro a partir do movimento interpolado. Se a mensagem ainda exceder o limite do canal, o quadro leva uma amostra desses visuais distribuída pelas salvas. O anfitrião resolve todos os projéteis, inclusive os que ficaram fora da amostra.

No impacto da Aljava, `AdventureCombatEvents` acumula as notificações de dano por alvo, origem e tipo até a próxima captura. O convidado recebe o número acumulado e cada som de contato distinto em lotes de controle, com a sequência atribuída no envio. Somente os `HolyHit` de origem `lunar-quiver` entram no orçamento visual da salva e compartilham a configuração de luz, preservando o tempo de cada emissão. Os demais impactos sagrados mantêm seus dados completos.

Cada flecha continua podendo curar pelo efeito da Arcane Gunblade. O anfitrião agrupa apenas os avisos sonoros dessas curas por portadora e aliado beneficiado em cada quadro de estado. As curas dos ataques básicos seguem pelo fluxo individual.

A Aljava procura substitutos dentro do alcance efetivo de ataque, medido da posição de cada flecha. Se a vítima já saiu do andar ao salvar, a flecha arcana guarda o alvo nulo e refaz a busca na retomada, conservando a fase e o tempo restante. Os segmentos do rastro amostram o caminho após a física e são descartados com a flecha.

## Silvano

`NatureBolt` especializa `Arrow` para o ataque básico de Silvano. Sai do cajado, usa a colisão física de flecha e tem áudio e atlas próprios. `AdventurePendingCombat` reconstrói o disparo do druida.

## Neryssa — Maré da Vida

`WaterOrb` usa a variante de Neryssa no ataque básico. A Maré viaja sem collider: `LifeTideRules` calcula percurso e seleção, `LifeTide` resolve a chegada e o empurrão após a física, e `LifeTideFx` reaproveita sprites ao longo do rastro. O contato identifica vítima e conjuradora. A bolha acompanha o aliado em postupdate.

## Legião dos Caídos

`FallenLegionFx` reaproveita imagens por conjuração. Guarda, lança, partículas e estrelas usam atlas registrados; a geometria lógica controla tanto a posição quanto o alcance da estocada. O fim do clipe não determina o dano.

Desde a conjuração parada, corpo, lança e fragmentos seguem a profundidade dos pés de cada soldado. Na Torre vale a linha da grade da arena, limitada à linha mais próxima nas margens jogáveis. Na Aventura vale a altura no mundo convertida para a mesma escala das criaturas. A oscilação da arte e o deslocamento do general não entram nessa conversão.

### Kirido

Projéteis básicos consultam a defesa individual no contato, pelo `onAttackLand` padrão ou antes de `beginBasicHit` nos contatos personalizados. A esquiva mantém a carga do próximo acerto e respeita o descarte do projétil. Um veneno aplicado por contato só consulta a defesa na colisão; pulsos posteriores ficam fora dela.

### Filomena

`FilomenaProjectile` especializa Arrow. Preserva a vítima do lançamento antes de aplicar contato; o dardo segue o básico e o cuspe carrega a potência da conjuração. `configureSilk` converte o raio de mundo e posiciona o círculo no núcleo do atlas.
