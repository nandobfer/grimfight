# Equipamentos da Aventura · matriz de compatibilidade

O áudio de equipamento parte da autoridade. `AdventureEquipment.sync` distingue a entrega incremental das peças temporárias das luvas da hidratação e da reconstrução. `AdventureCombatEvents` transporta o índice da manifestação, ocorrência, quadro, posição e participantes. A réplica espera o quadro visível e revalida prazo e participantes antes de tocar. O progresso de cada cópia continua em `AdventureCombatProgress`; o save não armazena vozes.

Sinergizer é exclusivo da Torre. `AdventureArtifacts` filtra o registro de artefatos para `AdventureInventory.supportedItems`, para o prêmio máximo de Sorita e para a [recompensa do chefe](game-adventure-economy.md). Os artefatos compatíveis podem circular pelo chão, mochila, equipamento e save. A projeção da ficha usa `expedition.preview` e não instala efeitos. Cada cópia real carrega o próprio progresso de combate.

Character compartilha o seletor da mochila. A consulta preserva a época do painel econômico e usa o ID da cópia do NPC. A saída da formação devolve o foco ao herói. O destino de uma poção considera as áreas de aliados do HUD e do seletor antes de procurar alvos no cenário.

O seletor da mochila mantém a carteira local e troca o destino das operações e a ficha comparada. `AdventureEquipment.sync` aplica à unidade escolhida as peças permanentes e os temporários vinculados. `scaledHealth` conserva a fração de vida ao recalcular e mantém caídos com vida zerada. A poção usa `AdventureHealthPotion`, fora da matriz de equipamentos.

O [confronto individual](game-adventure-combat.md) delimita os acúmulos de Guinsoo, Krakenslayer, Archangelstaff e Titanresolve. As cargas de limiar e de primeira equipagem duram o andar. A regeneração periódica de Dragonclaw e Spiritvisage conserva seu próprio relógio.

`AdventureInventoryHud` captura um ponteiro no canvas e consulta `AdventureInventoryPresentation.resolve` para a prévia e a soltura. `AdventureItemDrag` centraliza ação, destaque e prévia pelo registro de receitas e pelo plano de transferência. A oferta compra na mochila e apenas mostra a receita no equipamento, mesmo quando o resultado não pode ser equipado com os demais itens. A fusão exige confirmação e respeita as restrições de equipamento. O Comerciante inteiro aceita venda, com confirmação para equipados. Soltar no cenário usa `drop` junto ao herói. Controles e áreas internas sem alvo cancelam; temporários das luvas ficam fora dos gestos.

`AdventureEquipment.rebuild` também recompõe os atributos após mudanças de [grupo](game-adventure-party.md). A comparação inclui modificadores de atributos de Attacker e Colossi. Os efeitos por evento só são registrados nos combatentes da autoridade. As carteiras continuam exclusivas dos humanos.

`AdventureEquipment` mantém as instâncias equipadas sem sprite. A composição parte do perfil e ordena fontes antes das conversões. A troca preserva a fração de vida, o escudo e a mana limitada ao novo máximo. `CreatureAttributes.refresh` emite `stats-rebuilt` sem executar o reset de rodada. `projectStats` aplica o mesmo cálculo a uma ficha isolada, sem escopos de combate. O ciclo das passivas usa `modifierScope`, a remoção do equipamento e o descarte da cena. A Torre continua usando seu fluxo de rodada.

| Classes do catálogo | Contrato durante o andar |
|---|---|
| Belt, Bow, Cloak, Gloves, Rod, Sword, Tear, Vest | Componentes com atributos diretos e receitas do registro. |
| Warmog, Evenshroud, Gargoylestoneplate | Vida e/ou defesa enquanto equipados. |
| Bluebuff, Shojin | Limite, regeneração ou ganho de mana por ataque. |
| Giantslayer, Lastwhisper, Infinityedge, Jeweledgauntlet, Handofjustice | Atributos ofensivos, penetração, críticos ou roubo de vida conforme a classe. |
| Deathblade, Rabadon | Amplificação final por fonte. |
| Adaptivehelm | Configuração intermediária, independente da posição no mapa. |
| Quicksilver, Strikersflail | Conversão de armadura em crítico e de crítico em vida, respectivamente. |
| Guinsoo, Krakenslayer | Ataques acumulam velocidade ou dano físico; o recálculo mantém o progresso da cópia equipada. |
| Nashor, Voidstaff | Reação ao ataque e drenagem conforme o alvo. |
| Redbuff, Morello, Sunfire, Bramblevest | Reações a dano, queimaduras e retaliação; cobertura verificada nas retaliações espaciais. |
| Steadfastheart, Hextechgunblade | Escudo reativo ou cura para aliados elegíveis. |
| Sterak, Bloodthirster, Nightedge | Limiar de vida; a carga consumida acompanha a identidade do item, inclusive ao trocar de dono. |
| Crownguard, Protectorsvow | Primeira equipagem no andar, após recompor atributos. |
| Archangelstaff | Tempo de confronto do portador vivo no relógio de combate. |
| Titanresolve | Progresso por dano recebido; recuperação após reconstrução dos atributos. |
| Dragonclaw, Spiritvisage | Regeneração periódica com resto de tempo por fonte. |
| Ionicspark | Posições da conjuração, alcance em lajes e linha desobstruída. |
| Thiefsgloves | Ocupa os espaços de equipamento com itens distintos vinculados à luva. O sorteio do andar é estável e os temporários ficam fora da carteira e do transporte. |

## Artefatos compatíveis

Loja, baús e luvas continuam sem sortear artefatos. Antes de incluir uma classe nova, revise o comportamento durante a expedição:

| Dependência a revisar | Classes |
|---|---|
| Alcance, deslocamento ou vizinhança | RapidFireCannon, ProwlersClaw, Hullcrusher |
| Área, direção e cobertura | TitanicHydra, LudensTempest, UnendingDespair |
| Tempo ou acúmulo de combate | TalismanOfAscension, FlickerBlade, SeekersArmGuard |
| Conjuração, recurso e carga inicial | Dawncore, Manazane, InnervatingLocket, LichBane |
| Atributos, impacto e execução | TrinityForce, WitsEnd, GoldCollector |

### Renúncia e poções

Abel converte curas durante todo o andar. A dose integral é elegível com vida cheia; o arrasto prevê a proteção e a autoridade confirma o consumo pelo aumento real de escudo. A projeção de equipamento usa a vida proporcional após a troca, com o bônus de retorno ativo. Reconstruções preservam o escudo sem nova concessão.
