# Game Artifact Items

No [mapa de áudio S12](../docs/evidence/gri-251/README.md), o cone da Hydra e a explosão de Luden usam as posições da própria regra. A investida de Prowler pertence ao `Lifetime` do salto; o contato depende da validação de chegada. Talisman soa na ascensão original e Dawncore ao alcançar o piso por conjuração. Restaurar uma carga consumida não emite som.

`ProwlersClaw` descarta abates ocorridos com o portador congelado. A entrada no gelo cancela o salto ativo e as investidas enfileiradas de todas as cópias sem produzir o golpe de chegada. Novos abates podem iniciar outra sequência depois da liberação.

Este documento detalha o comportamento dos Artefatos do jogo, equipamentos extremamente poderosos ou únicos. Todos estes itens precisam ser adequadamente desvinculados via método `cleanup`.

## Features

### Sinergizer

Cada cópia sorteia um nome de `TraitsRegistry` na criação, inclusive quando nasce como opção de bigorna. O catálogo mantém a descrição genérica. A instância exibe `Sinergizer: <trait>` e guarda `grantedTrait` durante todo o ciclo de vida. Equipar, transferir e remover recalculam a composição depois da mudança de posse. A passiva usa os efeitos e a limpeza do próprio trait, sem bônus adicionais.

### Gatilhos de Cast (`cast`)
Artefatos que reagem diretamente sempre que o portador usa uma habilidade.
*   **Dawncore:** Aumenta a regeneração de mana do portador e reduz sua mana máxima ao equipar e a cada conjuração bem-sucedida. As duas reduções respeitam o mesmo piso e preservam valores já inferiores a ele. Ao desequipar, o escopo do item libera o ouvinte de `cast` e o recálculo dos atributos remove os efeitos do artefato.
*   **InnervatingLocket:** Após cada uso de habilidade, o portador recupera pequenas parcelas vitais e energéticas.
*   **LichBane:** Cada cópia mantém uma carga em `Creature.pendingAttackBonuses` após uma conjuração bem-sucedida, sem acumular entre usos. No primeiro impacto básico válido, inclusive de ataques personalizados, calcula dano `dark` pelo AP atual. O Recount registra o dano mágico como `Lich Bane` sem disparar outra reação de ataque. Habilidades e dano periódico preservam a carga. Reaplicar, desequipar ou destruir a fonte ou o portador libera o escopo correspondente.
*   **LudensTempest:** Cada cópia equipada reage à conjuração com uma explosão instantânea de mana na posição do alvo válido. Apenas o alvo central precisa ser alvejável. O dano sombrio baseado no AP é dividido entre ele e os inimigos ativos na área antes da resolução individual de crítico e variação. Night Edge não impede o dano em área; unidades invulneráveis, como o Slime durante a divisão, ficam fora do cálculo. Sem alvo válido, a passiva não dispara. `LudensTempestFx` reproduz o atlas radial de `artifactVisuals` no centro original com o raio informado pelo item. O sprite em `perRoundFx` é liberado ao concluir ou interromper a animação ou a rodada.
*   **Manazane:** Concede recuperação hiper-acelerada de um pool de mana gigantesco logo após o cast, permitindo disparar magias seguidas em uma janela de tempo estreita.

### On-Hit / Ativos no Ataque (`attack-impact` e `afterAttack`)
Modificam substancialmente o fluxo após o impacto do ataque.
*   **FlickerBlade:** Cada ataque executado reduz severamente o tempo de recarga ou acelera a recuperação do limite necessário para o próximo uso da habilidade.
*   **TitanicHydra:** Aumenta vida e ataque. O cone segue a ordem de registro em `afterAttack` (após Frozen Blades da Rukia). Se o portador estiver congelado no impacto, o cone usa `attack-impact` em substituição a `afterAttack`. Causa dano físico adicional baseado na vida máxima do portador à vítima e aos inimigos no cone atrás dela, incluindo invocações, uma vez por alvo e por cópia. `TitanicHydraCone` fixa a área antes do dano. `TitanicHydraFx` reproduz o atlas direcional de `artifactVisuals` no vértice e ângulo desse cone após o bônus. Se o dano já emitiu `idle`, o efeito final sobrevive à limpeza imediata do andar até terminar, expirar ou a cena encerrar. Os demais cones participam do descarte de rodada. O escopo do item renova o gatilho ao recalcular atributos.
*   **WitsEnd:** Ao atingir o oponente, soma dano mágico puro, e simultaneamente rouba / incrementa a taxa de defesa mágica em cada golpe.

