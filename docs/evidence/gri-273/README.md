# GRI-273 — Serginho, o Monarca das Sombras

## Plano v3 — mana e retorno individual

Antes da correção, o teste com Manazane acumulou 15 de mana por ataque e contato, e o recálculo concedeu 20. A transformação agora termina com a barra zerada. A sombra congelada e deslocada durante a suspensão recupera `(80, 60)` com 8 de vida e, na conjuração seguinte, `(130, 60)` com 13. No cooperativo, o efeito permanece em `(90, 130)` mesmo quando o primeiro quadro já mostra a sombra em `(97, 132)` com 8 de vida.

Arquivos Vitest desta rodada (Phaser simulado):

- `__tests__/game-creatures/SerginhoAssimilation.test.ts`: recursos, controles, repetição, vida, geometria, tentativas e descarte.
- `__tests__/game-creatures/SerginhoDeathEater.test.ts`: interrupção, sobreviventes e morte definitiva.
- `__tests__/game-scene/SerginhoTower.test.ts`: ataques com e sem Guarda anterior.
- `__tests__/game-adventure/AdventureSerginho.test.ts`: controlador e companheiro.
- `__tests__/game-adventure/AdventureSerginhoResume.test.ts` e `__tests__/game-adventure/AdventureBossResume.test.ts`: suspensão, checkpoint de chefe e mana de saves anteriores.
- `__tests__/game-adventure/AdventureSerginhoMultiplayer.test.ts`: captura, retorno e sincronização silenciosa.

Conferência visual pendente: na Torre, repetir sozinho, com Guarda ferida e com itens de mana. Na Aventura, afastar Serginho durante a transformação. Observar a barra zerada até o fim e o retorno das sombras às posições e vidas registradas. Uma candidata extraída durante o efeito deve continuar em campo. Conferir também em partida cooperativa real. Suíte completa, TypeScript e build ficam para o GitHub Actions.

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

### Revisão da v3 — rodada 1

55 testes passaram nos três arquivos abaixo com Phaser simulado. Os três cenários de regressão falharam antes das correções.

- `__tests__/game-monsters/ShadowSpeciesAbilities.test.ts`: porta fechada impede a seleção da Teia; fechar durante o aviso impede dano e controle; com passagem aberta ambos funcionam.
- `__tests__/game-adventure/AdventureBossResume.test.ts`: o Lich retoma o aviso pelo tempo restante, sem recarga de mana, resolve uma vez e mantém o auxiliar no checkpoint seguinte. A Teia atravessa a gravação e a retomada durante a Assimilação sem disparar enquanto a sombra está suspensa.
- `__tests__/game-scene/SerginhoTower.test.ts`: o último abate resolve a Guarda e avança o andar pelo fluxo da cena. Os dois sprites sobrevivem à limpeza e são destruídos ao receber o evento de fim de animação.

### Revisão da v3 — rodada 2

`__tests__/game-adventure/AdventureBossResume.test.ts` (43 testes aprovados): antes da correção, a aranha iniciava um ataque básico antes do impacto da Teia na partida contínua. Com o inimigo ao alcance, tanto na partida contínua quanto após carregar o checkpoint, a aranha agora aguarda imóvel, sem iniciar ataque básico, e aplica a Teia uma única vez ao fim do tempo restante.

### Revisão da v3 — rodada 3

`__tests__/game-monsters/ShadowSpeciesAbilities.test.ts` (6 testes aprovados): na Torre, o alvo da Teia sai da área enquanto a aranha está assimilada. Antes da correção, a resolução emitia zero eventos de esquiva. O teste registra agora uma preparação e um único `evade` após a retomada, com a aranha como autora e o alvo original como vítima.
