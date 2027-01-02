# Aventura · heróis A08

Godric usa os controles de curto alcance do A08, inclusive como companheiro. `AdventurePendingCombat` salva a fase do Fervor e seu tempo restante separadamente do ataque e do fogo de Melisandre. A presença da fase indica que o cast já ocorreu. Saves antigos omitem o campo. O convidado recebe o estado do anfitrião por ator e andar; apenas eventos novos reproduzem o sino. O feixe e a auréola passam pelo fluxo comum de sprites.

`Heroes/AdventureA08.ts` fornece as chaves para `pilots` e `companions`. A ordem dos registros anteriores tem precedência. A oferta de recrutamento depende das traits compartilhadas e da prioridade calculada em `AdventureRecruitment`. Uma cópia nunca usa o nome como ID de NPC: o serial identifica dono, inventário e ações salvas. Cada herói usa a classe original do `CharacterRegistry`, o portrait e o rig existentes.

| Herói | Ataque, habilidade e papel no grupo | Traits | Item de referência |
|---|---|---|---|
| Mordred (`Rogue`) | Assassino corpo a corpo; escolhe o adversário distante, tenta as costas e golpeia ao chegar. | Attacker, Assassin | Infinityedge |
| Lizwan | Duelista; cada impacto aplica veneno, a conjuração usa o dano restante. | Swift, Assassin, Poisoner | Guinsoo |
| Grok (`Barbarian`) | Linha de frente; ataques e movimento aceleram quando ferido. | Attacker, Colossi, Feral | Titanresolve |
| Arthas | Rouba vida; alterna cortes fixos e pilares locais. | Deatheater, Noble, Winter | Bloodthirster |
| Frank | Tanque; o ciclo de impactos básicos termina em drenagem. | Colossi, Swift, Deatheater | Rabadon |
| Dracula | Finalizador; caça a menor fração de vida, fortalece o próximo golpe e ganha dano pela morte observada. | Assassin, Deatheater, Noble | Deathblade |
| Rukia | Ataques frios, investidas encadeadas e retorno; o congelamento depende de Winter. | Assassin, Winter | Jeweledgauntlet |
| Ymir | Tanque; congela em reação, recebe escudo por congelamento e propaga uma onda a partir da origem. | Colossi, Winter | Warmog |
| Lalatina | Suporte; escudo com ricochetes e voto conforme a postura. | Colossi, Holy | Shojin |
| Godric | Fervor Divino; consagra a própria espada após a oração. | Holy, Attacker | Nashor |
| Fandral | Salta e aplica golpe e queimadura numa faixa transversal fixa. | Assassin, Druid, Incendiary | Morello |
| Ragnaros | Tanque passivo; retalia em cone, com recarga e evento de conjuração. Mantém a mana interna para Incendiary. | Colossi, Incendiary | Bramblevest |
| Clover | Espadão e lâmina perfurante interrompida por cobertura. | Attacker, Sorcerer | Deathblade |
| Iago | Duelista; Destiny altera críticos e o dado do tornado linear. | Attacker, Destiny | Infinityedge |
| Edno | Defensor; ergue barreiras frontais contra projéteis hostis. A proteção pessoal pode acabar antes da zona. | Colossi, Destiny | Warmog |
| Uriel | Corpo a corpo; varredura de alabarda, aura móvel e impacto sagrado que consagra o chão. | Holy, Incendiary | Titan’s Resolve |
| Bolor | Converte poder mágico em ataque e consome esporos dos inimigos do andar para se curar. | Druid, Deatheater, Poisoner | Archangelstaff |

## Contratos

- `AdventureController` usa mira e visão próprias. `AdventureCompanion` usa alcance local e a distância ao líder. A prioridade só é calculada entre candidatos elegíveis. `AdventureDisplacement` verifica trajetória com as dimensões do corpo e revoga o movimento quando a unidade congela, morre ou sai da cena.
- A origem, a direção e as áreas ficam na simulação. Os frames do rig são reproduzidos no convidado, sem dano, sorteios ou colisores locais.
- Na ficha de Lalatina, o botão de postura alterna Proteção, Smite e Guardian. A autoridade verifica o proprietário e o confronto individual. A aura é reaplicada junto dos atributos. A postura fica no assento ou no registro do NPC e acompanha a descida.
- `AdventureCombatState` controla a janela de dano bônus de Dracula e a disponibilidade de Deatheater por andar. A queda de todos os humanos só encerra uma partida quando nenhum deles aguarda ressurreição. Um NPC sozinho não impede a derrota.
- `AdventurePendingCombat` serializa referências aos atores por assento, serial ou ID do encontro. A mesma instância de andar recupera contadores, destinos, recargas, efeitos periódicos, áreas e projéteis. A troca de andar cria combatentes novos e mantém a progressão e o equipamento.
- Rukia mantém a mana bloqueada nos impactos e no retorno até concluir ou interromper a cadeia. Ymir salva o clipe da Nova separado da onda, inclusive quando aguarda o ataque básico. Na retomada, só o clipe em curso ou pendente bloqueia o controle.
- Em Edno, o dano consome primeiro a proteção pessoal da Égide. O saldo temporário acompanha a barreira no save; ao expirar, os escudos de outras fontes permanecem. Trocas de postura de Lalatina atualizam a formação sem invalidar ofertas abertas.
- `?preview=a08` usa o espaço de armazenamento da prévia. No painel de grupo o anfitrião prepara sala ou corredor, adiciona e retira companheiros e completa recursos. Em solo, trocar de herói inicia uma tentativa nova na mesma configuração. O painel de expedição permite preparar equipamentos e entrar na antessala.

### Abel

Herói e companheiro corpo a corpo. Penitência exige alvo elegível e respeita o bloqueio de ações. A pose da conjuração é retomada sem pagar o custo novamente. A carga é independente dos itens. O contato de Absolvição exige alcance e linha livre; a área consulta também as invocações hostis e respeita a geometria a partir do impacto.

### Kirido — GRI-272

Kirido (Duas espadas) participa como herói ou companheiro corpo a corpo. Cada impacto consulta a elegibilidade do controlador; Aurora conserva a vítima inicial. `AdventurePendingCombat` salva a duração restante e a referência da segunda lâmina enquanto pendente, junto do progresso da animação. A ausência de `dual` representa a forma normal em saves antigos. O anfitrião replica a forma nos frames e os gestos e percentuais como resultados transitórios. O convidado só apresenta esses resultados.

## Serginho e a Guarda Real (GRI-273)

Serginho usa o ataque básico corpo a corpo e a mesma regra de extração como herói e companheiro. A ficha publica capacidade, integrantes, candidatas, atributos, itens e estado de cada sombra.
