# Game Status Effects

`WeaponEnchantment` separa as contribuições de velocidade de `FireEmpowerment` e `DivineFervor`. Na reconstrução de equipamento, desconta apenas os bônus já reconstruídos. O Fervor pessoal alterna oração e efeito ativo na mesma instância; em `afterAttack`, consulta o AP atual de Godric e aplica dano sagrado à vítima viva sem gerar outro ataque. Expirar remove o bônus, a troca visual e os ouvintes. O tempo vem do relógio de combate.

`WoodlandBind` registra teia ou raiz no ledger de condições do alvo. Teia reduz a velocidade e raiz bloqueia o deslocamento. O congelamento usa `Freeze`. A autoridade impede reaplicação durante a janela de recuperação e restaura a duração restante em `AdventurePendingCombat`. O fim da condição limpa seu efeito visual.

Na Torre, `Creature.movementSpeed` aplica a teia (fração de `WEB_SPEED_FACTOR`) e a raiz (zero) à perseguição direta, ao desvio de obstáculos e à corrida do Saulo; o enraizado continua atacando no alcance e conjurando. Habilidades com deslocamento próprio dos monstros das masmorras (Bote, Execução real) não se movem com raiz. `Game.resetFloor` zera a janela de recuperação (`recoverUntil`) para que uma rodada não proteja a seguinte.

## Features

### Lifecycle And Cleanup
`StatusEffect` representa o tempo e ciclo de vida de modificações contínuas ou temporárias. `start()` injeta a instância na lista de statusEffects da criatura alvo e assina eventos `died` e `destroy` da criatura para limpeza prematura.
`expire()` efetiva o término da duração, removendo a si mesmo da coleção e cancelando as assinaturas.

`start()` e `expire()` são idempotentes (`isActive`): expirar de novo não restaura nem limpa nada duas vezes, e um status cancelado (`cancel()`) pode ser aplicado de novo pela mesma instância. `update` não faz nada depois da expiração.

Três vidas são distintas:
*   **Vida do alvo:** o status termina com a morte, a destruição ou o reset do alvo (`Creature.expireStatusEffects`).
*   **Vida do conjurador:** a morte de quem aplicou o status não o encerra; Dot, Hot, invocações e efeitos de área seguem até o próprio prazo.
*   **Vida da habilidade:** o efeito dura até o próprio prazo ou até o encerramento da batalha, o que vier primeiro. Todo encerramento de batalha passa por `Game.disposeRoundResources` (ver `game-scene.md`).

### Condition
Uma subclasse especializada que aplica modificadores diretos aos atributos base de uma criatura por tempo determinado. As camadas ficam no `ConditionLedger` da criatura (`conditions`), um helper puro sem Phaser: o valor base é capturado na primeira condition que toca o atributo, e o atributo sempre mostra o valor da condition aplicada por último entre as ativas.

Quando uma condition que não está no topo expira, o valor atual se mantém; quando a do topo expira, vale a próxima camada; só a última restaura o valor base. Reaplicar a mesma instância a move para o topo sem duplicar. O FX da condition é limpo uma única vez.

### Dot And Hot
*   **Dot (Damage over Time):** Acumula contagem conforme um tick rate. Ao estourar, executa rotina de cálculo de dano provindo do usuário lançador (`user.calculateDamage`) e aplica o dano contínuo marcando a fonte primária. Também expõe o dano bruto restante por helper puro para habilidades que interagem com potencial pendente de dano ao longo do tempo.
*   **Hot (Heal over Time):** De forma análoga ao Dot, invoca um tick de cura periódica, respeitando tetos e limites, curando a entidade alvo e delegando visualização.

