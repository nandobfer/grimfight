# GRI-183 · Aventura A08

## Execução no navegador

Dark Dungeon média, Chromium em Playwright, 1366 × 768. [Sequência solo](solo.webm) na seed 42, na ordem da tabela. `AdventureA08Solo.browser.test.cjs` inicia tentativas novas na prévia, aponta o mouse para o combatente próximo, envia movimento e verifica equipamento no personagem. Os valores abaixo contam eventos `afterAttack` e `cast` observados durante cada trecho. Uma investida também pode emitir `afterAttack`. O número de eventos não mede o dano e não comprova cada efeito passivo.

| Herói | afterAttack | cast | Equipado | Formação vista nos dois clientes |
|---|---:|---:|---|---|
| [Mordred](solo-mordred.png) | 1 | 1 | sim | A |
| [Lizwan](solo-lizwan.png) | 2 | 1 | sim | C |
| [Grok](solo-grok.png) | 2 | passivo | sim | C |
| [Arthas](solo-arthas.png) | 1 | 1 | sim | C |
| [Frank](solo-frank.png) | 2 | passivo | sim | C |
| [Dracula](solo-dracula.png) | 1 | 1 | sim | A |
| [Rukia](solo-rukia.png) | 4 | 1 | sim | A |
| [Ymir](solo-ymir.png) | 1 | 1 | sim | B |
| [Lalatina](solo-lalatina.png) | 1 | 1 | sim | B |
| [Fandral](solo-fandral.png) | 1 | 1 | sim | A |
| [Ragnaros](solo-ragnaros.png) | 2 | 2 reações | sim | B |
| [Clover](solo-clover.png) | 2 | 1 | sim | D |
| [Iago](solo-iago.png) | 4 | passivo | sim | D |
| [Edno](solo-edno.png) | 3 | 1 | sim | B |

### Cooperativo · seed 182

Dois navegadores, sinalização local de testes (`partySignal.cjs`). Gravações de [Mordred](mordred.webm) e [convidado](mordred-j2.webm), [Edno](edno.webm) e [convidado](edno-j2.webm). A barreira está visível nas capturas de [anfitrião](edno-0.png) e [convidado](edno-1.png). As câmeras seguem seus respectivos personagens.

| Grupo de NPCs | Anfitrião | Convidado |
|---|---|---|
| A | [captura](mordred-dracula-rukia-fandral-0.png) | [captura](mordred-dracula-rukia-fandral-1.png) |
| B | [captura](ymir-edno-lalatina-ragnaros-0.png) | [captura](ymir-edno-lalatina-ragnaros-1.png) |
| C | [captura](arthas-grok-frank-lizwan-0.png) | [captura](arthas-grok-frank-lizwan-1.png) |
| D | [captura](clover-iago-0.png) | [captura](clover-iago-1.png) |

Para reproduzir, iniciar `pnpm dev-nolog`, definir `PREVIEW_URL` para a origem local e `ADVENTURE_SHOTS` para uma pasta nova. Rodar `pnpm exec node --test __tests__/game-adventure/AdventureA08Solo.browser.test.cjs` e `LOCAL_SIGNAL=1 CHROMIUM_GUEST=1 HEROES=edno NPC_MATRIX=1 pnpm exec node --test __tests__/game-adventure/AdventureA08.browser.test.cjs`. A imagem usada foi `mcr.microsoft.com/playwright:v1.65.1-noble` com `CHROME_PATH=/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell`.

## Alcance das verificações

`AdventureA08Catalog`, `AdventureCombatFlow` e `AdventureTraits` cobrem seleção e recrutamento, cadência, impacto, perda de alvo, porta, retomada de deslocamento, interrupção, contadores, composição, comparação de atributos e disponibilidade de ressurreição. Ver [matriz de traits e itens de referência](../../../aicontext/game-adventure-heroes-a08.md). O botão Equipamentos testa a integração genérica; a tabela de referência não representa uma execução individual de cada combinação de item e trait.

Faltam a comparação visual individual com a Torre e os pilotos, a verificação dos casos especiais de cada kit em corredor, a descida e retomada com chefe, a reconexão com o serviço configurado e a conferência manual de uma run salva da Torre. A atuação como humano foi gravada em dupla para Mordred e Edno.

### Revisão 3 · Iago como anfitrião e companheiro

Com `HEROES=iago`, `NPC_MATRIX=1`, seed 182 e sinalização local, os dois Chromium passaram pelas quatro formações. A cada lote, o observador descarta as trajetórias anteriores. O anfitrião identifica o sprite pelo conjunto de efeitos ativos do conjurador e o convidado verifica o ID de rede e a trajetória. Em uma prova adicional, inseri um tornado do anfitrião sem dano antes do ataque do NPC. Os dois navegadores registraram os efeitos 37 e 38, nessa ordem, e a verificação selecionou o 38, pertencente ao companheiro.

### Revisão 2 · Steel Tempest

No Chromium, o teste fornece uma entrada determinística a `rollDestiny` somente durante a rolagem de Iago. Em solo (seed 42), exige o lançamento durante o movimento pelo teclado. No cooperativo (seed 182, sinalização local), Iago atua como NPC junto de Clover. Nos dois casos o teste acompanha o sprite desde a origem, mede o avanço em linha reta na direção do alvo e exige uma perda de vida atribuída a Steel Tempest nesse alvo. O convidado também precisa exibir `fx-iago-whirlwind` na trajetória observada pelo anfitrião. Os dois cenários passaram.

Controle negativo em uma sessão solo isolada: substituí `landAttack` na instância de Iago pelo ataque básico seguido da rolagem, omitindo o lançamento. Houve um impacto e a rolagem máxima, com zero tornados. A verificação de Steel Tempest rejeitou esse cenário.

### Revisão 1 · verificações adicionais (sem substituir as gravações acima)

Solo, Chromium, seed 42: os 14 heróis passaram. O teste registra a vida antes e depois de `takeDamage`, o atacante e a fonte. Confere a catalisação de Lizwan e os sprites no alvo, o congelamento e descongelamento do inimigo vivo de Ymir, o escudo obtido, a cura de Frank, a aceleração de Grok e os impactos das habilidades ofensivas. Para Iago observa a rolagem real, sem exigir um resultado específico do dado. Em Mordred, o adversário recebe vida adicional no teste para sobreviver a um teletransporte crítico até o ataque básico.

Em Chromium, com sinalização local, a matriz da seed 182 verifica perda de vida no alvo atribuída ao ID de **cada** NPC. O teste aumenta a vida do adversário para dar tempo de todos atacarem. A simulação continua resolvendo os golpes. As quatro formações passaram, incluindo a comparação das posições dos sprites em ambos os clientes: chegada de Mordred (A), onda de Ymir (B), aplicação de veneno de Lizwan (C) e trajetória da lâmina de Clover (D).

`AdventureCombatFlow` verifica mana a cada impacto de Rukia e depois do retorno, o relógio Phaser do clipe de Ymir na retomada e a expiração do saldo da Égide com escudo aliado, inclusive após salvar. `AdventurePartyMultiplayer` reproduz uma troca de postura entre a abertura e o aceite de uma oferta por outro jogador.
