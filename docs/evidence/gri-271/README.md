# GRI-271 · Abel, o Flagelante

![Vida cheia, meia vida, vida crítica, barreira, consagração e retorno](estados.png)

Comparativo montado com quadros dos atlas a partir das mesmas posições locais do jogo. As pranchas `abel-sheet-1x.png`, `abel-sheet-4x.png`, `abel-portrait-4x.png` e `abel-portrait-sizes.png` vêm do exportador. O personagem usa ataque físico corpo a corpo, sem projétil. A esfera e a corrente têm poses próprias nas quatro direções; o clipe de Absolvição atinge o chão no quarto quadro, o ataque comum faz contato no quinto.

## Versão 3 · Dano de Absolvição (D6)

A fórmula e a descrição compartilham os coeficientes de 315% AD e 180% AP. A redução nominal é de 10% para os mesmos atributos. Antes da mudança, o teste falhou nos três casos abaixo. Valores por vítima, sem variação aleatória, crítico ou mitigação:

| AD | AP | Antes | Depois |
|---:|---:|---:|---:|
| 35 | 0 | 122,50 | 110,25 |
| 0 | 50 | 100 | 90 |
| 42 | 60 | 267 | 240,30 |

Execuções individuais após a mudança:

- `__tests__/game-creatures/AbelFormulas.test.ts` — 5/5, incluindo a redução e a proporcionalidade das contribuições.
- `__tests__/game-creatures/AbelAbsolution.test.ts` — 7/7, incluindo descrição, impacto com e sem crítico, vida crítica, borda da área, absorção, Lich Bane e retorno ao básico.

Pendente na prévia: conferir vários ciclos na Torre, com e sem itens e após a ressurreição, e na Aventura como herói e companheiro. Comparar a ficha e o impacto contra alvos isolados e agrupados, considerando a variação do dano, críticos e defesas.

### Revisão da versão 3

- `__tests__/game-adventure/AdventureCryomancerResume.test.ts` (15/15): antes da correção, o ataque seguido do pulso de Archangel’s Staff resultava em 80,28 AP no combate e 80,7495 na projeção. O bônus inicial e os acúmulos de Flicker Blade agora usam apenas a parcela fixa do cajado. O teste compara as duas ordens, salva o andar, lê o checkpoint, restaura o herói e compara o AP, a projeção e o escudo efetivo da próxima poção.
- `__tests__/game-adventure/AdventureAbel.test.ts` (6/6): eventos de ponteiro no HUD, com desenho e zonas simulados, passam pela seleção de alvo e pela economia da autoridade. O retrato de Abel com vida cheia prevê o escudo e o gesto consome só a poção arrastada.
- `__tests__/game-creatures/AbelCombat.test.ts` (11/11): com 10 PV, a mana completa dispara Penitência, deixa 1 PV, protege pelos 9 PV sacrificados com o AP atualizado e consagra o mangual.

### Segunda revisão da versão 3

Com Flicker Blade, Archangel’s Staff e Lich Bane, o checkpoint elevava o AP de 111,792 para 112,398. Os pulsos salvos agora entram após os bônus fixos dos equipamentos. `__tests__/game-adventure/AdventureCryomancerResume.test.ts` passou em 16/16: o AP, a projeção e o escudo efetivamente concedido pela poção coincidem antes e depois da retomada, com e sem Lich Bane, nas duas ordens de ataque e pulso.

## Versão 2 · Penitência durante ataques consecutivos

Antes da correção, o teste de combate contínuo falhou com `mana 80/80; contatos extras: 2`. A decisão de atacar antecede a verificação de mana. Agora Abel conclui a recuperação e deixa a etapa de mana iniciar Penitência antes do próximo golpe, quando a conjuração é permitida.

Com o relógio de animação e `update()` avançando juntos, o teste passou por duas barras naturais contra o mesmo alvo. O teste de sequência registrou básico, Penitência, Absolvição e básico, com um contato por golpe. Na Aventura, o herói esperou um alvo elegível e o companheiro esperou a esquiva terminar. A retomada por `pendingCombat`/`resumeCombat` preservou o impacto já resolvido e disparou uma conjuração após a recuperação.

