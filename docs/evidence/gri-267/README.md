# GRI-267 — Loja da Torre com afinidade e PRD

## Escopo entregue

A loja de personagens da preparação da Torre Infinita passou a combinar:

- três ofertas uniformes, pelo caminho já existente de `CharacterRegistry.randomDefinition`;
- duas ofertas influenciadas pela composição atual, por `StoreOfferAffinity` e sorteio proporcional aos pesos;
- proteção contra sequências de azar (PRD) numa atualização por vez, com contador persistido no progresso da partida.

Preços, custo de atualização, distribuição de níveis, compra, fusão, destaques e interações foram preservados. Nenhum combatente é construído para gerar ofertas: a loja trabalha só com definições leves.

## Regras implementadas

### Oferta relevante (D1)

Uma oferta é relevante quando atende a pelo menos uma condição:

1. acrescenta um nome distinto a um trait já ativo em campo e ainda com estágio superior disponível;
2. é cópia de mesmo nome e mesmo nível de uma unidade em campo;
3. completa uma fusão imediata com cópias do campo e/ou da taverna.

A primeira ativação de um trait lateral e compartilhar apenas um trait completo recebem peso, mas não zeram o PRD. A taverna não acrescenta traits; serve para posse e fusão.

### Pesos (D2 e D3)

- peso-base: `1 + 0,5 × traits compartilhados`;
- influência de cada trait compartilhado ainda incompleto: `+0,25 × (n − 1) / n`, com `n` nomes distintos no campo;
- bônus único de próximo estágio completado: `+0,5`;
- bônus único de posse (campo ou taverna): `+0,5`.

Os parâmetros ficam centralizados em `src/game/creature/character/StoreReroll.ts`; a regra pura fica em `StoreOfferPolicy.ts`.

### PRD

Após 0, 1, 2, 3, 4 ou 5 atualizações sem oferta relevante, a chance de direcionar uma das duas ofertas influenciadas é 20%, 35%, 50%, 70%, 90% ou 100%. O direcionamento escolhe uma vaga elegível e sorteia dentro dos candidatos relevantes daquele nível; nunca altera níveis, nunca substitui uma oferta uniforme e não toca a outra vaga além do sorteio ponderado normal. O contador zera quando qualquer oferta da loja é relevante, independentemente da compra; tentativa recusada não consome sorteio nem altera o contador.

O contador fica em `RunProgression.storePrdMisses` (campo opcional `storePrdMisses` no progresso salvo). Save antigo sem o campo começa em zero. Loja nova de partida (inclusive após game over) e recuperação de loja ausente usam ofertas uniformes sem avançar o contador.

## Arquivos alterados

- `src/game/creature/character/StoreReroll.ts`
- `src/game/creature/character/StoreOfferPolicy.ts` (novo)
- `src/game/creature/character/CharacterStore.ts`
- `src/game/creature/character/Bench.ts`
- `src/game/systems/Run/RunProgression.ts`
- `src/game/systems/Run/RunSaveSchema.ts`
- `src/game/scenes/Game.ts`
- `src/game/tools/RNG.ts`
- `aicontext/game-shopkeeper.md`
- `aicontext/game-run-flow.md`
- `aicontext/game-creature-groups.md`
- testes listados abaixo
- este arquivo de evidência

## Comparação estatística

**Metodologia:** 50.000 atualizações por cenário e variante, semente fixa `0x51f15e`, catálogo real de 41 personagens e 17 traits, níveis pela mesma distribuição atual do jogo e sem construir combatentes. Variantes:

- `reference`: cinco ofertas uniformes, como antes;
- `affinity`: três uniformes + duas ponderadas, sem PRD;
- `full`: três uniformes + duas ponderadas + PRD.

Os mesmos níveis por atualização foram usados nas três variantes de cada cenário. A coluna “Janela distintas” é a média de nomes distintos em janelas móveis de 10 lojas consecutivas. “Sem afinidade” é a fatia de ofertas que não compartilham trait natural com o campo.