O tempo dos status effects é o tempo de combate (`CombatClock`), entregue por `Creature.selfUpdate`. `StatusEffect.update` primeiro executa o trabalho periódico (`advance`) referente à parte do quadro que ainda cabe na vida do efeito e só depois expira, então os pulsos que caem dentro da vida do efeito não se perdem num quadro que cruza o fim, e nenhum pulso acontece na expiração nem depois dela (o pulso devido exatamente no fim pertence a um efeito que já terminou). Dot e Hot pulsam na aplicação e a cada período completo, via `runPulses` (`StatusEffect`, sobre `periodicTickOffsets` de `src/game/tools/PeriodicTicks.ts`): cada pulso roda no seu instante dentro do quadro (`totalTimePassed` vale esse instante durante o pulso), o resto do quadro é guardado para o próximo e um quadro longo (velocidade alta) entrega todos os pulsos que cobre. Assim a quantidade de pulsos depende só do tempo simulado, não da taxa de quadros nem da velocidade. Se um pulso encerra o efeito (por exemplo, mata o alvo), os pulsos restantes do quadro são descartados, e `expire` é idempotente: os callbacks de expiração rodam uma única vez, seja qual for o caminho (tempo, morte ou destruição). `start` libera o efeito para expirar de novo quando ele é reaplicado.

### Freeze
`Freeze` é uma `Condition` estrutural que aplica `frozen` pelo `ConditionLedger`. A primeira aplicação interrompe a ação e fixa corpo e pose. Sobreposições compartilham a casca de gelo e só a última expiração libera a criatura. Dano, cura, escudo, morte e avanço dos status pelo relógio de combate continuam durante o gelo.

Um projétil já disparado ainda pode atingir a vítima. `CreatureCombat.onHit` emite um único evento: `afterAttack` na ordem normal dos ouvintes ou, se o autor estiver congelado, `attack-impact` para resolver apenas o dano vinculado ao golpe, como o cone da Titanic Hydra. `gainMana` bloqueia o ganho do autor congelado. A vítima mantém sua regra normal de ganho de mana.

Após uma aplicação ofensiva, `Freeze.onApply` emite `freeze-applied` no autor (`user`), com o alvo como argumento. Cada aplicação conta mesmo quando compartilha a prisão visual com outra. Chamar `start()` novamente na mesma instância ativa não repete o evento.

`Freeze.inherit` preserva o autor e o contato da área sem emitir outro evento. Só o gelo é herdado. Se um pulso dividir o alvo durante a atualização dos status, `CreatureStatus.remainingAfterTick` desconta o quadro apenas das condições que ainda vão avançar no original: o clone começa a receber atualizações no quadro seguinte.

Mana e energia ficam constantes, inclusive diante de drenagem e de ganhos externos. A criatura ainda recebe rage por dano, mas não pode gastá-la. A regeneração perdida não se acumula. O descongelamento não lança habilidades durante a limpeza de status.

### FireEmpowerment
Status temporário usado por Melisandre para fortalecer aliados. Ao aplicar, ele aumenta a cadência e registra um gatilho de pós-ataque para causar dano de fogo calculado pela conjuradora e creditado ao aliado fortalecido.

`MelisandreFireAura` amostra o loop de `fireVisuals.empowerment` pelo tempo acumulado do status. O `postupdate` sincroniza posição, escala e profundidade após a física. `onExpire` destrói a aura; `FxLifecycle` também solta as assinaturas na destruição externa, em `idle` e no shutdown. A interrupção visual não cancela o bônus.

Ao expirar, remove o bônus, desregistra o gatilho e destrói o visual. O fim da batalha e o reset da criatura o expiram pelo caminho comum, sem ouvinte próprio de estado da rodada.

## Fixes

- Conditions sobrepostas: duas conditions no mesmo atributo dividiam um único valor guardado, e a primeira a expirar restaurava o original enquanto a outra ainda estava ativa. O `ConditionLedger` empilha as camadas por atributo.
- Tick após expirar: Dot e Hot ainda causavam um tick de dano ou cura no mesmo quadro em que expiravam. Agora só fazem tick enquanto ativos.

## Legião dos Caídos

`Stun` aplica imobilização completa pelo mesmo `ConditionLedger` de `Freeze`. Exibe estrelas douradas, sem casca, bônus de Winter ou evento ofensivo de gelo. A última camada libera movimento e ação. Na retomada, só as estrelas continuam.

### Filomena (GRI-275)

`SilkRoot` restringe apenas deslocamento pelo registro de condições. `FilomenaPoison` renova por autora, aguarda o primeiro intervalo e inclui o pulso final. `SilkEffects` encerra os efeitos da autora no fim do confronto. `Dot.derived` conserva a origem de queimaduras geradas por transmissões.
