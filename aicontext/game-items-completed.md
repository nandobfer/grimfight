# Game Completed Items

O [mapa de áudio S12](../docs/evidence/gri-251/README.md) distingue efeitos confirmados de modificadores estatísticos. Queimaduras soam na ignição; renovação e pulsos ficam silenciosos. Cura e escudo exigem ganho efetivo. Titanresolve sinaliza a passagem ao crescimento; restaurar a escala ou reaplicar atributos preserva o silêncio.

Este documento detalha o comportamento dos itens completos no jogo, focando em suas mecânicas e gatilhos, sem definir valores numéricos de balanceamento.

## Features

### Stats Puros (Sem Eventos Especiais)
Itens desta categoria apenas aumentam atributos vitais de forma direta.
*   **Adaptive Helm:** Regenera mana e concede bônus conforme a posição inicial. Na frente, aumenta a armadura e concede mana ao receber ataques. Na retaguarda, aumenta AD e AP e concede mana ao atacar. No meio, combina os dois tipos de bônus.
*   **Bluebuff:** Reduz limite máximo de mana e concede mana inicial e regen.
*   **Deathblade:** Cada cópia concede AD baseado no AD base e amplifica o AD total, incluindo o próprio bônus, outros equipamentos e ganhos temporários. As amplificações se somam antes de multiplicar o subtotal. O registro por instância é reconstruído no recálculo e removido ao desequipar ou transferir a lâmina.
*   **Evenshroud:** Reduz a armadura dos inimigos próximos via aura.
*   **Gargoylestoneplate:** Aumenta resistências com base na quantidade de inimigos focando o portador.
*   **Giantslayer:** Formado por Arco e Capa, concede armadura e velocidade de ataque. O dano do portador ignora parte da armadura atual do alvo, sem beneficiar aliados. Cópias acumulam os atributos básicos, mas não a penetração.
*   **Handofjustice:** Fornece um misto de dano, poder de habilidade e roubo de vida.
*   **Infinityedge:** Aumenta dano e chance de acerto crítico.
*   **Ionicspark:** Concede poder de habilidade e armadura fixa. Cada cópia equipada escuta `creature-cast` pelo `modifierScope` e, em combate com o portador vivo, causa dano mágico elétrico ao próprio conjurador inimigo com base na vida máxima dele. O alcance inclusivo usa as posições de ambos no início da conjuração, antes de deslocamentos da habilidade, em unidades do tabuleiro. A ativação ocorre por conjuração, independentemente dos alvos ou projéteis. `takeDamage` atribui o dano ao portador no modo `received-only`, que permite reações a `damage-taken` sem disparar gatilhos de dano causado.
*   **Jeweledgauntlet:** Permite que habilidades causem acerto crítico e aumenta poder mágico.
*   **Lastwhisper:** Reduz armadura de inimigos ao aplicar dano físico.
*   **Quicksilver:** Fornece imunidade a controles de grupo no começo do combate.
*   **Rabadon:** Cada cópia concede AP baseado no AP base e amplifica o AP total, incluindo o próprio bônus, os demais equipamentos e ganhos temporários como os do Archangel. As amplificações são somadas antes de aplicar o fator final. A remoção libera apenas a contribuição da cópia retirada.
*   **Shojin:** Restaura mana adicional a cada ataque básico.
*   **Strikersflail:** Aumenta os stats brutos ofensivos.
*   **Warmog:** Concede um ganho maciço de vida máxima.

### On-Hit / Ativos no Ataque (`afterAttack`)
Estes itens escutam os ataques do portador e disparam efeitos adicionais na finalização do ataque. Todo item desta categoria desvincula o listener no cleanup.
*   **Guinsoo:** Acumula indefinidamente velocidade de ataque adicional a cada golpe.
*   **Krakenslayer:** A cada número específico de ataques consecutivos, o golpe causa dano verdadeiro adicional.
*   **Nashor:** Quando o portador ataca, recebe bônus ou engatilha um efeito específico de velocidade temporária.
*   **Voidstaff:** Rouba mana do alvo atacado e concede ao atacante, atrasando os casts do inimigo.

### Reativos ao dano e a ataques básicos recebidos
Escutam o recebimento de dano para engatilhar sobrevivência ou retaliação. Requerem cleanup do evento.
*   **Bloodthirster:** Quando a vida cai abaixo de um limiar crítico pela primeira vez, gera um grande escudo protetor. Além disso, concede roubo de vida passivamente.
*   **Bramblevest:** Concede vida máxima e armadura. Cada cópia escuta `basic-attack-taken` no escopo do portador e devolve ao agressor dano físico proporcional à vida máxima atual dele. Os espinhos não variam por andar, rolagem ou crítico e não emitem eventos de dano que possam provocar outro reflexo. Habilidades, pulsos periódicos e efeitos adicionais do golpe não ativam o colete.
*   **Nightedge:** Ao cruzar um limite crítico de vida inferior, limpa foca de inimigos (agro) e concede um breve instante de invisibilidade ou intocabilidade.
*   **Steadfastheart:** Bloqueia acertos críticos inimigos ou concede redução maciça de dano quando o agressor atende aos critérios do item.
*   **Sterak:** Concede dano de ataque e vida máxima; quando a vida cai até um limiar pela primeira vez no combate, recebe um escudo proporcional à vida máxima.
*   **Sunfire:** Aplica uma penalidade de debuff de queimadura (Dot) aos inimigos que estão atacando ou em volta do portador.
*   **Titanresolve:** Concede velocidade de ataque e armadura fixas. Cada evento de dano recebido acumula armadura fracionária e bônus sobre AD e AP base. O impacto que completa os acúmulos aumenta o tamanho do portador e encerra a escuta de dano. Cada cópia preserva seu progresso em recálculos do mesmo combate e o reinicia na troca de portador ou batalha.

