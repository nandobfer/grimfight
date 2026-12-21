# Aventura · heróis A09

`Heroes/AdventureA09.ts` alimenta a seleção e o recrutamento. A lista combina os lotes preservando a primeira ocorrência. Cada cópia usa sua classe de `CharacterRegistry`. `AdventureCombat` guarda a vítima até a soltura, revalida a ação e só então chama `landAttack`. O controle de mira é independente da caminhada. Statikk e Rokmora usam o cone corpo a corpo.

| Herói | Regra na masmorra |
| --- | --- |
| Jadis (`Sorcerer`) | Cada Blizzard fixa sua origem, registra contatos e mantém uma canalização até o término. |
| Statikk | O ciclo pertence ao atacante. A corrente seleciona vizinhos visíveis a partir do contato, mesmo em golpe letal. |
| Vania | Mantém a sequência ao mudar de vítima; Silver Bolt usa a flecha especial. |
| Banguela | Orbes aguardam individualmente e consultam o alvo na saída. O básico mantém dano físico. |
| Reno | Velocidade adicional vira dano; a cadência permanece fixa. A lança guarda vítimas e consumo do primeiro acerto. |
| Freud | Ameaça adjacente tem prioridade na mira. A lâmina já solta conserva seu rumo. |
| Rokmora | Alterna constelações enquanto ativa. Estrelas preservam a vítima e Taça divide a cura entre feridos visíveis próximos. |
| Yue | O jogador pode caminhar durante o raio. Alcance, cobertura e estado da vítima condicionam a conclusão. |
| Robilton | Cada atacante tem suas marcas. A estrela detona no contato, na cobertura ou ao expirar. O raio limita a atração. |
| Lucio | A bolha básica dispara acerto básico. As bolhas da Nova aplicam veneno por contato. |
| Nala | As serpentes curvam após a dispersão, procuram substitutos locais e aceitam interceptação. |
| Maricuri | Frascos respeitam cobertura. Ruptura e nuvem têm estados distintos para evitar detonação repetida. |

O andar delimita contadores e ações transitórias. Progresso de itens continua sob `AdventureCombatState`. Posições de mundo substituem o tabuleiro; distância de Sniper usa a laje no instante do dano. `AdventureFlight` compara a entrada no corpo e na parede, priorizando cobertura em empate. A arte mantém os atlas da Torre.

O anfitrião restaura atores e portas antes das ações. `AdventurePendingCombat` guarda voos e efeitos por identidade do ator; `AdventureA09Snapshot` reúne serpentes, constelações, gravidade e alquimia. O cliente recebe sprites e linhas, sem colisores locais. Na descida o novo andar inicia sem as ações do anterior.

Na prévia `/?preview=a09`, use **Prévia · Grupo**. A troca humana em solo inicia outra tentativa; no cooperativo escolha os humanos no lobby. O botão de porta ignora o portão do chefe e recusa fechar sobre um corpo ativo. [Resultados e limitações](../docs/evidence/gri-184/README.md).
