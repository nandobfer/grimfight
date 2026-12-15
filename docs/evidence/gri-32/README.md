# GRI-32 — Evidência dos critérios de aceite

Consultar loja e encontros sem criar combatentes e compartilhar animações por visual.

## 1. Sorteios e CR sem construir combatentes

**Equivalência com o código anterior (medição única, antes x depois).** Antes de qualquer alteração, um script Vitest rodou o código original sob o stub de Phaser (`__tests__/support/phaserRuntimeStub.ts`) e gravou:

- o DTO de oferta (nível, descrição, `baseCritDamageMultiplier`, itens) e os stats de cada um dos 41 personagens nos níveis 1 a 3 (123 ofertas);
- o CR, o `abilityName`, a vida base e a escala de cada um dos 11 monstros registrados;
- os encontros dos andares 1 a 60: nome, CR, escala e itens de cada um dos 192 monstros, incluindo os andares de boss.

O mesmo script rodou de novo depois de cada etapa: perfil estático, descrições estáticas, definições e loja, planejamento de encontro, animações compartilhadas. O arquivo saiu **idêntico byte a byte** em todas as rodadas (sha256 `5e23bc78…0d92`, igual antes e depois). O script era temporário e não foi versionado.

**Regressões automatizadas (`pnpm test`):**

| Teste | O que garante |
| --- | --- |
| `game-creatures/CharacterDefinitionParity.test.ts` | Para todo personagem registrado, nos níveis 1 a 3, `CharacterDefinition.offerDto` é igual ao `getDto()` da unidade construída, com stats e perfil iguais. Consultas repetidas não constroem combatentes: `createAnimations` nunca é chamado. |
| `game-creatures/CharacterStoreShuffle.test.ts` | Com o RNG controlado, a loja repete as mesmas ofertas. Nome, nível, preço (`getCost`) e descrição batem com a unidade real, nada é construído e a loja é persistida. A fusão só no banco gera o DTO do nível seguinte, sem construir a unidade. |
| `game-monsters/MonsterDefinition.test.ts` | Para cada monstro, o CR, a vida, a escala e o `abilityName` da definição batem com o monstro construído. A escala do monstro vivo segue as fórmulas compartilhadas. O CR em cache é consultado sem construir monstros e sobrevive à invalidação. |
| `game-tools/EncounterPlan.test.ts` | O plano é determinístico por andar e seed e não constrói nada. `generateEncounter` constrói exatamente os monstros planejados (nenhum temporário), com o CR, a escala e o estado de boss previstos. Andares de boss geram um único boss, e o número de monstros fica entre 1 e o limite. |
| `game-creatures/CreatureProfile.test.ts` | Mescla do perfil pela cadeia de herança, cópia nova a cada leitura, rejeição de atributos ausentes, nível aplicado passo a passo e escala proporcional de monstros. |
| `game-creatures/CreatureDataContracts.test.ts` | Nenhuma subclasse declara `base*` ou `abilityName` como campo de instância. A loja e a fusão leem definições. |

## 2. Cópias do mesmo visual compartilham definições

