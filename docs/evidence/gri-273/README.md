# GRI-273 — Serginho, o Monarca das Sombras

## Plano v2 — 74 testes aprovados em 10 arquivos

Na reprodução da Torre, o ataque completava a mana e a atualização seguinte emitia zero eventos `cast`, com ou sem Guarda anterior. Agora emite um, sem novo abate. O teste de caminhada reproduziu velocidade de 50 para uma sombra com dono a 100. O corpo agora acompanha o dono e conserva velocidades próprias superiores. O recálculo de atributos durante a forma preserva o saldo do escudo.

Na Aventura, o checkpoint de chefe foi gravado e retomado com a sombra própria e também com uma integrante da Guarda e seu auxiliar. A réplica recebeu uma transformação tanto com zero quanto com duas sombras físicas e uma sucção por unidade, inclusive após morte antes da captura. Repetir o quadro e sincronizar novamente não repetiu os efeitos. Protocolo `actions-25`.

Arquivos executados por caminho explícito com `pnpm test`:

- `__tests__/game-creatures/SerginhoRules.test.ts`
- `__tests__/game-creatures/SerginhoAssimilation.test.ts`
- `__tests__/game-creatures/SerginhoDeathEater.test.ts`
- `__tests__/game-creatures/ShadowMovement.test.ts`
- `__tests__/game-scene/SerginhoTower.test.ts`
- `__tests__/game-adventure/AdventureSerginho.test.ts`
- `__tests__/game-adventure/AdventureSerginhoResume.test.ts`
- `__tests__/game-adventure/AdventureSerginhoMultiplayer.test.ts`
- `__tests__/game-adventure/AdventureShadowMovement.test.ts`
- `__tests__/game-adventure/AdventureBossResume.test.ts`

Phaser simulado. Suíte completa, TypeScript e build reservados ao GitHub Actions. Aceite visual pendente na prévia atualizada:

1. Sem Guarda, observar mana, transformação, escudo, ficha e retorno à forma normal.
2. Na rodada seguinte à extração, observar a sucção da Guarda antes de outro abate e a devolução com a mesma vida.
3. Misturar Guarda e candidatas. Uma sombra extraída durante a forma permanece em campo até a próxima conjuração.
4. Na Aventura, comparar sombras lentas e rápidas ao alterar a velocidade do dono, cruzar corredores e teias e desviar do chefe. Conferir a transformação também como convidado.

## Revisão 4 — morte antes da primeira captura

`__tests__/game-adventure/AdventureSerginhoMultiplayer.test.ts`: com Phaser simulado, um golpe letal após a conjuração dissolve o exército enquanto um aliado continua vivo. Antes, o convidado recebia apenas a coroa. Agora vê também duas sucções e uma transformação, uma única vez. A reconexão é silenciosa e o registro visual expira com o clipe.

## Revisão 3 — 4 testes aprovados

`__tests__/game-adventure/AdventureSerginhoMultiplayer.test.ts` aplica a captura genérica e o estado das sombras no mesmo quadro, com Phaser simulado. Para duas sombras já absorvidas, o convidado criava quatro sucções e duas transformações. Agora cria duas sucções e uma transformação mesmo com repetição do quadro. A coroa continua na captura genérica, inclusive na sincronização completa.

## Revisão 2 — 5 testes aprovados

- `__tests__/game-adventure/AdventureSerginhoMultiplayer.test.ts`: sem o quadro vivo, a réplica antes omitia ambos os efeitos. Agora recebe sucção e transformação uma vez por conjuração com uma sombra, mesmo com omissão intermediária e perda do quadro de retorno. A reconexão permanece silenciosa.
- `__tests__/game-items/ShadowEquipment.test.ts`: antes havia quatro sorteios até a extração. Agora os dois sorteios da vítima definem o par `deathblade` e `guinsoo` também para a sombra. As cópias são removidas na preparação e a rodada seguinte gera `warmog` e `rabadon`.

## Revisão 1 — 53 testes aprovados

