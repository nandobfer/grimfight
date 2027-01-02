# Game Creature Core

Na morte de um personagem real em combate, `prepareAssimilation` captura os atributos e a postura antes da remoção de status. A confirmação ocorre após `team.emit("died")`. `AbilityCaster` associa contextos de reprodução ao combatente físico para contabilizar os resultados. A morte de Remulo suspende as contribuições e interrompe a fila; reviver recupera o repertório sem repetir rolagens.

Quando há Remulos a avaliar, o segundo argumento opcional de `team.emit("died")` consulta a elegibilidade de cada um, calculada antes da limpeza. Cleric usa essa decisão na Aventura. Ao retornar de `die()`, a memória e seus atributos já estão aplicados, inclusive durante congelamento ou outra reprodução. A animação não participa da concessão.

`Creature.control` é opcional. Na [Aventura](game-adventure.md) decide o movimento e o alvo, fornece o callback de impacto e autoriza conjuração antes de consumir mana. A Torre continua usando `newTarget`, `withTargetUpdate` e `landAttack` diretamente. Os dois modos passam por `selfUpdate` e pelo relógio de combate.

## Interrupção por congelamento

`Creature.frozen` coordena as transições. Na entrada, `CreatureAnimator` pausa a instância e remove os ouvintes do golpe pendente. O evento local `frozen` encerra preparações e deslocamentos vinculados à unidade. Cada operação libera suas próprias travas. O golpe interrompido perde o impacto e preserva bônus ainda não consumidos. Projéteis disparados, áreas e invocações já criadas seguem ativos.

Durante o gelo, `selfUpdate` mantém morte, profundidade e status. Na retomada, `regenMana` verifica a barra cheia mesmo sem ganho adicional, respeitando vida, estado de combate, recurso e travas. Uma conjuração interrompida não devolve a mana gasta.

## Features

### Creature
`Creature.abilityPower` expõe o AP efetivo para habilidades e interface. Ganhos e perdas usam `addStatValue` ou `addStatPercent` sobre o subtotal de `CreatureAttributes.power`. O cálculo de atributos reinicia o subtotal e as fontes de amplificação antes de reaplicar as camadas. Um clone que herda o AP efetivo como valor absoluto não herda o registro de amplificadores.

`Creature` é a base de toda unidade combatente do jogo. Personagens jogáveis, monstros e minions reutilizam essa classe para stats, combate automático, movimento, alvo, itens, status effects, auras, augments, UI interna e efeitos visuais.

Cada unidade pode ser uma criatura de encontro, uma invocação vinculada a um master ou uma cópia temporária de clone. O flag `isClone` marca clones de combate, como as cópias de divisão de slime, e `master` marca invocações e minions. Regras que contam apenas criaturas de encontro devem ignorar unidades com master ou com `isClone` ativo.

### Composição de AD

`Creature.attackDamage` é o AD efetivo, somente leitura, usado por combate, habilidades e ficha. `CreatureAttributes` aplica `addStatValue` e `addStatPercent` ao subtotal antes da amplificação. Conversões e trocas de forma usam `unamplifiedAttackDamage` para guardar e substituir esse subtotal. O clone de Chichi copia o valor efetivo sem herdar os amplificadores.

`CreatureAttackDamage` registra por fonte a parcela fixa e a amplificação final, limpa o registro ao reconstruir os atributos e mantém a soma das amplificações pronta para leitura. Com um amplificador equipado, `CreatureEquipment` adia apenas os percentuais de AD até concluir as parcelas fixas dos itens. Fontes que precisam lembrar sua contribuição, como o Talismã, registram o ganho após os percentuais comuns e antes da amplificação final. Em combate, ganhos e perdas atualizam o AD efetivo imediatamente.

### Components
A hierarquia continua `Creature` → `Character`/`Monster` → classes concretas, e os métodos públicos e protegidos de `Creature` continuam sendo a porta de entrada usada por subclasses, itens, traits, auras, projéteis e FX. Cada um desses métodos é uma fachada fina para um componente em `src/game/creature/components/`:

| Componente | Responsabilidade |
|---|---|
| `CreatureAttributes` | Stats de round a partir do perfil base, passe único de refresh com proteção de reentrada, ganho de atributo por valor ou percentual, multiplicador de nível, camadas de auras (da criatura, do time e do time do master) e de augments, liberação das auras. |
| `CreatureEquipment` | Itens equipados: planejamento e execução de transferências e fusões, prévia de fusão, regra de Thief's Gloves, intenções do jogador limitadas à preparação, posse com um único ouvinte de movimento por item, reaplicação e liberação. |
| `CreatureStatus` | Caminho único que expira todos os status effects e limpa o registro de conditions, e avanço dos status a cada quadro de combate. |
| `CreatureTargeting` | Time inimigo (pelo lado da criatura ou do master), inimigo válido mais próximo ou mais distante, provocação, abandono do alvo pelos inimigos, teste de alcance e consultas por área e por células vizinhas. |
| `CreatureCombat` | Início do ataque básico e impacto único, crítico e rolagem de dano, bônus armados por fonte para o próximo acerto, dano recebido, cura, escudo e perda de escudo. |
| `CreatureDamage` | Regras puras de mitigação, bloqueio, absorção do escudo, sobra para a vida e limites de cura e escudo. |
| `CreatureAnimator` | Animações compartilhadas por visual, idle e caminhada, toque único com quadro de impacto e limpeza, quadro de impacto por animação de ataque. |
| `CreatureFacing` | Regras puras de direção por ângulo, direção oposta e pose de morte. |
| `CreatureHud` | Barras de vida (com escudo) e de recurso: cores por recurso, redesenho, fade na morte, posição e destruição idempotente. |
| `CreatureGlow` | Brilho de aura ligado à vida da criatura, flash temporário com anel de fallback e reaplicação ao trocar o preset gráfico. |

Regras do contrato:

- Os componentes chamam pela criatura todo passo que uma subclasse pode sobrescrever (`landAttack`, `onHit`, `die`, `heal`, `takeDamage`, `calculateDamage`, `tryCrit`, `getAttackingAnimation`, `getAnimationTextureName`, `getAttackingSpeed`, `calculateAttackRange`, `getEnemyTeam`, `getClosestEnemy`, `newTarget`, `equipItem`, `unequipItem`, `attachItem`, `detachItem`, `refreshStats`). Assim os overrides de personagens e monstros continuam decidindo o comportamento.
- O estado que outras classes leem ou escrevem continua na criatura: stats, locks, `target`, `facing`, `shield`, `items`, `statusEffects`, `conditions`, `auras`, `pendingAttackBonuses`, `isRefreshing` e `attackAnimationImpactFrame`. Os componentes guardam só o próprio estado interno (quadros de impacto, brilhos, barras).
- Cada componente é criado no primeiro uso, inclusive por ganchos chamados durante a construção (como a extração de animações), e não aloca nada por quadro.
- Movimento (desvio, teleporte, dash, salto) e recursos (mana, rage, energy) ficam na própria `Creature`, sobre os serviços compartilhados `CreatureSteering`, `LegacyAvoidance`, `CombatProximity`, `TargetDistance` e `CreatureResources`.

### Construction
O construtor consulta `CreatureVisualRegistry` para decidir textura e frame inicial, copia o perfil estático resolvido da classe (`resolveCreatureProfile(new.target)`) para os atributos base da instância e só então registra sprite e physics na cena, cria animações (pelo `CreatureAnimator`), cria o `CreatureHud`, configura corpo físico e aplica o pipeline de luz. Toda instância é um combatente completo; não existe mais modo data-only.

### Static Profile
Os atributos base (`base*`) e o `abilityName` de cada classe ficam em `static profile` (`src/game/creature/CreatureProfile.ts`). Cada classe declara só os valores que muda, e o perfil resolvido junta a cadeia de herança de `Creature` até a classe concreta (por exemplo `Creature` → `Monster` → `Skeleton` → `SkeletonPyromancer`). Subclasses não declaram esses atributos como campos de instância: um inicializador de campo rodaria depois do construtor de `Creature` e sobrescreveria o perfil.

As fórmulas puras do mesmo módulo são a fonte única usada pela instância viva e pelas definições leves: cálculo dos stats de round a partir da base, passo de nível de personagem (aplicado nível a nível) e escala de monstro para CR (atributos e tamanho). Consultas de dados (loja, fusão no banco, CR, planejamento de encontro) usam `CharacterDefinition` e `MonsterDefinition` e não constroem combatentes.

