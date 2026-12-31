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

- `__tests__/game-creatures/Neryssa.browser.test.cjs`: Chromium, Canvas e WebGL. Verifica a alternância por lançamento na Torre e na Aventura com jogadora ou companheira. As gravações foram feitas com o servidor local de desenvolvimento, fora do Opex.
- `__tests__/game-creatures/{NeryssaAbility,LifeTideRules,NeryssaCombat,LifeTideFlow,NeryssaRigAtlas,CharacterDisplayName}.test.ts`: potência e patamares, perímetro, avanço, seleção, empurrão, troca de alvo, morte, eco, Winter, ataques, níveis, itens, retrato e clipes.
- `__tests__/game-fx/LifeTideFx.test.ts`: posição, escala, profundidade e remoção do ouvinte da bolha.
- `__tests__/game-adventure/{AdventureNeryssa,AdventureNeryssaResume,AdventureNeryssaMultiplayer,AdventureA10Catalog,AdventureA10Support,AdventureA14Roster}.test.ts`: sala e corredor, cobertura, seleção e recrutamento, retomada com dois voos, entrada do convidado durante a viagem e descarte.
- Mutações locais: comparar vida absoluta, retirar a guarda de morte e fixar a profundidade da bolha provocaram falhas nos testes correspondentes. As três mudanças foram revertidas antes da execução final.

Na Aventura solo em Canvas, o teste também salvou o trecho defensivo após o primeiro impacto, recarregou a página, usou **Continuar sozinho** e comparou o estado completo da corrente antes do próximo quadro. A corrente retomada concedeu o escudo sem repetir o primeiro ataque.

O teste multiplayer entrega quadros entre duas cenas simuladas. Ainda falta conferir o transporte e a reconexão de dois jogadores pela rede e o aceite artístico na prévia publicada. Suíte global, TypeScript e validação global dos inventários ficam no GitHub Actions.