- `__tests__/game-adventure/AdventureBossResume.test.ts`: gravação, leitura e retomada do necromante absorvido com auxiliar vivo.
- `__tests__/game-monsters/ShadowSpeciesAbilities.test.ts`: Lich e Guardião Glacial conjuram o golpe do perfil por mana nos dois modos sem avançar a rotação.
- `__tests__/game-creatures/SerginhoAssimilation.test.ts`: divisão encerrada durante a suspensão e comparação de acertos com Guinsoo com e sem transformação.
- `__tests__/game-adventure/AdventureSerginhoMultiplayer.test.ts`: duas sucções, uma transformação e dois retornos na réplica; sincronização completa silenciosa. O teste observa chamadas dos efeitos com Phaser simulado.
- `__tests__/game-adventure/AdventureSerginho.test.ts`: resolução da Guarda de um companheiro assimilado após o último abate.
- `__tests__/game-items/ShadowEquipment.test.ts`: peças das Luvas na extração, limpeza e nova entrada em combate, sem incorporar o ganho temporário à classificação.

## Comparação dos atlas

[Escala 1×](comparacao.png) · [Ampliação 4×](comparacao-4x.png)

Cada bloco mostra Godric, Serginho e Serginho assimilado, nessa ordem. Os blocos mostram frente, perfil e costas; as colunas, repouso, caminhada, os dois ataques e a conjuração. A coroa completa e as ombreiras ampliadas identificam a forma assimilada. No perfil as lâminas se sobrepõem em parte do movimento; conferir a leitura em velocidade de jogo.

## Verificações locais

Os dois exportadores (`pnpm atlas:creatures --check` e `pnpm atlas:fx --check`) conferiram os atlas. `pnpm check:assets` confirmou 217 FX, 61 itens e 92 visuais de criatura. O ataque básico de Serginho é corpo a corpo, com alcance de uma célula.

`pnpm test` com os seguintes caminhos explícitos: 372 testes passaram em 27 arquivos.

```text
__tests__/game-creatures/RoyalGuard.test.ts
__tests__/game-creatures/ShadowPlacement.test.ts
__tests__/game-creatures/SerginhoDeathEater.test.ts
__tests__/game-monsters/ShadowSpeciesAbilities.test.ts
__tests__/game-items/ShadowEquipment.test.ts
__tests__/game-scene/SerginhoTower.test.ts
__tests__/game-systems/RoyalGuardPersistence.test.ts
__tests__/game-adventure/AdventureSerginho.test.ts
__tests__/game-adventure/AdventureSerginhoResume.test.ts
__tests__/game-adventure/AdventureSerginhoMultiplayer.test.ts
__tests__/game-creatures/SerginhoRigAtlas.test.ts
__tests__/game-fx/SerginhoFx.test.ts
__tests__/game-creatures/SerginhoRules.test.ts
__tests__/game-creatures/SerginhoExtraction.test.ts
__tests__/game-creatures/SerginhoAssimilation.test.ts
__tests__/game-creatures/KiridoCombat.test.ts
__tests__/game-creatures/RodolfoDestiny.test.ts
__tests__/game-adventure/AdventureKirido.test.ts
__tests__/game-adventure/AdventureA08Catalog.test.ts
__tests__/game-adventure/AdventureA14Roster.test.ts
__tests__/game-creatures/CharacterDefinitionParity.test.ts
__tests__/game-fx/IagoWhirlwindCombat.test.ts
__tests__/game-fx/SoritaDiceCombat.test.ts
__tests__/game-creatures/EdnoCombatFlow.test.ts
__tests__/game-traits/DeathEaterStages.test.ts
__tests__/game-creatures/KiridoDefense.test.ts
__tests__/game-adventure/AdventureA10Destiny.test.ts
```

## Roteiro pendente na prévia

1. Na Torre, montar Destiny com os seis integrantes. Conferir a ficha, a extração na última morte e a seleção por força na preparação. Arrastar duas sombras da mesma espécie, guardar Serginho na taverna e voltar ao tabuleiro. Conferir posições e itens após continuar a partida.
2. Comparar marcas de qualidade sobre fundos claros e escuros em Canvas e WebGL. Observar a sucção simultânea, o retorno com a vida anterior e a distinção da Soberana de chefe.
3. Na Aventura, controlar Serginho e depois recrutá-lo como companheiro. Salvar durante Assimilação e durante a espera de Deatheater. Comparar identidades, tempo restante, vida, equipamentos e recompensas antes e depois da retomada e da descida.
4. No cooperativo, comparar a visão do anfitrião e do convidado antes e depois de reconectar. Conferir a transformação, a ficha, as marcas e a ausência de rolagens repetidas.

As imagens vieram dos atlas. Os testes usam Phaser simulado. A conferência em navegador e a partida em rede permanecem pendentes. Suíte completa, TypeScript e build ficam para o GitHub Actions.
