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

## Validação

Exportados com `pnpm atlas:creatures`, `pnpm atlas:fx` e `pnpm exec node scripts/creature-rig/abel-anchors.ts`. A execução local de Vitest usa `pnpm exec vitest run` separadamente para cada arquivo abaixo, sob `__tests__/`, com extensão `.test.ts`.

| Pasta | Arquivos |
| --- | --- |
| game-creatures | AbelFormulas, AbelCombat, AbelAbsolution, AbelRigAtlas, PlayableCharacterContracts |
| game-traits | DeathEaterStages, DeathEaterRevival |
| game-adventure | AdventureAbel, AdventureAbelPersistence, AdventureAbelReplication, AdventureA08Catalog, AdventureA14Roster, AdventureBolorReplication, AdventureHealthPotion, AdventureTraits |
| game-fx | AbelFx |

Resultado: 198 testes passaram nos 16 arquivos. O Vite alertou sobre a declaração duplicada preexistente de `stopFlightSound` em `Projectile.ts`. Os testes de retomada avançam o relógio de animação do Phaser. O teste cooperativo serializa a extensão do quadro de Abel e a aplica no convidado. A conferência visual em partida, a física em execução e uma sessão com dois clientes continuam para a prévia. Suíte completa, TypeScript e verificações globais de atlas e inventário ficam para o GitHub Actions.
