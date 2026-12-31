# GRI-262 · Neryssa, a Guardiã das Marés

Neryssa é Druid, Sorcerer e Winter. Com Jacrost, compartilha Winter. Com Jadis, também pode lançar o eco de Sorcerer.

## Conferência visual

Capturas em Chromium local, na escala de jogo, com Canvas:

| Cenário | Imagem | Gravação |
|---|---|---|
| Torre, Rei Esqueleto e correntes simultâneas | [Torre](tower.png) | [Vídeo](tower.webm) |
| Aventura, Neryssa como heroína | [Heroína](adventure.png) | [Vídeo](adventure.webm) |
| Aventura, Jacrost e Neryssa como companheira | [Grupo](companion.png) | [Vídeo](companion.webm) |

Na preparação da Torre, abra **Debug → Neryssa — Maré da Vida**. Compare **Druidas** com **Druidas + Rod**. Na medição, o AP passou de 70 para 77: Druid também amplifica o bônus do componente. Em **AP elevado**, escolha o percentual antes de iniciar. A prévia acelera a geração de mana para sobrepor correntes; cada linha do painel identifica o lançamento, o impacto e o alvo. **Encerrar demonstração** retorna à partida.

Em `/?preview=a10`, inicie com Neryssa ou escolha Jacrost e adicione Neryssa em **Prévia · Grupo**. Aproxime o grupo do combate e encha o recurso. O jato azul ataca e o turquesa protege.

## Verificações

### Correção do CI

O rig declara a flutuação de Neryssa: a corrente translúcida fica alinhada ao pivô e o corpo permanece acima da linha do chão. A bolha e o clarão da pérola usam a seed visual do exportador. A personagem também passou a ter perfil de áudio de cajado.

Foram executados os arquivos afetados: `CharacterStoreShuffle`, `FreezeSpecialActions`, `NeryssaCombat`, `PlayableCharacterContracts`, `MovementContracts`, `PerformanceMonitorUi`, `PilotCombatAudio`, `ProjectileContracts`, `TraitContracts`, `FirePilotVisuals` e `PilotAtlases`. Os casos de loja e Winter mantêm as verificações de composição e congelamento com os dados atualizados. A suíte completa e o TypeScript do projeto ficam para o GitHub Actions.

### Revisão 5

Em `AdventureNeryssaMultiplayer.test.ts`, a Maré feriu um inimigo oculto, que voltou à visão e morreu por um golpe de Jacrost. Antes da correção, o convidado perdeu a explosão ao receber a morte. Depois, manteve o mesmo sprite na captura comum e na sincronização completa até perder a visão do alvo. Os oito testes passaram.

### Revisão 4

Em `AdventureNeryssaMultiplayer.test.ts`, o convidado passou a ver a explosão ao recuperar a visão da vítima viva. A sincronização completa reutilizou o sprite e a perda de visão seguinte o removeu. O caso falhou antes da correção e os sete testes passaram depois, incluindo os impactos letais e a dissipação de morte.

### Revisão 3

`AdventureNeryssaMultiplayer.test.ts` reproduziu a explosão indevida no quadro de um golpe letal contra um inimigo oculto. Após a correção, os seis testes passaram. Tanto a captura comum quanto a sincronização completa preservaram a visibilidade no instante do golpe, mesmo após mudar a visibilidade do cadáver. A morte visível de Neryssa continuou produzindo uma dissipação para o convidado.

### Revisão 2

- `AdventureNeryssa.test.ts`: com geometria em L, a IA passou de `pursuit` para `search` ao perder a heroína de vista. O jato manteve o caminho livre até o alvo e reduziu sua vida. O inimigo em busca permaneceu inelegível para uma nova seleção.
- `AdventureNeryssaMultiplayer.test.ts`: a morte por dano com um aliado vivo produziu uma dissipação no convidado. A captura completa para um convidado seguida da captura comum para dois preservou a bolha. O primeiro convidado reutilizou o mesmo sprite; ambos descartaram a bolha quando o efeito acabou no anfitrião.

Os três casos falharam antes da correção e passaram depois. Os dois arquivos somaram seis testes aprovados. A replicação foi verificada entre cenas simuladas, com captura e aplicação dos quadros de combate e A10.

### Revisão 1

- `AdventureNeryssa.test.ts`: a visão de Neryssa autoriza o lançamento. Depois, a corrente verifica a cobertura a partir da própria posição na região original. Recuar atrás da quina impede outro lançamento, mas o jato em voo ainda reduz a vida do alvo.
- `NeryssaCombat.test.ts`: com a mira básica em outro inimigo, Winter usa o congelamento da vítima da Maré para calcular o crítico.
- `AdventureNeryssaMultiplayer.test.ts`: a aplicação conjunta mostra uma bolha, removida no encerramento. A visão dos integrantes vivos sobre a corrente mantém o rastro após a morte de Neryssa até o último impacto.

Os três arquivos passaram nos 11 casos da rodada.

### Implementação inicial

- `__tests__/game-creatures/Neryssa.browser.test.cjs`: Chromium, Canvas e WebGL. Verifica a alternância por lançamento na Torre e na Aventura com jogadora ou companheira. As gravações foram feitas com o servidor local de desenvolvimento, fora do Opex.
- `__tests__/game-creatures/{NeryssaAbility,LifeTideRules,NeryssaCombat,LifeTideFlow,NeryssaRigAtlas,CharacterDisplayName}.test.ts`: potência e patamares, perímetro, avanço, seleção, empurrão, troca de alvo, morte, eco, Winter, ataques, níveis, itens, retrato e clipes.
- `__tests__/game-fx/LifeTideFx.test.ts`: posição, escala, profundidade e remoção do ouvinte da bolha.
- `__tests__/game-adventure/{AdventureNeryssa,AdventureNeryssaResume,AdventureNeryssaMultiplayer,AdventureA10Catalog,AdventureA10Support,AdventureA14Roster}.test.ts`: sala e corredor, cobertura, seleção e recrutamento, retomada com dois voos, entrada do convidado durante a viagem e descarte.
- Mutações locais: comparar vida absoluta, retirar a guarda de morte e fixar a profundidade da bolha provocaram falhas nos testes correspondentes. As três mudanças foram revertidas antes da execução final.

Na Aventura solo em Canvas, o teste também salvou o trecho defensivo após o primeiro impacto, recarregou a página, usou **Continuar sozinho** e comparou o estado completo da corrente antes do próximo quadro. A corrente retomada concedeu o escudo sem repetir o primeiro ataque.

O teste multiplayer entrega quadros entre duas cenas simuladas. Ainda falta conferir o transporte e a reconexão de dois jogadores pela rede e o aceite artístico na prévia publicada. Suíte global, TypeScript e validação global dos inventários ficam no GitHub Actions.
