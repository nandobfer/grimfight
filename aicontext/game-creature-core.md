# Game Creature Core

## Features

### Creature
`Creature` é a base de toda unidade combatente do jogo. Personagens jogáveis, monstros e minions reutilizam essa classe para stats, combate automático, movimento, alvo, itens, status effects, auras, augments, UI interna e efeitos visuais.

Cada unidade pode ser uma criatura de encontro, uma invocação vinculada a um master ou uma cópia temporária de clone. O flag `isClone` marca clones de combate, como as cópias de divisão de slime, e `master` marca invocações e minions. Regras que contam apenas criaturas de encontro devem ignorar unidades com master ou com `isClone` ativo.

### Construction
O construtor consulta `CreatureVisualRegistry` para decidir textura e frame inicial, copia o perfil estático resolvido da classe (`resolveCreatureProfile(new.target)`) para os atributos base da instância e só então registra sprite e physics na cena, cria animações, inicializa barras de vida e mana, configura corpo físico e aplica pipeline visual. Toda instância é um combatente completo; não existe mais modo data-only.

### Static Profile
Os atributos base (`base*`) e o `abilityName` de cada classe ficam em `static profile` (`src/game/creature/CreatureProfile.ts`). Cada classe declara só os valores que muda, e o perfil resolvido junta a cadeia de herança de `Creature` até a classe concreta (por exemplo `Creature` → `Monster` → `Skeleton` → `SkeletonPyromancer`). Subclasses não declaram esses atributos como campos de instância: um inicializador de campo rodaria depois do construtor de `Creature` e sobrescreveria o perfil.

As fórmulas puras do mesmo módulo são a fonte única usada pela instância viva e pelas definições leves: cálculo dos stats de round a partir da base, passo de nível de personagem (aplicado nível a nível) e escala de monstro para CR (atributos e tamanho). Consultas de dados (loja, fusão no banco, CR, planejamento de encontro) usam `CharacterDefinition` e `MonsterDefinition` e não constroem combatentes.

### Stats And Refresh
`calculateStats` deriva os stats atuais a partir dos valores base (via `computeCreatureStats`) e reseta shield. `calculateSpeeds` mantém velocidade e attack speed separados para permitir overrides por subclasses.

`reset` começa expirando os status effects pelo caminho único `expireStatusEffects` e só depois recalcula stats, para que restaurações de atributos nunca sobrescrevam os valores recém-calculados. Em seguida restaura vida e mana, limpa locks, alvo, rotação, alpha e estado de movimento, devolve a possibilidade de ser alvo e reposiciona itens equipados e a UI interna.

`expireStatusEffects` percorre uma cópia dos status ativos e expira cada um (restauração de atributos, FX e ouvintes de vida liberados) antes de esvaziar a coleção e o registro de conditions. É usado por `reset`, por `die` e pelo encerramento de batalha da cena.

`refreshStats` protege contra reentrada com `isRefreshing`, executa reset e reaplica itens, augments e auras dentro de um bloco com cleanup garantido do estado de refresh.

### Modifiers
Itens são reaplicados por `item.reapply`, que remove a aplicação anterior (cleanup e escopo) antes de aplicar de novo.

`resourceScopes` (`src/game/tools/ResourceScopes.ts`) guarda os recursos de modificadores da criatura, um escopo `Lifetime` por fonte (`item:<id>`, `trait:<nome>`, `aura:<id>`). Renovar uma chave descarta o que o registro anterior possuía; liberar é idempotente e só remove os handlers exatos registrados, nunca listeners de terceiros. `destroy` chama `releaseModifiers` (itens, auras e, em `Character`, traits ativas) e depois libera todos os escopos, uma única vez; um segundo `destroy` é ignorado. Listeners de input da criatura ficam em `inputListeners`, liberados por `clearMouseEvents` sem afetar outros listeners dos mesmos eventos. Augments vêm do time do próprio combatente ou do time do master quando a criatura é minion. Auras podem vir da própria criatura, do time e do time do master.

Esse contrato evita acúmulo indevido de bônus entre rounds, refreshes e mudanças de composição.

### Channeling And Locks
`startChanneling` trava ataque, mana e movimento. `stopChanneling` libera esses mesmos locks. Subclasses usam esse contrato para habilidades canalizadas, dashes e efeitos temporários.