### Stats And Refresh
`calculateStats` deriva os stats atuais a partir dos valores base (via `CreatureAttributes`, que usa `computeCreatureStats`) e reseta shield. `calculateSpeeds` mantém velocidade e attack speed separados para permitir overrides por subclasses.

`reset` começa expirando os status effects pelo caminho único `expireStatusEffects` e só depois recalcula stats, para que restaurações de atributos nunca sobrescrevam os valores recém-calculados. Em seguida restaura vida e mana, limpa locks, alvo, rotação, alpha e estado de movimento, devolve a possibilidade de ser alvo e reposiciona itens equipados e a UI interna.

`expireStatusEffects` (via `CreatureStatus`) percorre uma cópia dos status ativos e expira cada um (restauração de atributos, FX e ouvintes de vida liberados) antes de esvaziar a coleção e o registro de conditions. É usado por `reset`, por `die` e pelo encerramento de batalha da cena.

`refreshStats` roda um passe único pelo `CreatureAttributes`: um pedido de refresh durante outro passe é ignorado (`isRefreshing`) e o flag é limpo mesmo se uma camada falhar. O passe executa reset e reaplica itens, augments e auras; `Character` usa o mesmo passe e acrescenta as traits.

Após um passe bem-sucedido, com `isRefreshing` já desativado, a criatura emite `stats-rebuilt`. Modificadores que preservam progresso de combate usam `scope.once` nesse evento para restaurar os bônus depois de todas as camadas. Fora do refresh a aplicação é imediata.

### Modifiers
Itens são reaplicados por `item.reapply`, que remove a aplicação anterior (cleanup e escopo) antes de aplicar de novo.

`resourceScopes` (`src/game/tools/ResourceScopes.ts`) guarda os recursos de modificadores da criatura, um escopo `Lifetime` por fonte (`item:<id>`, `trait:<nome>`, `aura:<id>`). Renovar uma chave descarta o que o registro anterior possuía; liberar é idempotente e só remove os handlers exatos registrados, nunca listeners de terceiros. Listeners de input da criatura ficam em `inputListeners`, liberados por `clearMouseEvents` sem afetar outros listeners dos mesmos eventos. Augments vêm do time do próprio combatente ou do time do master quando a criatura é minion. Auras podem vir da própria criatura, do time e do time do master.

Bônus de um único acerto ficam em `pendingAttackBonuses`, uma entrada por fonte. `CreatureCombat.consumeAttackBonuses` é o ponto de consumo do ataque padrão e de `Creature.beginBasicHit` nos ataques personalizados. Exige combate em andamento e vítima ativa, viva e vulnerável. Retira as cargas antes dos callbacks, preservando novas conjurações, e revalida o impacto entre bônus e antes do dano principal. O ganho de mana vem depois. O ataque do urso prioriza o alvo original se atingido e usa apenas um contato por varredura. Efeitos secundários e habilidades não consomem cargas.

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
`updateFacingDirection` calcula a direção visual a partir do ângulo até o alvo (`CreatureFacing`), e olha para baixo sem alvo. `getOppositeDirection` fornece a direção inversa para posicionamentos ao redor de alvos.

`createAnimations` exige o atlas registrado da criatura. `JsonAtlasCreatureVisualDefinition` registra cada ação e direção uma única vez no gerenciador global da cena (`scene.anims`) por `ensureCreatureAnimation`, com chave `<identificador>-<ação>-<direção>`. Cópias reutilizam a definição; as formas da Helyna usam identificadores próprios. Uma chave repetida com outra configuração lança erro.

`onAnimationFrame` (toque único do `CreatureAnimator`) resolve a animação no sprite ou no gerenciador global e a toca com configuração própria da instância (frameRate pela velocidade de ataque, sem repetição); progresso, velocidade e eventos ficam no `AnimationState` de cada sprite. O callback roda no quadro de impacto, e ao completar ou parar a animação os ouvintes do toque são removidos e a limpeza roda uma única vez. Nenhum código altera o objeto de animação compartilhado. Se a animação não existir, o callback e a limpeza rodam na hora para a unidade não ficar presa atacando.