### Reativos a Causar Dano (`dealt-damage`)
Itens ativados pelo evento de dano finalizado do portador.
*   **Hextechgunblade:** Adiciona lifesteal nas habilidades; todo dano também cura passivamente o aliado mais ferido no board.
*   **Morello:** Aplica Queimadura e debuff de redução de cura nos inimigos que sofrem o dano do portador.
*   **Redbuff:** Análogo ao Morello, mas orientado ao ataque físico; atinge os alvos com a penalidade contínua de queimadura.

Burns aplicados por itens não reemitem eventos de dano nos próprios ticks. O dano original que aplica o burn ainda pode vir de ataques, habilidades ou outros efeitos emitidos, mas o dano periódico do item não deve reacionar passivas de dano para evitar renovação recursiva e cascatas entre itens.

### Gatilhos de Início de Round (`gamestate`)
Itens que injetam lógicas específicas quando o round sai de "idle" para "fighting".
*   **Crownguard:** No momento do start do combate, envolve o portador num escudo temporário que escala com seu poder.
*   **Protectorsvow:** Analisa a posição do portador ou do aliado mais próximo no início e engatilha auras/escudos emergenciais.
*   **Thiefsgloves:** Escuta as transições de round. Consome inteiramente as mãos do portador, impedindo outros itens, e a cada início de round sorteia temporariamente itens completos novos, que são destruídos ao retornar para idle.

### Especiais de Duração e Limpeza (`destroy` único)
Embora todos os itens chamem cleanup no destroy, estes focam em acúmulos progressivos.

Listeners e timers passam pelo escopo de recursos do item no portador (`Item.modifierScope`, chave `item:<id>` em `Creature.resourceScopes`, o mesmo modelo de `Trait.modifierScope`): como itens e traits são reaplicados a cada recálculo de atributos (troca de casa, reset do time, equipar), o escopo renovado descarta os registros anteriores em vez de empilhá-los. Desequipar (`removeFrom`) e destruir o portador liberam o escopo; não há gancho de `destroy` por item.

Escudos de limiar de vida (Sterak, Bloodthirster) usam `armHealthThresholdTrigger` (`src/game/systems/Items/HealthThresholdTrigger.ts`) sobre o escopo do item: o primeiro `damage-taken` que deixa o portador no limiar ou abaixo dele dispara o efeito uma única vez e remove o próprio listener. Golpes seguintes no mesmo combate não disparam de novo. O consumo fica registrado por cópia do item, por portador e por batalha (`Item.battleCharge`, identidade da batalha = `RoundFlow.startedRounds`): um recálculo de atributos no meio da mesma batalha (time recalculado, aura perdida) rearma o listener, mas não devolve a carga gasta. A batalha seguinte, iniciada pela preparação, libera uma nova ativação; cada cópia do item tem a sua carga. Vale igual para personagens e monstros. Os valores de limiar e de escudo ficam em constantes nomeadas na classe de cada item.
*   **Archangelstaff:** Aumenta o poder de habilidade e a regeneração de mana com base nos atributos base do portador. Cada cópia acumula poder de habilidade por intervalo completo de combate com o portador vivo, antes da regeneração de mana do quadro. O recálculo de atributos preserva o progresso parcial e restaura o bônus após as demais camadas. A morte suspende o bônus e a contagem. O evento `revived` restaura os acúmulos imediatamente, antes dos impactos do mesmo quadro, sem contar o tempo morto. A destruição, a remoção do item ou o fim da batalha encerram a passiva e removem sua contribuição temporária.
*   **Dragonclaw:** Proporciona defesa mágica gigantesca e periodicamente regenera parcela do dano sofrido ou vida máxima.
*   **Spiritvisage:** Aumenta passivamente toda cura recebida e adiciona regeneração de vida contínua a cada segundo.

### Sobrevivência Por Limiar Compartilhada
Nightedge usa um helper compartilhado de sobrevivência por limiar. Esse helper limita o dano recebido antes da primeira ativação para que o portador não seja eliminado pelo mesmo golpe que deveria acionar a proteção, remove o foco dos inimigos, concede uma janela temporária de inalvejabilidade e restaura o comportamento original no cleanup quando não houver outros efeitos usando a mesma proteção.

## Fixes