Os locks também são respeitados por movimento, ataque, regeneração de mana e conjuração para preservar o ciclo de combate automático.

### Targeting And Movement
`getEnemyTeam` escolhe o time adversário com base no time da criatura ou do master. `newTarget` limpa movimento, entra em idle, escolhe o inimigo mais próximo e atualiza direção.

`getClosestEnemy` e `getFartestEnemy` ignoram inimigos inativos ou não alvejáveis e percorrem o time e as invocações sem criar listas, comparando distâncias ao quadrado (`TargetDistance`); `isInAttackRange` também compara ao quadrado. `moveToTarget` caminha em direção ao alvo quando a criatura pode se mover. `avoidOtherCharacters` ajusta o deslocamento para reduzir colisões e aglomeração consultando só os vizinhos do índice de proximidade da cena; o contrato completo está em `aicontext/game-movement.md`.

`teleportTo` sincroniza sprite, body e evento de movimento. `dashTo` usa tween e emite movimento ao completar. Teleporte, dash, salto (`pounceToTarget`), morte, revive e reset chamam `markMovedOutsidePhysics`, que reindexa a proximidade e força uma nova decisão de desvio. `removeFromEnemyTarget` limpa referências de inimigos que estavam mirando a criatura e pode torná-la temporariamente não alvejável.

`taunt` força uma criatura ativa a mirar a própria criatura que provocou o efeito, desde que essa origem esteja ativa e alvejável. O método também interrompe o movimento atual do alvo e recalcula a direção visual para reutilização por habilidades de controle.

### Facing And Animation
`updateFacingDirection` calcula a direção visual a partir do alvo. `getOppositeDirection` fornece a direção inversa para posicionamentos ao redor de alvos.

`createAnimations` usa uma definição visual registrada quando existir; caso contrário, extrai animações do spritesheet padrão. As animações de criatura são definições compartilhadas por visual: `extractAnimationsFromSpritesheet` (e as definições Atlas, procedural e `RagnarokMonster`) registram cada ação e direção uma única vez no gerenciador global da cena (`scene.anims`) por `CreatureAnimationLibrary`, com chave `<identificador>-<ação>-<direção>`. Cópias do mesmo visual reutilizam a definição; variantes (formas da Helyna, texturas de ataque especiais) usam identificadores próprios, e uma chave repetida com outra configuração lança erro.

`onAnimationFrame` resolve a animação no sprite ou no gerenciador global e a toca com configuração própria da instância (frameRate pela velocidade de ataque, sem repetição); progresso, velocidade e eventos ficam no `AnimationState` de cada sprite. Nenhum código altera o objeto de animação compartilhado. Se a animação não existir, o callback e a limpeza rodam na hora para a unidade não ficar presa atacando.

### Combat
`startAttack` valida estado de ataque, casting, alvo, locks e frozen antes de iniciar a animação de ataque. O impacto chama `landAttack`, que por padrão delega para `onAttackLand`.

`calculateDamage` aplica crítico e variação de dano conforme a configuração atual da criatura. `onAttackLand` resolve dano contra o alvo e chama `onHit`. `onHit` concede mana ao alvo e ao atacante e emite o evento de pós-ataque.

### Damage Healing And Shield
`takeDamage` resolve armor, true damage, block, shield, dano em vida, damage text, hit FX, lifesteal, morte e eventos de dano. Quando shield é consumido completamente, emite `shield-broken`.

Entre batalhas (estado `idle`), `takeDamage`, `heal` e `gainShield` ignoram a chamada (`isOutOfBattle`): nenhum callback que sobrou da batalha anterior altera vida ou escudo.

`heal` respeita criaturas inativas, limita a vida ao máximo, atualiza UI e emite evento quando existe fonte de cura. `gainShield` limita o shield ao máximo de vida, atualiza UI, registra cura de shield no damage chart quando aplicável e emite evento.

### Mana And Casting
`gainMana` respeita `manaLocked`, atualiza UI e inicia conjuração quando a mana chega ao máximo e a criatura pode castar. `regenMana` converte delta de update em ganho de mana (helper puro `calculateResourceRegen`) e não roda durante casting.

`startCastingAbility` zera mana, atualiza UI, chama `castAbility` e só emite o evento de cast quando a habilidade não aborta explicitamente. Subclasses implementam a habilidade concreta sobrescrevendo `castAbility` e podem sinalizar abortos sem publicar gatilhos de traits.