### Combat
`startAttack` valida estado de ataque, casting, alvo, locks e frozen antes de iniciar a animação de ataque na direção do alvo, com a variante escolhida por `getAttackingAnimation`. O impacto chama `landAttack` uma única vez por ciclo de animação; por padrão ele delega para `onAttackLand`, e unidades à distância disparam projéteis que acertam cada inimigo uma única vez.

`calculateDamage` aplica crítico e variação de dano conforme a configuração atual da criatura. `onAttackLand` consome os bônus armados, resolve dano contra o alvo e chama `onHit`. `onHit` concede mana ao alvo e ao atacante e emite o evento de pós-ataque.

Somente o impacto principal de um ataque básico recebe a origem `basic-attack` em `takeDamage`, inclusive em ataques personalizados e na colisão de projéteis. A origem independe do elemento e do nome no gráfico. Os overrides a repassam ao componente de combate. Após `damage-taken`, o portador recebe `basic-attack-taken` com dano final e agressor, inclusive se a armadura bloquear ou o escudo absorver o golpe. Golpes letais, dano silencioso e tentativas fora de combate não emitem essa reação. Bônus, habilidades e dano periódico não herdam a origem do ataque.

### Damage Healing And Shield
`takeDamage` resolve armor, true damage, block, shield (`CreatureDamage`), dano em vida, damage text, hit FX, lifesteal, morte e eventos de dano. Quando shield é consumido completamente, emite `shield-broken`.

`CreatureDamage` usa a penetração do atacante efetivo para calcular a armadura considerada em cada acerto, antes da absorção pelo escudo. A armadura da vítima não é alterada e dano verdadeiro ignora a mitigação. O recálculo de atributos zera `armorPenetration` antes de reaplicar os equipamentos.

Entre batalhas (estado `idle`), `takeDamage`, `heal` e `gainShield` ignoram a chamada (`isOutOfBattle`): nenhum callback que sobrou da batalha anterior altera vida ou escudo.

`heal` respeita criaturas inativas, limita a vida ao máximo, atualiza UI e emite evento quando existe fonte de cura. `gainShield` limita o shield ao máximo de vida, atualiza UI, registra cura de shield no damage chart quando aplicável e emite evento.

### Mana And Casting
`gainMana` respeita `manaLocked`, atualiza UI e inicia conjuração quando a mana chega ao máximo e a criatura pode castar. `regenMana` converte delta de update em ganho de mana (helper puro `calculateResourceRegen`) e não roda durante casting.

`startCastingAbility` captura as posições do conjurador e dos observadores de `capture-cast-positions` antes de gastar mana e executar `castAbility`. A captura é local à tentativa e descartada se a habilidade retorna `false`. `publishCast` emite primeiro `cast` na criatura e depois `creature-cast` na cena, passando o conjurador e as posições iniciais. A retaliação de Ragnaros usa o mesmo método. Cada conjuração confirmada é publicada uma vez; impactos, projéteis e repetições que chamam diretamente `castAbility` não publicam outra conjuração. Itens observam os eventos pelo escopo do modificador, renovado ao reaplicar e liberado ao desequipar ou destruir o portador.

### Resource Modes
Mana é o recurso padrão de toda criatura. Criaturas específicas podem trocar temporariamente para modos alternativos de recurso, como rage ou energy, substituindo a cor e o preenchimento da barra interna sem alterar o contrato padrão das demais unidades.

Rage é abastecida por dano recebido enquanto a criatura está nesse modo. Energy regenera passivamente durante combate enquanto a criatura não está conjurando. Ganhos de mana são ignorados fora do modo de mana para evitar loops entre recursos e casts automáticos indevidos.

### Death And Wipe
`die` ajusta a pose final (deitada para a esquerda ou para a direita), expira os status effects pelo caminho único, para movimento e animação, desativa a criatura, reduz depth, executa FX de morte, esmaece as barras e emite eventos de morte para time e listeners locais. `Character` também esmaece o badge de nível e publica o próprio estado para a interface.

`wipeCheck` encerra a rodada quando o time relevante foi eliminado, considerando o caso de minions vinculados a master: a morte de uma invocação com o master vivo, ou do master com uma invocação viva, não encerra a rodada. `revive` restaura estado ativo mínimo e ressincroniza UI e depth.