| Teste | O que garante |
| --- | --- |
| `creature-visual/CreatureAnimationLibrary.test.ts` | Uma criação por chave; a mesma chave com outra configuração lança erro; uma chave criada por outro sistema com configuração diferente é recusada, inclusive quando substitui, depois de uma remoção, uma definição que a biblioteca registrou (a assinatura guardada vale só para a mesma instância); variantes ganham chaves próprias; jogo novo registra de novo e definição removida é recriada. As definições Procedural e Atlas registram no gerenciador global. |
| `game-creatures/CreatureAnimationSharing.test.ts` | Para **cada** personagem e monstro registrado (PNG, SVG e procedural), construir mais cópias não cria mais definições; todas as criaturas cabem num mesmo jogo sem conflito de chave. Variantes especiais (formas da Helyna, ataques de Statikk, Freud, Arthas e Lalatina, slime, alias `attacking` dos monstros) mantêm chaves próprias. Os monstros Ragnarok (Mantis e EvilFanatic, as únicas subclasses de `RagnarokMonster`; o registro deles segue comentado, então são construídos direto no teste) usam uma linha da folha para cada par de direções, mantêm o yoyo do idle e reaproveitam as definições. Depois de um reinício de cena (nova cena com o mesmo gerenciador de animações do jogo, como o Phaser faz), as criaturas novas reaproveitam as definições sem recriá-las e tocam o ataque compartilhado com a própria velocidade. Destruir uma cópia não remove definições. Duas cópias tocam o mesmo ataque com velocidades diferentes sem alterar a definição compartilhada, e cada cópia recebe só os próprios eventos de animação. Animação ausente não deixa a unidade presa atacando. |
| `game-creatures/CreatureDataContracts.test.ts` | Nenhum `anims.create(` em `src/game/creature` fora da biblioteca e nenhuma alteração de `frameRate`/`repeat`/`duration` em animação compartilhada. |

## 3. Formatos, reinício de cena e fluxos de jogo

- **PNG, SVG e procedural:** cobertos pelos testes acima com todas as criaturas registradas. **Ragnarok:** coberto pelo teste dedicado de Mantis e EvilFanatic, já que nenhum monstro registrado estende `RagnarokMonster` (Demonic estende `Monster`).
- **Atlas:** nenhuma criatura registrada usa Atlas hoje; o formato é coberto pelo teste unitário da biblioteca com um JSON de atlas falso.
- **Reinício de cena:** no Phaser, `scene.anims` é o `AnimationManager` do jogo (`Phaser.Game#anims`), que sobrevive a `scene.restart()`. O teste de compartilhamento reproduz o reinício: destrói as criaturas da cena anterior, cria uma cena nova com o mesmo gerenciador e confirma que as criaturas novas tocam as animações sem recriar definições.
- **Compra, fusão e montagem de encontro:** a suíte completa continua verde, incluindo os fluxos reais de `PlayerTeam`, `Bench` e `CharacterStore` (`PlayerTeamBenchFlows`) e de combate (`DranhoCombatFlow`, `ItemTransferIntegration`).

Resultado final: `pnpm test` com 98 arquivos e 1657 testes, todos passando. `tsc --noEmit` não tem nenhum erro novo em relação à `main`.

## Pendência: validação manual na prévia

O ambiente desta implementação não tinha navegador, então a conferência visual ainda não foi feita. Roteiro para a prévia:

1. **Loja:** sortear várias vezes; comprar; fundir no tabuleiro e no banco. Conferir tooltip, custo e nível.
2. **Encontros:** avançar andares, incluindo um andar de boss (múltiplo de 10).
3. **Criaturas:** personagem PNG (mordred), personagem SVG (nala), monstros PNG (por exemplo demonic e skeleton_archer) e o slime procedural com divisão em clones. Nenhum monstro Ragnarok está registrado no jogo; esse caminho é coberto só pelo teste automatizado.
4. **Animações especiais:** Statikk, Freud, Arthas e Lalatina; formas da Helyna; esqueletos do Necromancer invocados em sequência.
5. **Reinício real de cena:** o reset do menu de debug e o fim de jogo (`gameOver`) reconstroem o andar na mesma cena e **não** reiniciam a cena. Para exercitar `scene.restart()`, rode um soak curto no painel de performance do menu de debug (por exemplo `rounds = 2`, **start** em idle). Ao concluir ou cancelar, o soak chama `GameSoakPort.reloadScene()` → `scene.restart()`. Depois do reinício, confira que personagens e monstros andam, atacam e conjuram, que a loja e o banco continuam funcionando e que o console não mostra `Missing creature animation` nem erro de chave de animação.
6. **Velocidade:** o overtime acelera as animações de todas as cópias.