### Resource Modes
Mana é o recurso padrão de toda criatura. Criaturas específicas podem trocar temporariamente para modos alternativos de recurso, como rage ou energy, substituindo a cor e o preenchimento da barra interna sem alterar o contrato padrão das demais unidades.

Rage é abastecida por dano recebido enquanto a criatura está nesse modo. Energy regenera passivamente durante combate enquanto a criatura não está conjurando. Ganhos de mana são ignorados fora do modo de mana para evitar loops entre recursos e casts automáticos indevidos.

### Death And Wipe
`die` ajusta pose final, expira os status effects pelo caminho único, para movimento/animação, desativa a criatura, reduz depth, executa FX de morte, esconde UI e emite eventos de morte para time e listeners locais.

`wipeCheck` encerra a rodada quando o time relevante foi eliminado, considerando o caso de minions vinculados a master. `revive` restaura estado ativo mínimo e ressincroniza UI e depth.

### Items
`getMergeResult` identifica receitas válidas entre item recebido e componentes já equipados. `tryMerge` cria o item completo, remove componentes do inventário local da cena, destrói sprites antigos, reposiciona o item resultante e reseta tooltip.

`equipItem` aplica regras de slots e Thief's Gloves, transfere item de usuário anterior quando necessário, adiciona o item ao set da criatura, atualiza `user`, refresca stats quando apropriado e registra sync de posição no evento de movimento.

`unequipItem` remove o item, executa `removeFrom` (cleanup e escopo), refresca stats quando apropriado, remove listener de movimento e ressincroniza itens restantes.

### Auras And Status Effects
`addAura` aplica imediatamente a aura na criatura. `removeAura` chama `aura.removeFrom` (cleanup e escopo) antes de remover a aura do set local.

`selfUpdate` atualiza depth, mana e todos os status effects ativos. Se a vida chega a zero enquanto a criatura está ativa, a morte é resolvida antes do restante do update.

### UI And FX
`resetUi`, `updateCharUi` e `destroyUi` controlam barras internas de vida e mana. Hit FX, heal FX, glow temporário, aura glow e death FX ficam no lado Phaser da criatura e devem ter cleanup quando criam listeners, tweens ou objetos persistentes.

`addGlow` (usado pela aura escura dos chefes) guarda o FX de glow e seu tween pulsante infinito em um `Lifetime` (`src/game/tools/Lifetime.ts`) ligado ao `destroy` da criatura. `removeAuraGlow` libera esse `Lifetime`, e chamar `addGlow` de novo libera o anterior antes de criar outro, então criar e destruir chefes repetidamente não acumula tweens.

`Lifetime` é o utilitário puro (sem Phaser) para efeitos temporários: agrupa tweens, timers, sprites, colliders e listeners, libera tudo uma única vez em ordem inversa e pode se ligar a eventos do dono (`destroy`, `died`) ou de um emissor (`gamestate`), removendo os próprios listeners ao liberar.

### Update Loop
`update` ignora lógica de combate durante `idle`. Durante combate, mantém UI posicionada, busca novo alvo quando necessário, executa lógica com alvo e roda `selfUpdate`.

O `time` e o `delta` recebidos por `update` são tempo de combate: `CreatureGroup.preUpdate` troca o delta bruto do Phaser pelo do `CombatClock` da cena, então regeneração, status effects, canalizações e acúmulos de período nos overrides acompanham a velocidade do jogo junto com timers, física e animações. Pulsos periódicos em overrides usam `consumePeriodicTicks` para não perder nem acumular pulsos conforme a taxa de quadros.

O contrato central é manter regra de combate em `src/game`, preservar o ciclo `idle` e `fighting`, e evitar trabalho desnecessário ou vazamentos no loop de update.

## Fixes

- Fim de status no reset e na morte: `reset` e `die` esvaziavam a coleção de status sem expirá-los, deixando ouvintes de vida, FX de conditions e bônus aplicados vivos; na rodada seguinte a morte da criatura disparava a expiração antiga e restaurava valores velhos. Agora ambos expiram tudo antes de limpar.
- Liberação de efeitos temporários: o tween de brilho criado por `addGlow` não era guardado nem parado; `clearFX` removia o FX mas o tween infinito permanecia no `TweenManager`, acumulando um tween a cada chefe criado e destruído.