### Gatilhos de Abate ou Limiares Letais (`kill` / `dealt-damage`)
Artefatos que modificam a letalidade.
*   **GoldCollector:** Concede AD fixo e bônus aditivos à chance e ao multiplicador de dano crítico. Se o dano do portador deixar o inimigo no limiar de execução ou abaixo dele após armadura e escudo, causa dano verdadeiro igual à vida restante, sem reemitir `dealt-damage`. O escopo do item renova o ouvinte ao recalcular atributos e o remove ao desequipar.
    Na fronteira, `CreatureDamage` compara os valores decimais do golpe sem arredondar a vida restante. O último argumento de `dealt-damage` traz a vida anterior, o dano de entrada, o tipo, a armadura, a penetração e o escudo usados na resolução.
*   **ProwlersClaw:** Aumenta o AD em percentual e o multiplicador de dano crítico. A cada abate, o portador avança até o inimigo alvejável com menor fração de vida restante, incluindo invocações. Os avanços são enfileirados por portador. Se o alvo se deslocar, a Garra corrige o percurso e só aplica o golpe físico com efeitos de contato se chegar perto dele. O golpe usa o AD atual e pode gerar outro avanço por abate. A morte do alvo cancela o movimento e o golpe sem redirecionamento.
*   **SeekersArmGuard:** Ao participar do abatimento de oponentes, adquire permanentemente frações de proteção vital ao longo da runa atual.

### Manipulação de Shield (`gain-shield`, `shield-broken`)
*   **UnendingDespair:** Assina os eventos exclusivos de escudo e quebra de escudo. Na quebra, emite um estopim em área (AoE) que inflige dano aos próximos e drena parte desse acerto curando diretamente o usuário.

### Stats Complexos e Evolução Temporal
*   **TalismanOfAscension:** Concede vida, dano de ataque, poder de habilidade, velocidade de ataque e chance de crítico relativa. Se estiver vivo e ativo ao atingir o prazo de combate, mesmo após ressuscitar, o portador cresce e amplifica apenas a contribuição do artefato, preservando a proporção de vida. O crescimento e os bônus persistem nas trocas de forma de Helyna. Cada cópia ascende uma vez por portador e batalha. O recálculo conserva o prazo ou restaura o complemento em `stats-rebuilt`, depois das demais camadas, sem repetir o círculo mágico. O fim da luta cancela a espera.
*   **RapidFireCannon:** Concede ganho colossal no atributo de raio de alcance do disparo (Attack Range) impedindo com que ataques fiquem fora de distância, frequentemente combinado com bônus fixos pesados.
*   **Hullcrusher:** Identifica via posicionamento solitário no layout do board a ausência de aliados em casas adjacentes. Se for o caso, escala drasticamente blindagem e força contusiva.
*   **TrinityForce:** Eleva exponencialmente em formato distribuído todas as sub-estatísticas essenciais, criando a figura do combatente híbrido universal.

## Fixes
Quando o bônus de Lich Bane mata a vítima e a luta continua, `attack-impact` preserva o cone da Titanic Hydra na posição da vítima, sem outro dano no cadáver. O frasco de Maricuri já emite o impacto ao ser lançado e não o repete na nuvem.

O cone da **Titanic Hydra** teve a área duplicada pelo aumento exclusivo do raio. A abertura e o recuo do vértice foram preservados. A área inclui inimigos temporariamente inalvejáveis e ignora os invulneráveis.