### Items
`getMergeResult` mostra a fusão que soltar o item aqui faria, usando o mesmo plano da transferência real, então o tooltip só anuncia fusões que vão acontecer.

`equipItem` planeja a transferência antes de consumir qualquer coisa (`planItemTransfer`): recusa por Thief's Gloves ou por slots cheios deixa o item exatamente onde estava; uma fusão remove cada componente uma vez, sem passar pela bolsa, e cria um único item resultante aqui. A execução (`applyItemTransfer`) passa pelos `attachItem`/`detachItem`/`refreshStats` da criatura. `requestEquip` e `requestUnequip` são as intenções do jogador e só valem na preparação; `Monster` as recusa sempre.

`unequipItem` remove o item, executa `removeFrom` (cleanup e escopo), remove o ouvinte de movimento, ressincroniza os itens restantes e refresca stats quando apropriado. Repetir equipar, desequipar e refresh não acumula bônus, escopos nem ouvintes.

### Auras And Status Effects
`addAura` aplica imediatamente a aura na criatura. `removeAura` chama `aura.removeFrom` (cleanup e escopo) antes de remover a aura do set local.

`selfUpdate` atualiza depth, mana e todos os status effects ativos. Se a vida chega a zero enquanto a criatura está ativa, a morte é resolvida antes do restante do update.

### UI And FX
`resetUi`, `updateCharUi` e `destroyUi` controlam as barras internas pelo `CreatureHud`: dano, cura e escudo redesenham a barra de vida com os valores atuais, e mana, rage ou energy redesenham a barra de recurso com a cor do modo. `destroyUi` é idempotente, então a limpeza do grupo, a UI do personagem e o `destroy` podem chamá-lo sem destruir duas vezes.

Hit FX, heal FX, glow temporário, aura glow e death FX ficam no lado Phaser da criatura e devem ter cleanup quando criam listeners, tweens ou objetos persistentes. `addGlow` (usado pela aura escura dos chefes) guarda o FX de glow e seu tween pulsante infinito em um `Lifetime` (`src/game/tools/Lifetime.ts`) ligado ao `destroy` da criatura. `removeAuraGlow` libera esse `Lifetime`, e chamar `addGlow` de novo libera o anterior antes de criar outro, então criar e destruir chefes repetidamente não acumula tweens.

`Lifetime` é o utilitário puro (sem Phaser) para efeitos temporários: agrupa tweens, timers, sprites, colliders e listeners, libera tudo uma única vez em ordem inversa e pode se ligar a eventos do dono (`destroy`, `died`) ou de um emissor (`gamestate`), removendo os próprios listeners ao liberar.

`destroy` descarta os auxiliares uma única vez, em ordem fixa: modificadores (itens, auras e, em `Character`, traits), escopos de modificadores e barras. Status effects e brilhos (aura, flash e anel) terminam no próprio evento `destroy` que escutam, e o Phaser remove os ouvintes do sprite, inclusive os de toques de animação ainda pendentes. Um segundo `destroy` não repete nada.

### Update Loop
`update` ignora lógica de combate durante `idle`. Durante combate, mantém UI posicionada, busca novo alvo quando necessário, executa lógica com alvo e roda `selfUpdate`.

O `time` e o `delta` recebidos por `update` são tempo de combate: `CreatureGroup.preUpdate` troca o delta bruto do Phaser pelo do `CombatClock` da cena, então regeneração, status effects, canalizações e acúmulos de período nos overrides acompanham a velocidade do jogo junto com timers, física e animações. Pulsos periódicos em overrides usam `consumePeriodicTicks` para não perder nem acumular pulsos conforme a taxa de quadros.

O contrato central é manter regra de combate em `src/game`, preservar o ciclo `idle` e `fighting`, e evitar trabalho desnecessário ou vazamentos no loop de update.

