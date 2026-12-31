# GRI-271 · Abel, o Flagelante

![Vida cheia, meia vida, vida crítica, barreira, consagração e retorno](estados.png)

Comparativo montado com quadros dos atlas a partir das mesmas posições locais do jogo. As pranchas `abel-sheet-1x.png`, `abel-sheet-4x.png`, `abel-portrait-4x.png` e `abel-portrait-sizes.png` vêm do exportador. O personagem usa ataque físico corpo a corpo, sem projétil. A esfera e a corrente têm poses próprias nas quatro direções; o clipe de Absolvição atinge o chão no quarto quadro, o ataque comum faz contato no quinto.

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