| Cenário | Variante | Lojas com relevante | Ofertas relevantes/loja | Fusão/loja | Evolução/loja | Progressão de trait/loja | 1ª ativação/loja | Falhas médias | p95 | Máx. | Nomes distintos/loja | Janela distintas | Sem afinidade |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| empty | reference | 0.0% | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 50000.00 | 50000 | 50000 | 4.76 | 29.0 | 100.0% |
| empty | affinity | 0.0% | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 50000.00 | 50000 | 50000 | 4.76 | 29.0 | 100.0% |
| empty | full | 0.0% | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 50000.00 | 50000 | 50000 | 4.76 | 29.0 | 100.0% |
| single | reference | 11.8% | 0.12 | 0.00 | 0.12 | 0.00 | 2.31 | 8.48 | 24 | 98 | 4.76 | 29.0 | 51.3% |
| single | affinity | 16.0% | 0.17 | 0.00 | 0.17 | 0.00 | 2.61 | 6.27 | 17 | 52 | 4.76 | 28.9 | 44.3% |
| single | full | 44.8% | 0.50 | 0.00 | 0.50 | 0.00 | 2.40 | 1.84 | 4 | 5 | 4.75 | 28.1 | 42.0% |
| arcanists | reference | 61.1% | 0.86 | 0.00 | 0.37 | 0.49 | 1.94 | 1.65 | 4 | 12 | 4.76 | 29.0 | 44.0% |
| arcanists | affinity | 68.2% | 1.02 | 0.00 | 0.47 | 0.54 | 2.13 | 1.47 | 3 | 11 | 4.76 | 28.8 | 37.0% |
| arcanists | full | 76.0% | 1.20 | 0.00 | 0.56 | 0.64 | 2.02 | 1.24 | 2 | 4 | 4.75 | 28.7 | 35.6% |
| attackers | reference | 60.6% | 0.85 | 0.00 | 0.48 | 0.37 | 2.81 | 1.65 | 4 | 11 | 4.76 | 29.0 | 29.3% |
| attackers | affinity | 66.0% | 0.97 | 0.00 | 0.59 | 0.38 | 2.98 | 1.52 | 3 | 10 | 4.76 | 28.9 | 24.0% |
| attackers | full | 74.5% | 1.16 | 0.00 | 0.71 | 0.45 | 2.86 | 1.25 | 2 | 5 | 4.76 | 28.7 | 23.1% |
| destiny | reference | 40.2% | 0.49 | 0.00 | 0.24 | 0.25 | 1.59 | 2.49 | 6 | 23 | 4.76 | 29.0 | 58.5% |
| destiny | affinity | 48.0% | 0.61 | 0.00 | 0.32 | 0.29 | 1.83 | 2.08 | 5 | 15 | 4.76 | 28.8 | 51.2% |
| destiny | full | 62.8% | 0.85 | 0.00 | 0.45 | 0.40 | 1.71 | 1.44 | 3 | 5 | 4.76 | 28.6 | 48.9% |
| broad | reference | 82.5% | 1.47 | 0.00 | 0.49 | 0.97 | 3.77 | 1.20 | 2 | 7 | 4.76 | 29.0 | 2.4% |
| broad | affinity | 82.8% | 1.49 | 0.00 | 0.56 | 0.93 | 3.81 | 1.21 | 2 | 7 | 4.76 | 29.0 | 1.9% |
| broad | full | 86.6% | 1.64 | 0.00 | 0.62 | 1.02 | 3.71 | 1.12 | 2 | 4 | 4.76 | 28.9 | 1.8% |
| complete | reference | 75.4% | 1.22 | 0.00 | 0.73 | 0.49 | 3.17 | 1.33 | 3 | 7 | 4.76 | 29.0 | 14.6% |
| complete | affinity | 78.9% | 1.33 | 0.00 | 0.83 | 0.51 | 3.25 | 1.26 | 2 | 7 | 4.76 | 28.9 | 11.7% |
| complete | full | 83.6% | 1.49 | 0.00 | 0.94 | 0.56 | 3.14 | 1.16 | 2 | 4 | 4.76 | 28.9 | 11.3% |
| copies | reference | 60.6% | 0.85 | 0.24 | 0.24 | 0.61 | 2.32 | 1.65 | 4 | 11 | 4.76 | 29.0 | 36.6% |
| copies | affinity | 64.0% | 0.92 | 0.32 | 0.32 | 0.61 | 2.53 | 1.57 | 3 | 11 | 4.76 | 28.9 | 31.0% |
| copies | full | 73.0% | 1.12 | 0.40 | 0.40 | 0.72 | 2.39 | 1.28 | 2 | 5 | 4.76 | 28.8 | 29.7% |
| large-bench | reference | 4.1% | 0.04 | 0.00 | 0.04 | 0.00 | 2.31 | 24.47 | 74 | 172 | 4.76 | 29.0 | 51.3% |
| large-bench | affinity | 5.4% | 0.06 | 0.00 | 0.06 | 0.00 | 2.59 | 18.54 | 54 | 134 | 4.76 | 28.9 | 44.8% |
| large-bench | full | 29.2% | 0.30 | 0.00 | 0.30 | 0.00 | 2.44 | 2.87 | 6 | 14 | 4.75 | 28.3 | 42.9% |