Execuções individuais com `pnpm exec vitest run <arquivo>`:

| Arquivo | Passaram |
|---|---:|
| `__tests__/game-creatures/AbelCombat.test.ts` | 10/10 |
| `__tests__/game-creatures/AbelAbsolution.test.ts` | 3/3 |
| `__tests__/game-adventure/AdventureAbel.test.ts` | 5/5 |
| `__tests__/game-adventure/AdventureAbelPersistence.test.ts` | 5/5 |

Suíte completa, TypeScript, atlas e inventários ficam para o GitHub Actions.

### Revisão da versão 2

- `__tests__/game-creatures/AbelAbsolution.test.ts` (5/5): a morte anterior ao contato preserva as duas cargas. Quando Lich Bane mata no contato, o alvo recebe apenas o bônus, a área Holy atinge o vizinho e ambas as cargas são consumidas.
- `__tests__/game-adventure/AdventureTraits.test.ts` (13/13): na Aventura, os acúmulos de Flicker Blade usam o subtotal anterior à contribuição de Deatheater. Com zero ou dois acúmulos antes de morrer e mais um após reviver, a reconstrução e a retomada do estado de combate e do contador preservam AD, AP e a previsão de escudo da poção.
- `__tests__/game-creatures/CharacterDisplayName.test.ts` (7/7): a ficha exibe “Abel, o Flagelante” pela chave `abel`. A localização preserva o título na descrição replicada.

### Segunda revisão · Flicker Blade e Arcane Gunblade

Em `__tests__/game-adventure/AdventureTraits.test.ts`, os dois cenários com Arcane Gunblade falharam antes da correção. Com um acúmulo após reviver, o AD projetado era 158,266 e o efetivo era 158,406. A composição da Aventura agora restaura os acúmulos após os atributos de todos os equipamentos e antes do bônus de Deatheater. O arquivo passou em 15/15 testes. Os casos com e sem Gunblade comparam AD, AP e escudo previsto da poção em combate, na projeção, após reconstruir e após restaurar o estado de combate e o contador.

### Terceira revisão · Flicker Blade e Titan’s Resolve

Antes da correção, atacar e depois receber dano fazia o AD passar de 80,0625 para 80,06775 na reconstrução com Arcane Gunblade. Na Aventura, o bônus de combate de Titan’s Resolve agora fica fora da base percentual de Flicker Blade. A contribuição fixa de Gunblade permanece nessa base. `__tests__/game-adventure/AdventureTraits.test.ts` passou em 17/17 testes, comparando AD, AP e escudo previsto da poção nas duas ordens de contato, com e sem Gunblade, na projeção, na reconstrução e na retomada do estado e dos contadores.

### Conferência pendente na prévia atualizada

1. Na Torre, colocar Abel sozinho contra um inimigo resistente em alcance contínuo. Acompanhar duas barras: fim do golpe, mana consumida, sacrifício, escudo, mangual consagrado e Absolvição. Repetir com velocidade de ataque aumentada e Holy ativo.
2. Na Aventura, repetir com mira automática, manual e como companheiro. Aproximar o alvo com a barra já cheia e conferir a prioridade. Salvar durante a recuperação com mana cheia e verificar que o impacto não se repete ao retomar.

## Roteiro da prévia

