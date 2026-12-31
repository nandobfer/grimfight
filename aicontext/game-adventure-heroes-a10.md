# Aventura · suportes, invocações e transformações (A10)

`Heroes/AdventureA10.ts` alimenta seleção, mira e recrutamento. Os humanos e os NPCs usam `CharacterRegistry` e os rigs da Torre. A ficha C alterna posturas fora do confronto, sob controle do humano ou do recrutador. Helyna começa humana e Chichi em proteção. A postura sobrevive à descida.

| Herói | Ataque e habilidade | Prioridade do companheiro | Traits | Item de referência |
|---|---|---|---|---|
| Zairon | Golpe sombrio e Arise | Invocar de posição segura | Arcanist, Sorcerer, Deatheater | Shojin |
| Helyna | Flecha e cura dupla, urso com fúria ou gato com energia | Curar feridos, defender ou saltar sobre o alvo | Druid, Feral | Rabadon |
| Chichi | Corpo a corpo e Ki Clone | Proteger, preparar orbes ou canalizar cura | Attacker, Swift | Guinsoo |
| Melo | Holybolt e Healing Prayer | Curar por fração de vida, inclusive a própria | Sorcerer, Holy, Cleric | Bluebuff |
| Neryssa | Esfera de água e Maré da Vida | Alternar dano de gelo e escudos por fração de vida na região local | Druid, Sorcerer, Winter | Rod |
| Jacrost | Snowball e Geada Protetora | Proteger aliados e congelar inimigos no impacto | Winter, Cleric | Shojin |
| Melisandre | Fireball e Fire Empowerment | Fortalecer aliados locais em combate | Incendiary, Cleric | Nashor |
| Dranho | Arcane Communion contínua | Canalizar parado, usando AP dos aliados permanentes locais | Arcanist, Cleric | Archangelstaff |
| Silvia | Corpo a corpo e Correntes da Matriarca | Interceptar quem ameaça um aliado ou puxar o inimigo distante | Arcanist, Colossi, Sorcerer | Warmog |
| Saulo | Nuvens e Toxic Overdrive | Cruzar o alvo e voltar | Colossi, Poisoner, Cleric | Morello |
| Antonio | Golpes implantam ovos; a eclosão cura e libera formigas | Perseguir o hospedeiro | Poisoner, Feral | Infinityedge |
| Rodolfo | Water Orb e Fate Sorcery | Atacar à distância com o resultado sorteado | Sorcerer, Destiny | Jeweledgauntlet |
| Sorita | Adaga e Loaded Dice | Atacar de perto e premiar mortes locais | Assassin, Destiny | Deathblade |

`AdventureCombat.canCast` verifica a oportunidade antes do gasto. O controlador humano usa a mira e mantém o percurso escolhido pelo jogador. `AdventureCompanion` também limita a atuação à região do líder. As habilidades consultam a percepção de quem atua; compartilhar exploração não amplia o alcance. Dranho e Saulo não disparam ataques básicos.

No [ataque automático](game-adventure.md#ataque-automático) do jogador, Dranho recebe alvo sem mira e canaliza enquanto está parado; andar, perder o alvo ou apontar o toque para fora interrompe o canal. Saulo não recebe alvo automático: as nuvens seguem o movimento e a provocação de Toxic Overdrive exige a mira. Helyna usa o alcance da forma ativa, que só muda quando ela se transforma, não ao escolher a postura.

`AdventureScene.bindSummon` atribui identidade e navegação às criaturas de `playerTeam.minions`. A morte temporária do mestre mantém o vínculo; a destruição definitiva o encerra. Só humanos e NPCs permanentes integram a composição. As formigas pertencem à habilidade de Antonio. O alvo e o dono distinguem ninhadas simultâneas.

O anfitrião resolve Destiny e os desempates. `AdventureEconomy.destiny` registra cada par de origem e vítima, inclusive resultados sem prêmio. O prêmio usa o espaço de identificadores reservado fora da sequência de loot comum. A cópia segue a coleta normal ou aguarda na fila quando o chão está cheio.

`AdventureFloorSnapshot` associa os combatentes por identidade e restaura vínculos antes de `resumeCombat`. O estado temporário pertence ao andar. Fases com impacto guardam o progresso e a indicação de que o impacto já ocorreu. A descida usa o inventário permanente e a formação. A prévia usa uma chave própria de armazenamento.

Veja o [roteiro e as evidências](../docs/evidence/gri-185/README.md).

## Luna — Sacerdotisa da Lua

Luna inicia como Sacerdotisa. A ficha C alterna as formas fora da luta, inclusive nos companheiros. A recomposição de equipamento mantém a proporção de vida.

O escudo temporário do Eclipse é resolvido pelo anfitrião. `pendingCombat` guarda o saldo e o tempo restante de cada parcela em `eclipseShields`, já incluídos no escudo lunar e no total do ator. `resumeCombat` retoma os vencimentos sem repetir a concessão. Saves antigos com apenas `lunarShield` conservam a proteção sem prazo. Os convidados recebem o total e a esfera nos quadros de replicação.

## Neryssa — Maré da Vida (GRI-262)

`AdventureLifeTide` fixa a área da sala ou do corredor na partida da corrente e consulta o engajamento do inimigo, a percepção individual e a cobertura. A retomada usa os IDs físicos de `AdventurePendingCombat`, preservando posição, tempo do trecho, região, multiplicador e contadores. O lado e a velocidade derivam dos impactos realizados. A ausência de `tides` significa nenhuma corrente pendente.