**Leitura:** o campo vazio permanece exatamente uniforme e com contador em zero (a sequência única de falhas é apenas a ausência estrutural de oferta relevante). Nas composições representativas, os pesos já aumentam as ofertas relevantes e o PRD reduz fortemente as sequências de azar. A variedade de personagens por loja e em janelas consecutivas permanece praticamente igual à referência, e ainda há ofertas sem afinidade em todos os cenários. A distribuição de níveis e custos foi idêntica entre as três variantes; em `large-bench`, por exemplo, os níveis 1 e 2 e os custos 1 e 3 tiveram as mesmas contagens em todas as variantes.

### Acionamento do PRD por faixa do contador

Cenário `single` (`full`):

| Falhas anteriores | Verificações | Direcionamentos | Taxa observada | Chance nominal |
|---:|---:|---:|---:|---:|
| 0 | 22.381 | 4.597 | 20,5% | 20% |
| 1 | 14.975 | 5.177 | 34,6% | 35% |
| 2 | 8.254 | 4.104 | 49,7% | 50% |
| 3 | 3.462 | 2.440 | 70,5% | 70% |
| 4 | 843 | 741 | 87,9% | 90% |
| 5 | 85 | 85 | 100% | 100% |

Em `large-bench`, que tem níveis sorteados sem cópia relevante em parte das atualizações, a taxa do último bucket é menor (55,4%) porque a chance é avaliada quando há candidato elegível nas vagas influenciadas; quando não há, o contador permanece no limite. A invariante testada garante direcionamento sempre que o bucket máximo tem candidato elegível e confirma que o contador nunca passa do limite.

## Testes automatizados executados no servidor

Todos executados individualmente, por arquivo explícito, com `pnpm exec vitest run`:

| Arquivo | Resultado |
|---|---|
| `__tests__/game-creatures/StoreOfferPolicy.test.ts` | passou |
| `__tests__/game-creatures/StoreOfferDistribution.test.ts` | passou |
| `__tests__/game-creatures/CharacterStoreShuffle.test.ts` | passou |
| `__tests__/game-creatures/PlayerTeamBenchFlows.test.ts` | passou |
| `__tests__/game-scene/RunSceneFlows.test.ts` | passou |
| `__tests__/game-run/RunProgression.test.ts` | passou |
| `__tests__/game-run/RunSaveSchema.test.ts` | passou |
| `__tests__/game-creatures/CreatureGroupContracts.test.ts` | passou |
| `__tests__/game-creatures/CreatureDataContracts.test.ts` | passou |
| `__tests__/game-systems/SystemContracts.test.ts` | passou |
| `__tests__/game-scene/GameSceneContracts.test.ts` | passou |

**Fica para o GitHub Actions:** suíte completa do projeto e verificação TypeScript.

## Roteiro de validação manual na prévia

1. Iniciar uma partida nova e observar a loja inicial (uniforme, sem consumo do contador).
2. Montar uma composição concentrada em um trait (por exemplo, arcanistas ou atacantes).
3. Atualizar a loja sucessivamente, incluindo atualizações pagas, e observar o aumento de oportunidades úteis sem perder personagens fora da composição.
4. Manter cópias na taverna e conferir as oportunidades de fusão imediata.
5. Trocar a composição (vender, guardar ou trocar unidades) e observar a mudança de pesos na loja seguinte, mantendo o contador acumulado.
6. Sair e continuar a partida pelo menu, conferindo que a loja e o estado da proteção foram preservados sem novo sorteio.
7. Confirmar que a experiência de investir em traits rende mais sinergia e evolução e que ainda há variedade para mudar de estratégia.
