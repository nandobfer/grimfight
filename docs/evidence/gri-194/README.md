# GRI-194 — congelamento de clones e invocações

Reprodução no Chromium com a cena `Game` em `fighting`, avanço controlado do Phaser em passos de 16 ms e velocidades de 1× e 2×. Base: `b79316f4`. A arena contém Ymir ou Jacrost, dois Slimes e um Skeleton Necromancer. O necromante invoca pelo ganho de mana. Um Slime recebe dano suficiente para dividir antes da conjuração. O herói ganha a mana restante no quarto passo. O outro Slime recebe o golpe de divisão cerca de 480 ms de combate após congelar.

Cada faixa mostra, da esquerda para a direita, a preparação do golpe, dois instantes após a divisão e a retomada. A posição sorteada para o segundo clone e a variante do esqueleto podem variar. A primeira dupla fica no alto e o esqueleto à direita do necromante. Na base, o gelo dos pequenos aparece deslocado acima do corpo e o clone que nasce após o impacto fica livre. A correção acompanha a escala e mantém uma casca por metade.

| Conjurador | Base | Correção |
| --- | --- | --- |
| Ymir | [Antes](beforeymir1.png) | [Depois](afterymir1.png) |
| Jacrost | [Antes](beforejacrost1.png) | [Depois](afterjacrost1.png) |

Quadros congelados do segundo Slime e do novo clone, com índices a partir de zero e extremos inclusivos:

| Cenário | Original | Clone na base | Clone corrigido |
| --- | --- | --- | --- |
| Ymir 1× | 10–72 | nenhum | 40–72 |
| Ymir 2× | 7–38 | nenhum | 22–38 |
| Jacrost 1× | 61–185 | nenhum | 91–185 |
| Jacrost 2× | 33–95 | nenhum | 48–95 |

Na coleta final, fixamos a escolha do necromante em `skeleton_archer` para repetir um caso de flecha em voo. Antes da guarda em `CreatureCombat.onHit`, o contador de `afterAttack` passou de zero para um durante a Geada Protetora nas duas velocidades. Com a guarda, permaneceu em zero. O teste de colisão confirma que a flecha já lançada ainda causa dano.

Com Ymir, o arqueiro ficou congelado em dois intervalos distintos: quadros 15–77 e 144 até o fim da captura em 1×; 10–41 e 75 até o fim em 2×. O segundo congelamento ocorreu ao acertar Ymir após a retomada. Isso explica os dois estados registrados para essa unidade: dentro de cada intervalo, posição, pose, mana e contadores ficaram estáveis.

[Métricas](metrics.json): para cada execução, a ordem é primeiro Slime, clone anterior, esqueleto invocado, segundo Slime e clone nascido durante o gelo. `spawn`, `first` e `last` indicam entrada e extremos do congelamento (`-1` quando ausente). `atFreeze` e `atEnd` registram x, y, congelado, quadro do atlas, mana, velocidade, contadores de `afterAttack` e `cast`, e possibilidade de ser alvo. `uniqueFrozenStates` conta combinações distintas desses valores durante o gelo, exceto a possibilidade de ser alvo, que muda ao fim do respingo. Contadores ausentes na coleta inicial aparecem como `null`.

Para repetir as regressões automáticas: `pnpm test FreezeSummonsFlow SlimeFreezeSplitFlow CreatureFreezeFlow IceEffectLifecycle`. A matriz usa as habilidades de invocação, os grupos de colisão da tempestade e o relógio simulado. Também cobre o caso em que o próprio pulso da tempestade divide o Slime durante a atualização dos status.