### Validation
Os testes de comportamento usam criaturas reais sobre o stub do Phaser (`__tests__/support/combatArena.ts`): `CreatureCombatFlow` (corpo a corpo, à distância e invocação: alvo, alcance, impacto único, dano, escudo, cura, morte e reset), `CreatureEquipmentCycles` (ciclos de itens sem acúmulo, bônus armados, fusão, recusas e fase de preparação), `CreaturePresentation` (barras, animações, ataque interrompido, brilho e descarte no `destroy`), `CreatureBarsBelowBag` (camadas das barras abaixo do painel aberto da mochila), `CreatureMixedRound` (rodada completa com composição mista) e `CreatureDamage` (regras puras).

Pendência aberta: conferência no jogo da composição mista antes e depois da extração (corpo a corpo com item, arqueiro, necromante com invocação e personagem evoluído contra esqueletos e um chefe), observando habilidades e invocações, evolução e badge de nível, barras de vida, escudo e recurso, eventos da interface (ficha do personagem, bolsa, Recount) e fim de rodada com recompensa. Fica pendente até a validação na prévia.

## Fixes

- Fim de status no reset e na morte: `reset` e `die` esvaziavam a coleção de status sem expirá-los, deixando ouvintes de vida, FX de conditions e bônus aplicados vivos; na rodada seguinte a morte da criatura disparava a expiração antiga e restaurava valores velhos. Agora ambos expiram tudo antes de limpar.
- Liberação de efeitos temporários: o tween de brilho criado por `addGlow` não era guardado nem parado; `clearFX` removia o FX mas o tween infinito permanecia no `TweenManager`, acumulando um tween a cada chefe criado e destruído.
- Barras no `destroy`: um monstro destruído fora da limpeza do grupo mantinha as barras de vida e recurso na cena, e um personagem destruído pelo grupo e depois por `destroy` destruía as barras duas vezes. Agora `destroy` libera as barras uma única vez para toda criatura.
- Fade das barras no `destroy`: uma criatura que morria e era destruída enquanto as barras esmaeciam (invocação limpa pelo grupo, personagem vendido) deixava o tween de fade chamando os elementos já destruídos até o fim. Agora destruir uma barra ou o badge de nível para o fade em andamento, e um novo fade substitui o anterior.
- Ouvintes de toques de animação: cada ataque deixava o ouvinte de parada registrado depois de completar, acumulando ouvintes e repetindo a limpeza numa parada posterior. Agora completar ou parar remove os dois ouvintes do toque e a limpeza roda uma vez.

## Contato básico confirmado

`onBasicContact` recebe o adversário de cada lado do golpe. `CreatureCombat` chama o gancho antes da saída por morte e do ganho de mana, inclusive quando há bloqueio. A bolha de Lucio informa o contato na colisão do básico; os pulsos de veneno ficam de fora. O gancho não substitui `basic-attack-taken`.

### Concessões de escudo

CreatureCombat consulta shieldGrant e shieldLimit do destinatário antes de notificar HUD, eventos e gráfico. A proteção existente permanece intacta. Abel converte cura sem emitir healed. A ressurreição de Deatheater atribui vida diretamente; o HUD redesenha a vida corrente.

## Legião dos Caídos

`Knight` acompanha `shield-absorbed` para consumir a proteção própria e reserva `loseShield` para retiradas externas. No cancelamento retira só o saldo restante e informa a concessão cancelada a `UnendingDespair` por `shield-cancelled`. Apenas o esgotamento agregado emite `shield-broken`. A atualização recebe o delta do relógio de combate via `CreatureGroup`.

### Kirido

`defendBasicHit` decide um contato básico individual antes das cargas armadas. O retorno ausente permite o golpe; esquiva encerra o contato; `afterParry` reduz apenas o dano principal já rolado. Áreas resolvidas diretamente por `takeDamage` continuam fora da defesa, mesmo com origem básica. `CreatureAnimator` aceita um impacto adicional por reprodução: ao virar ou retomar, considera os quadros já atravessados.

## Serginho e a Guarda Real

A Assimilação captura os subtotais de AD e AP do dono antes da amplificação final e os atributos efetivos das sombras físicas. A reconstrução de atributos reaplica o bônus capturado, sem calcular outra contribuição ou renovar o escudo.

No dano letal, `CreatureCombat` comunica a vítima ao exército do agressor antes de `die` e `kill`. Durante a Assimilação as sombras ficam inativas, sem colisão, e não causam nem recebem dano. O retorno por Deatheater só ocorre na confirmação do revive do dono.
