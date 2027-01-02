# Aventura · heróis A09

`Heroes/AdventureA09.ts` alimenta a seleção e o recrutamento. A lista combina os lotes preservando a primeira ocorrência. Cada cópia usa sua classe de `CharacterRegistry`. `AdventureCombat` guarda a vítima até a soltura, revalida a ação e só então chama `landAttack`. O controle de mira é independente da caminhada. Statikk e Rokmora usam o cone corpo a corpo.

| Herói | Regra na masmorra |
| --- | --- |
| Jadis (`Sorcerer`) | Cada Blizzard fixa sua origem, registra contatos e mantém uma canalização até o término. |
| Statikk | O ciclo pertence ao atacante. A corrente seleciona vizinhos visíveis a partir do contato, mesmo em golpe letal. |
| Vania | Mantém a sequência ao mudar de vítima; Silver Bolt usa a flecha especial. |
| Cássio | O virote guarda a vítima. Últimos Ritos vincula a menor fração de vida ao encontro engajado, incluindo lacaios. Enquanto está oculto, o herói continua ativo na expedição. A preferência automática após o retorno cede à mira manual. |
| Banguela | Orbes aguardam individualmente e consultam o alvo na saída. O básico mantém dano físico. |
| Reno | Velocidade adicional vira dano; a cadência permanece fixa. A lança guarda vítimas e consumo do primeiro acerto. |
| Freud | Mente Ágil reage mesmo sem mira. A seleção e a soltura verificam vizinhança, enquadramento, alcance e cobertura. A lâmina já solta conserva seu rumo. |
| Rokmora | Alterna constelações enquanto ativa. Estrelas preservam a vítima e Taça divide a cura entre feridos visíveis próximos. |
| Yue | O jogador pode caminhar durante o raio. Alcance, cobertura e estado da vítima condicionam a conclusão. |
| Robilton | Cada atacante tem suas marcas. A estrela detona no contato, na cobertura ou ao expirar. O raio limita a atração. |
| Lucio | A bolha básica dispara acerto básico. As bolhas da Nova aplicam veneno por contato. |
| Nala | As serpentes curvam após a dispersão, procuram substitutos locais e aceitam interceptação. |
| Maricuri | A cada passo o frasco verifica o trecho percorrido no chão, independentemente do arco visual. Começa a preparação na primeira barreira encontrada. Uma porta fechada atrás dele não altera o destino. |

O andar delimita contadores e ações transitórias. Progresso de itens continua sob `AdventureCombatState`. Posições de mundo substituem o tabuleiro; distância de Sniper usa a laje no instante do dano. `AdventureFlight` compara a entrada no corpo e na parede, priorizando cobertura em empate. A arte mantém os atlas da Torre.

Últimos Ritos revalida a vítima e o grupo antes de procurar uma chegada segura. Se a passagem permitir visão mas impedir o corpo, ou se o entorno estiver ocupado, a adaga atinge a vítima marcada sem deslocar Cássio. Se a vítima perder elegibilidade, inclusive por perda de visão, a seleção volta a procurar a menor fração de vida no mesmo encontro. Sem vítima válida, o golpe é cancelado. O companheiro aguarda o fim do aviso do chefe para conjurar e cancela o golpe se houver aviso no instante da chegada.

O snapshot de Cássio separa o sumiço anterior ao golpe da exposição posterior: só o primeiro pode resolver dano. Guarda a origem, grupo, vítima, ponto de impacto e tempo restante. Após o retorno, guarda a preferência pela vítima por identificador e grupo, independentemente do alvo atual. A retomada revalida o vínculo sem repetir o golpe. Na rede o anfitrião envia a ocultação no registro do ator; a réplica acompanha as posições e os quadros dos efeitos sem decidir o resultado.

O anfitrião restaura atores e portas antes das ações. `AdventurePendingCombat` guarda a velocidade física separada da rotação visual para conservar o desvio gravitacional. Saves anteriores usam a velocidade de lançamento. `AdventureA09Snapshot` reúne serpentes, constelações, gravidade e alquimia. A réplica recebe inclusive a constelação de Rokmora sem criar uma figura local. A geometria recebida vale também para convites sem a query de prévia. Na descida o novo andar inicia sem as ações do anterior.

Na prévia `/?preview=a09`, use **Prévia · Grupo**. A troca humana em solo inicia outra tentativa; no cooperativo escolha os humanos no lobby. O botão de porta ignora o portão do chefe e recusa fechar sobre um corpo ativo. [Resultados e limitações](../docs/evidence/gri-184/README.md).

### Filomena (GRI-275)

Filomena integra o catálogo de heróis à distância. A mira humana e a IA da companheira entregam o alvo ao mesmo `landAttack`. É o lançamento autorizado que concede evolução; impactos e retomada de voos não repetem a rolagem.