1. Torre, preparação: adicione Abel no Debug. Confira Holy e Deatheater, o portrait e a descrição. Ao conjurar sem aliados nem itens no nível inicial, partindo de 550 PV, espere 440 PV, 60 AP e 143 de escudo. Adicione Melo e confira a cura de Holy convertida após o sacrifício.
2. Agrupe inimigos. Confira uma única Absolvição por carga e a diferença entre a elevação do mangual e o arco do golpe comum. Observe a corrente na recuperação, nas quatro direções e em Econômico. Confira a sobreposição com um atirador na mesma fileira.
3. Use Zairon, Arthas, Frank, Dracula, Lucio e Abel. No Debug use **2 Sinergizers · Deatheater** e equipe Grok e Maximus, um por vez. A contagem passa por seis, sete e oito. Retire um artefato e confira o recuo. Bolor também é integrante natural.
4. No patamar máximo, o retorno de Abel sem itens no nível inicial deixa 1 PV e cerca de 1.082 de escudo. Confira o saldo na ficha, a proteção na barra e a morte definitiva na mesma batalha.
5. Aventura, `/?preview=a08`: escolha Abel, teste mira e aproximação. Use poção com vida cheia e entre lutas. Repita como companheiro. Após o retorno de Deatheater, troque equipamento de AP e confira a previsão e o saldo anterior.
6. Salve durante Penitência e antes e depois do impacto. Confira a mesma fase e uma única aplicação. No cooperativo compare recursos, atributos, mangual e previsão de poção nas duas telas, incluindo quando uma parede impede o golpe.

## Revisão 1

Com `origin/main` em `fa0cb9c8`, passaram 41 testes em nove arquivos, executados individualmente com `pnpm exec vitest run`:

| Arquivo em `__tests__/` | Passaram | Conferência |
| --- | ---: | --- |
| `game-adventure/AdventureTraits.test.ts` | 11 | Wit's End equipado antes da morte; mesmos atributos na volta, projeção, reconstrução e restauração do estado de combate; segunda morte remove a contribuição. |
| `game-traits/DeathEaterRevival.test.ts` | 4 | Subtotais de AD e AP após a segunda morte nos quatro patamares. |
| `game-adventure/AdventureA14Roster.test.ts` | 1 | Recrutamento com Abel e Neryssa. |
| `game-adventure/AdventureBolorReplication.test.ts` | 4 | Recusa de `actions-14` e anteriores. |
| `game-adventure/AdventureAbelReplication.test.ts` | 2 | Cena Game inicializada antes da replicação; duas instâncias de AdventureReplication conectadas em memória por AdventureProtocol. Quadro completo e atualização rápida com 17 campos, 1 PV, 1.200 de escudo e consumo da carga. |
| `game-creatures/AbelRigAtlas.test.ts` | 1 | Âncoras em todas as direções; venda oculta de costas. |
| `game-fx/AbelFx.test.ts` | 2 | Venda e quatro segmentos de corrente respondem à vida mesmo sob escudo. Prancha acima em escala lógica: compare a terceira e a quinta poses. |
| `game-creatures/AbelAbsolution.test.ts` | 2 | Dois ataques pelo relógio do Phaser, crítico e básico comum, perda de vida, escudo, autoria, contato e borda da área. |
| `game-adventure/AdventureCryomancerResume.test.ts` | 14 | Cenário de andar com gravação e leitura reais por AdventurePersistence, incluindo Penitência de Abel como herói e companheiro. |

## Validação inicial

Exportados com `pnpm atlas:creatures`, `pnpm atlas:fx` e `pnpm exec node scripts/creature-rig/abel-anchors.ts`. A execução local de Vitest usa `pnpm exec vitest run` separadamente para cada arquivo abaixo, sob `__tests__/`, com extensão `.test.ts`.

| Pasta | Arquivos |
| --- | --- |
| game-creatures | AbelFormulas, AbelCombat, AbelAbsolution, AbelRigAtlas, PlayableCharacterContracts |
| game-traits | DeathEaterStages, DeathEaterRevival |
| game-adventure | AdventureAbel, AdventureAbelPersistence, AdventureAbelReplication, AdventureA08Catalog, AdventureA14Roster, AdventureBolorReplication, AdventureHealthPotion, AdventureTraits |
| game-fx | AbelFx |

Resultado: 198 testes passaram nos 16 arquivos. O Vite alertou sobre a declaração duplicada preexistente de `stopFlightSound` em `Projectile.ts`. Os testes de retomada avançam o relógio de animação do Phaser. O teste cooperativo serializa a extensão do quadro de Abel e a aplica no convidado. A conferência visual em partida, a física em execução e uma sessão com dois clientes continuam para a prévia. Suíte completa, TypeScript e verificações globais de atlas e inventário ficam para o GitHub Actions.
