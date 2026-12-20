# GRI-181 · Recrutamento

Prévia: `/?preview=party`. Para a composição especial, abrir `/?preview=party&shared` no anfitrião antes de criar a sala. As sementes do roteiro são 42 (solo) e 182 (cooperativo).

## Roteiro

Em **Jogar → Aventura**, use a planta média. Abra **Prévia · Grupo** no canto inferior direito. Escolha **Ir à antessala**, selecione o nome de um candidato compatível e pressione **E**. Voltar ou Esc deixa o aliado disponível. **Sortear oferta** usa a composição atual; **Restaurar oferta** repete o candidato. **Preencher grupo**, **Limpar NPCs** e **+** preparam formações para a inspeção. Somente o anfitrião controla esses atalhos. Sem a URL de prévia, chegue à sala anterior ao portão pela exploração normal.

| Cenário | Reprodução e resultado | Evidência |
|---|---|---|
| 1, 6 e 7 | Maximus aceita Arthas, ativa Noble e enche o grupo. Cancelar Vania, escolher Grok, verificar as duas perdas e confirmar a troca. Limpar, restaurar a oferta e confirmar a recusa. Preparar combate com Arthas. | [Vídeo](arthas.webm) · [Troca](replacement.png) · [Ficha](arthas-offer.png) |
| 2 | Laherce aceita Vania. Attacker ativo e Silver Bolt em combate automático. | [Vídeo](vania.webm) · [Tela baixa](low-height/vania-offer.png) |
| 3 | Megumin aceita Yue. Fire Ray e queimaduras de Incendiary atingem inimigos. | [Vídeo](yue.webm) · [Eventos](yue-events.json) |
| 4, 9–11 | Maximus e Laherce consultam Grok. A recusa de J2 é enviada com atraso após a decisão de J1. Ambos recebem um Grok, Colossi e Attacker. J2 se afasta, perde o canal de estado, reconecta e recupera a mesma identidade. Seguem combate e travessia. | [J1](grok.webm) · [J2](grok-j2.webm) · [HUD](grok-hud.png) |
| 5 | Ativar **Humanos com trait comum** no anfitrião. Laherce e Vania recebem Grok pelo sorteio. O Vitest inclui também Megumin para testar a prioridade sobre Yue e o esgotamento dos nomes distintos. | [J1](shared.webm) · [J2](shared-j2.webm) |
| 8 e 12 | Preencher grupo, preparar combate no corredor, abrir com E e atravessar. Os cinco NPCs precisam atravessar vivos e chegar a até duas células do líder. Dano letal no humano encerra a partida mesmo com NPCs vivos. | [Vídeo](travessia.webm) · [Chegada](review-1/travessia-arrival.json) · [Derrota](defeat.png) |
| 13 | Criar uma run da Torre, visitar a Aventura com os três pilotos e grupo cheio, reiniciar e voltar. Conferir o armazenamento e jogar a próxima rodada da Torre. | `AdventureTower.browser.test.cjs` passou em Chromium. |

## Medições e limites

Na [rodada 2](review-2/retorno.json), o cenário `retorno` posiciona Arthas e Maximus em corredores distintos da entrada da seed 42. A rota exige uma curva. Com Maximus parado, Arthas entrou em `Retornando` a 496,4 px e voltou a `Acompanhando` a 125,1 px após 1,73 s de combate. Em uma execução separada, travar o NPC no primeiro ponto (480, 2016), a 256 px do líder, fez o teste falhar pelo prazo de 12 s mesmo com o HUD já indicando `Acompanhando`. Para repetir o percurso normal com a prévia local:

```sh
PREVIEW_URL=http://localhost:18181 PARTY_PREVIEW=1 PARTY_METRICS=docs/evidence/gri-181/review-2 pnpm exec node --test --test-name-pattern=retorno __tests__/game-adventure/partyBrowser.cjs
```

Na [rodada 1](review-1/), os registros de impacto associam a execução, o alvo escolhido (`aim`), a vítima (`id`), a vida, o número flutuante e o sprite do impacto. Para Silver Bolt, o teste verifica a própria flecha sobre o corpo atingido. Para Frost Strike, acompanha o alvo do corte inicial, pois os pilares posteriores escolhem outros alvos. Os registros de chegada guardam os IDs anteriores à abertura, o líder esperado e observado, a distância até ele (`gap`) e o avanço além do centro da porta (`beyond`), em pixels. Em `shared`, cada humano recruta um Grok. O teste verifica a separação (`split`) antes de J2 atravessar. Para reproduzir só os registros, substitua `ADVENTURE_SHOTS=docs/evidence/gri-181` por `PARTY_METRICS=docs/evidence/gri-181/review-1` no primeiro comando de navegador. Os vídeos originais antecedem essa ampliação do roteiro.

Os arquivos `<cenário>.json` guardam amostras por cliente, com relógio, identidade, formação, recursos e posições. `<cenário>-events.json` registra no anfitrião o consumo de mana, impactos por origem com vida antes/depois e pares de vida e velocidade. A prévia posiciona o grupo perto de novos encontros quando acabam os alvos visíveis. O combate usa a regeneração e os ataques do jogo.

Na gravação, [Arthas](arthas-events.json) completou a sequência 1 → 2 → 0; [Vania](vania-events.json) acertou dois Silver Bolts; Yue fez cinco conjurações, com cinco impactos de Fire Ray e 17 de Incendiary. [Grok](grok-events.json) começou com 632,5 PV e 1,15 ataque/s e terminou com 588,78 PV e 1,23 ataque/s. Os números são observações dessas execuções.

Chromium 1366×768 e Firefox 1280×800 em Econômico, além de Chromium 1024×500 em Normal. Renderização Canvas em contêiner, com gravação: [32,3 FPS](corridor.json) e [19,0 FPS](low-height/corridor.json) em amostras pontuais com seis vivos. Não demonstram 60 FPS sustentados. Faltam medições em GPU e validação em aparelho físico. Os vídeos foram coletados durante a implementação; alguns antecedem o ajuste da moeda e do espaçamento do HUD.

## Reproduzir as verificações

Servidor: `pnpm dev-nolog --port 18181`. No ambiente com `playwright-core` e navegadores da imagem `mcr.microsoft.com/playwright:v1.65.1-noble`, a partir da raiz:

```sh
PREVIEW_URL=http://localhost:18181 PARTY_PREVIEW=1 LOCAL_SIGNAL=1 ADVENTURE_SHOTS=docs/evidence/gri-181 pnpm exec node --test __tests__/game-adventure/partyBrowser.cjs
PREVIEW_URL=http://localhost:18181 PARTY_PREVIEW=1 PRESET=normal WIDTH=1024 HEIGHT=500 ADVENTURE_SHOTS=docs/evidence/gri-181/low-height pnpm exec node --test --test-name-pattern='vania|travessia' __tests__/game-adventure/partyBrowser.cjs
PREVIEW_URL='http://localhost:18181/?preview=party' PARTY_PREVIEW=1 pnpm exec node --test __tests__/game-adventure/AdventureTower.browser.test.cjs
```

O endpoint local de sinalização respondeu 503. `LOCAL_SIGNAL=1` troca as mensagens de sinalização via Playwright. Os dois navegadores usam RTCPeerConnection e canais de dados reais para a partida. A autenticação no Soketi e a passagem por TURN ficam fora desta execução. Para testar o serviço configurado conforme [o guia](../../adventure-multiplayer.md), omita `LOCAL_SIGNAL`.
