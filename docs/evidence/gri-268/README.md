# GRI-268 · Godric, o Bispo da Guerra

## Conferência na prévia

1. Abra `/preview/creature-godric`. Compare as quatro direções com as folhas [prateada](godric-sheet-1x.png) e [consagrada](godric_fervor-sheet-1x.png), também disponíveis em 4×. Veja o [retrato](godric-portrait-sizes.png). Os dois cortes atingem no quinto quadro; o primeiro tem oito quadros e o segundo, seis. A oração tem sete.
2. Na Torre, coloque Godric junto de Melisandre. Compare o primeiro golpe com os golpes durante a luz dourada e depois da expiração. No gráfico de dano, procure Attack, Fire Empowerment e Divine Fervor.
3. Acrescente Melo e Lalatrina. Para repetir a composição controlada do teste de loja, use Sinergizer Holy em Grok, Iago e Chichi. O ensaio usa artefatos reais com concessão definida e mantém o sorteio normal do jogo.
4. Em `/?preview=a08`, selecione Godric e seed 42. Compare mira e ataque automático, abra a ficha com C e retome a expedição durante a oração. Repita com Maximus e Godric como companheiro.
5. Em Debug → Sons → Godric, ouça A/B/C e compare com o início da oração. Os WebM registram imagem sem áudio. A escuta, a aprovação artística e a comparação manual dos presets gráficos ficam para a prévia. A automação verifica a emissão, não a qualidade percebida do som.

## Combate medido

O teste de navegador prolonga a vida dos combatentes para observar um ciclo inteiro. Mana e golpes seguem o jogo. Os JSON incluem tempo de combate em ms, mana, AP, velocidade, fonte, dano calculado e vida perdida. A troca de textura foi observada em `postupdate`, com arredondamento por quadro.

| Gravação | Primeiro cast | Espada acesa → apagada | Acertos Holy | Dados |
|---|---:|---:|---:|---|
| [Torre e Melisandre](tower.webm) | 6348 | 6698 → 10698 | 5 | [JSON](tower.json) |
| [Aventura solo](adventure.webm) | 6096 | 6441 → 10433 | 5 | [JSON](adventure.json) |
| [Aventura NPC](npc.webm) | 6026 | 6379 → 10350 | 5 | [JSON](npc.json) |

Godric é corpo a corpo, alcance de uma célula, sem projétil. A velocidade passou de 0,85 para 1,36, chegou a 1,785 com fogo e voltou a 0,85. No primeiro acerto consagrado da Torre, com 40 AP, o adicional tirou 34,23 de vida após variação. A repetição da Torre em WebGL por software registrou quatro acertos Holy e 3987 ms de textura ativa.

[Loja e patamares](holy.webm) · [Dados](holy.json): compra na reserva, convocação, retorno à reserva, venda e fusão ao nível 2. As colunas são nomes distintos, patamar e mana/s. Com 3/4/5/6/5/6 nomes, a mana/s foi 13/15/15/17/15/17. No teste de cura, Melo tinha 125/625 e recebeu 100 uma vez, mesmo após recomposições e golpe consagrado.

Com `GODRIC_METRICS=1` em `SinergizerIntegration.test.ts`, Holy 6 e Spirit Spear, em 30 s de contato nominal sem arredondamento de animações nem ataques recebidos: casts aos 3820, 7110, 10400, 13690, 16980, 20270, 23560 e 26850 ms. Janela ativa acumulada 23380 ms (77,9% incluindo a carga inicial). A oração de renovação interrompe o bônus; a velocidade não acumula.

## Persistência e cooperativo

Revisão 1: `GodricPersistence.test.ts` reproduziu a troca de fonte letal de Divine Fervor para Fire Empowerment. O save registra em `fervorIndex` quantos encantamentos de fogo salvos precedem o Fervor. Ao retomar, o primeiro adicional continua sendo o letal nas duas ordens. Saves antigos sem índice mantêm a ordem anterior de restauração (fogo primeiro). Os seis casos passaram. `GodricResume.browser.test.cjs` confirmou a posição zero no save solo e retomou as três fases.

Revisão 2: em `GodricCoop.browser.test.cjs`, após reconectar, o convidado abriu a ficha com `C`. O texto visível da habilidade passou de **Divine Fervor · Ativa** para **Divine Fervor · Carregando** quando a espada apagou. O teste mediu os ângulos enviados a `arc` e traçados por `strokePath` no retrato: antes de abrir a ficha, volta completa com 47/110 de mana; ao fechar com `C`, 64,55% da volta com 71/110 de mana. Os cenários de convidado e NPC passaram.

No navegador, o teste solicitou autosave, verificou a pendência, gravou, leu o armazenamento e retomou pelo menu. O tempo antes/depois coincidiu em cada captura: oração 226,68 ms, antes do impacto 3966,68 ms e depois do impacto 3481,71 ms. O primeiro ataque retomado acertou uma vez antes do impacto e zero vezes após ele. Em Vitest, substituir a captura ao gravar por uma cópia anterior à atualização fez falhar os dois casos com Melisandre. A restauração da leitura ao gravar passou nos quatro casos, incluindo ações legadas.

Cooperativo local em dois navegadores, seed 182: [anfitrião](godric.webm) e [convidado controlando Godric](godric-j2.webm), depois [anfitrião](godric-npc.webm) e [convidado](godric-npc-j2.webm) com NPC. Houve uma oração e uma ativação visual por cliente, um sino por cliente e um cast apenas no anfitrião. O primeiro caso fechou o canal de controle e confirmou a reconexão; o segundo reenviou o estado completo.

## Arquivos executados

Vitest: 207 casos passaram nos 16 arquivos abaixo, com caminhos explícitos sob `__tests__/`. O suporte inicializa o stub Phaser e a cena Game antes da Aventura.

- `game-creatures/Godric.test.ts`, `game-creatures/DivineFervor.test.ts`, `game-creatures/GodricRigAtlas.test.ts`
- `game-traits/HolyTrait.test.ts`, `game-traits/SinergizerIntegration.test.ts`
- `game-adventure/AdventureA08Catalog.test.ts`, `game-adventure/AdventureA14Roster.test.ts`, `game-adventure/GodricAdventure.test.ts`, `game-adventure/GodricPersistence.test.ts`, `game-adventure/GodricReplication.test.ts`
- `game-run/GodricRun.test.ts`, `game-audio/GodricAudio.test.ts`
- `creature-rig/GodricRig.test.ts`, `fx-rig/DivineFervorVisuals.test.ts`, `game-fx/DivineFervorLifecycle.test.ts`, `game-fx/FxContracts.test.ts`

Navegador: `game-creatures/Godric.browser.test.cjs` (quatro cenários e repetição da Torre em WebGL), `game-adventure/GodricResume.browser.test.cjs` e `game-adventure/GodricCoop.browser.test.cjs` (dois cenários). Usar servidor Vite local, `PREVIEW_URL`, Chromium com Playwright, `GODRIC_VIDEO` para as capturas da Torre e solo, `WEBGL=1` para repetir a Torre e `LOCAL_SIGNAL=1`, `CHROMIUM_GUEST=1`, `ADVENTURE_SHOTS` para o cooperativo.

Suíte completa, TypeScript, verificações globais de atlas, inventários e distribuição ficam para o GitHub Actions. O Vite avisou sobre `stopFlightSound` duplicado no `Projectile.ts` preexistente.
