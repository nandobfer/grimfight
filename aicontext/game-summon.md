# Game Summon

## Features

### Summon
`Summon` cria minions inimigos ou aliados a partir de chaves do `MonsterRegistry`. O summon recebe master, entra no grupo de minions do time do master, aparece em ponto próximo ao caster e usa `MagicCircleFx` como feedback visual.

O summon copia posição de board do master, recebe ajustes opcionais de stats, scale e speed, executa reset, aplica auras e herda o alvo atual do master. O método retorna a criatura invocada para integrações como traits ou efeitos adicionais.

## Fixes


## Guardas da Necrópole

`Summon.guard` valida espécie, mestre, capacidade e posição livre antes de efetivar a convocação. `EnemyGuards` guarda o consumo por invocador. O Lich convoca ao concluir um golpe e o Necromante comum da Necrópole convoca no próprio encontro. Os guardas pertencem aos minions, sem fonte de recompensa, e saem com o mestre. O Necromante promovido conserva sua habilidade anterior.

Na Aventura, a mira manual, o ataque automático e os companheiros incluem os minions hostis entre os alvos de ataques básicos. A seleção e a confirmação do golpe respeitam as mesmas regras de visão e alcance dos demais inimigos.

## Silvano

`WildBond` cria as feras aliadas em `playerTeam.minions`, com vínculo pelo mestre e posição ordinal. A formação existe desde a preparação. Morte do mestre mantém as feras, enquanto remoção definitiva limpa a dupla. A Aventura usa o evento `adventure-summon` para os controles e a identidade do andar.

Cada corvo usa a velocidade de ataque de suas próprias réplicas e efeitos ativos para regenerar energia. O ritmo é derivado em combate, inclusive após retomada. O rasante continua sendo uma habilidade e não ativa acúmulos exclusivos de ataques básicos.

Os corvos podem perseguir a mesma presa. Se o primeiro a eliminar, o segundo redireciona a partir da posição atual, mantendo fase, vulnerabilidade e energia regenerada. Trocas sucessivas não repetem gasto, eventos de conjuração nem som inicial. O som das garras e o efeito de impacto pertencem apenas à vítima atingida.

## Serginho e a Guarda Real (GRI-273)

Na Aventura, as sombras com `DungeonAbility` escolhem alvos pela visibilidade do companheiro e verificam novamente a linha de visão no impacto. Saltos e puxões respeitam a passagem do corpo. O checkpoint guarda o golpe anunciado, sua geometria, o tempo restante e o dano quando definido na preparação. A retomada não escolhe outro alvo nem consome mana. Se a sombra estiver assimilada, o aviso aguarda seu retorno.

Na Torre, os clipes de extração e surgimento usam posições fixas e terminam pela própria animação ou pelo encerramento da cena. A limpeza do andar pode avançar sem interrompê-los. Na Aventura continuam no grupo de efeitos da rodada.

Cada vínculo guarda a posição de combate e a vida absoluta da sombra ao suspendê-la. O retorno consome esse registro, limita a vida ao máximo vigente e sincroniza o corpo no ponto original ou no ponto válido mais próximo. Sem espaço, a unidade aguarda uma nova tentativa; a destruição cancela a espera. A formação de preparação é independente. Deatheater antecipa o retorno das sobreviventes e só ressuscita as caídas.

Uma personagem que entra da taverna tem prioridade sobre a célula da Guarda Real. Após a entrada, a formação redistribui as sombras nas células permitidas. A integrante sem espaço conserva identidade e itens na Guarda e entra no início do combate.

A sombra própria só participa do cálculo da habilidade. Para as sombras físicas, `ShadowBinding.walkingSpeed` usa a maior velocidade atual entre a unidade e Serginho antes dos impedimentos individuais. A classificação e a ficha permanente conservam os atributos da espécie equipada. Auxiliares invocados pelas sombras mantêm a própria mobilidade.

`ShadowBinding` instancia a espécie pelo MonsterRegistry no grupo de minions do jogador. A referência `master` aponta sempre para Serginho. Cada integrante tem identidade e equipamento próprios; cópias herdadas ficam fora das trocas manuais. `RoyalGuard` ordena candidatas e integrantes por força permanente e critérios estáveis de desempate. A capacidade acompanha o poder permanente do dono em relação à base do nível.

Na Torre, após a classificação permanente da sombra, as Luvas do Ladrão copiam as peças temporárias da vítima até o fim da rodada. As Luvas renovam o conjunto nas rodadas seguintes. Espécies com rotação de chefe usam somente o golpe indicado pelo nome da habilidade no perfil. Durante a Assimilação, a divisão do Slime pode terminar sem reativá-lo, e auxiliares vivos mantêm o vínculo com a sombra suspensa inclusive na retomada. A vitória da expedição consolida a Guarda de humanos e companheiros.
