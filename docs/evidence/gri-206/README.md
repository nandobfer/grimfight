# GRI-206 · Luz e exploração na Dark Dungeon

Referência `f7b26fa202`; resultado na branch `feat/gri-206-aventura-iluminacao-dinamica-com-phaser`. Chromium headless (Playwright 1.65.1), Linux compartilhado, SwiftShader para WebGL. A campanha usa seed 42, planta média, primeiro andar, salvo indicação em contrário. As gravações mantêm o tempo real do servidor, inclusive os quadros lentos.

## Reprodução

### Parede, quina e porta · revisão 1

| Perfil | Referência | Com sombras e névoa incremental | Volta à sala |
| --- | --- | --- | --- |
| Alto | [Antes](before/high.webm) | [Depois](after/high.webm) | [Comparação](comparison/high.jpg) |
| Normal | [Antes](before/normal.webm) | [Depois](after/normal.webm) | [Comparação](comparison/normal.jpg) |
| Econômico | [Antes](before/low.webm) | [Depois](after/low.webm) | [Comparação](comparison/low.jpg) |
| Canvas | [Antes](before/canvas.webm) | [Depois](after/canvas.webm) | [Comparação](comparison/canvas.jpg) |

Os vídeos são passagens independentes, com durações diferentes. Compare pelo marco da porta e pela posição do herói. Os arquivos JSON ao lado dos vídeos registram os pontos atingidos na execução sem gravação.

Inicie `pnpm dev-nolog` e defina `PREVIEW_URL` com a origem do Vite. Use `pnpm exec node __tests__/game-adventure/<arquivo>` com Playwright e seus navegadores instalados. Neste servidor, o Chromium precisa das bibliotecas da imagem Playwright. Monte o projeto no contêiner e use a rede do host. `ADVENTURE_SHOTS` indica a pasta de saída dos testes de percurso, pixels e coop.

1. **Parede, quina e porta.** `AdventureLightingPerformance.cjs canvas normal high low` executa uma passagem sem vídeo para medição e outra gravada para cada argumento. Começa com Laherce em (480, 1952), envia comandos de movimento para os pontos em [routes.json](routes.json), interage com a primeira porta pelo comando de teclado e retorna à entrada. Cada JSON bruto inclui posições atingidas. Compare [antes](before/canvas.webm), [depois](after/canvas.webm) e [revisita lado a lado](comparison/canvas.jpg). Na prévia, caminhe devagar ao longo da parede, pare na quina, recue e repita. Passe de um batente ao outro, abra com E e volte até a sala entrar na memória. Confira o recorte dentro das pedras e a estabilidade ao parar.
2. **Transmissão.** `AdventureLightPixels.browser.test.cjs` injeta dois observadores a (848,1920) e (1008,1920) e alterna a intensidade de cada fonte. Mede quadrados de 8×8 no `postrender` nos dois pisos e nos dois relevos. Confira [Normal](pixels/closed-normal.png), [Alto](pixels/closed-high.png), [aberta](pixels/open.png) e [parede de uma laje](pixels/wall.png). O vermelho e o azul são exclusivos do teste. Na porta, o vermelho no relevo oeste foi 69,45 com e sem a fonte azul; o azul a leste foi 46,58 com e sem a vermelha. O teste forçou `WEBGL_lose_context` com ambos parados: as quatro médias RGB voltaram idênticas. Após abrir, o azul no piso à esquerda passou de 17,38 para 28,78. Na parede em (1792,416), o vermelho a oeste permaneceu em 30,75 e o azul a leste em 43,59 ao alternar a fonte oposta.
3. **Cooperativo.** `AdventureLightingCoop.browser.test.cjs` usa WebRTC entre Chromium e Firefox com sinalização local. [Megumin](coop/lights.webm) e [Laherce](coop/lights-j2.webm), em Canvas, aparecem separados por uma porta. O teste interrompe o canal, confirma a reposição de 1.462 linhas não vazias das faces, derruba o segundo humano e reanima com E. Os clipes omitem a espera de carga. Para o aceite manual, mova um herói enquanto o outro permanece parado e reúna os dois no mesmo ponto em WebGL.
4. **Rei Esqueleto.** `LIGHT_EVIDENCE=docs/evidence/gri-206/combat pnpm exec node --test --test-name-pattern=Megumin __tests__/game-adventure/expeditionBrowser.cjs`. Em `?preview=expedition`, o teste registra dois andares em Canvas. Exige vida reduzida e mudança de quadro ou tempo restante. Primeiro andar: [aviso](combat/1-strike.png) a 1.525 ms, vida 4.474/4.500; [Fireball](combat/1-fx-fireball.png) a 1.878 ms, vida 4.414; [Explosion](combat/1-explosion.png) a 18.437 ms, vida 1.477. Na prévia WebGL confira também a luz de uma explosão junto à parede e o desaparecimento da luz ao perder visão. Recolha os itens e desça pela escada.
5. **Ciclo de vida.** `expeditionDepth.cjs` com `DEPTH_REPORT` gera [resources.json](resources.json) em Canvas. Para [WebGL Normal](after/normal-depth.json), use `WEBGL=1 PRESET=normal WIDTH=960 HEIGHT=540` e `--test --test-name-pattern=estabilidade`. Em oito andares, do primeiro ao 10.000, o jogo manteve três luzes, três máscaras, um atlas, um ouvinte de restauração e dois de pós-atualização. Os números de FPS desse teste incluem concorrência com gravações e servem apenas de contexto para o inventário. `AdventureTower.browser.test.cjs` verifica a continuidade do save e joga a rodada seguinte na Torre.

### Cooperativo WebGL Normal

[Anfitrião](after/normal-coop/lights.webm) · [convidado](after/normal-coop/lights-j2.webm) · [amostras da luz](after/normal-coop/impact.json). Dois Chromium, `WEBGL=1 PRESET=normal WIDTH=800 HEIGHT=450`. O roteiro cria um `FireHit` no anfitrião para isolar a replicação. Os dois clientes registraram a luz em (492, 1952), com os mesmos parâmetros, em fases de 16,67 e 50 ms. Após fechar o canal de estado, o convidado recuperou 1.332 linhas de faces. A queda e a reanimação retiraram e devolveram a fonte de Laherce nos dois clientes. Duas tentativas a 960 × 540 excederam o prazo de reconexão; a passagem a 800 × 450 foi concluída sem alterar esse prazo. Os clipes de Canvas acima são da primeira implementação.

### Combate WebGL

[Gravação de Megumin](after/normal/Megumin.webm) · [aviso](after/normal/strike.png) · [Fireball](after/normal/fx-fireball.png) · [Explosion](after/normal/explosion.png) · [estados da simulação](after/normal/captures.json).

`AdventureCombatPerformance.cjs` usa `?preview=expedition`, grupo completo, equipamentos e entrada pela antessala. A mira acompanha o Rei Esqueleto. Use `COMBAT_DIR` para indicar a saída; só defina `ADVENTURE_SHOTS` na passagem gravada. A coleta exige dano ao chefe e progressão do quadro da magia ou do tempo restante do aviso. Em Normal, as luzes coincidiram com as posições dos sprites: Fireball a 1.840 ms (raio 85,22) e Explosion a 9.569 ms (raio 178,92). O aviso apareceu a 1.498 ms com 4.464 de 4.500 pontos de vida. As imagens são do canvas do jogo e o vídeo inclui a interface.

## Limites das medições

Passagens sem vídeo, 960 × 540, uma execução por combinação. Tempos em ms por quadro; a última coluna mede CPU dentro de `DungeonFog.sync`.

| Cenário | FPS antes → depois | Média | p95 | Névoa |
| --- | ---: | ---: | ---: | ---: |
| Exploração Canvas | 43,01 → 44,20 | 23,25 → 22,63 | 58,7 → 61,4 | 0,62 → 3,37 |
| Exploração Econômico | 5,92 → 2,91 | 168,99 → 343,96 | 288,3 → 921,4 | 4,23 → 8,87 |
| Exploração Normal | 8,55 → 6,23 | 117,02 → 160,51 | 182 → 268 | 2,96 → 1,90 |
| Exploração Alto | 8,26 → 7,84 | 121,12 → 127,56 | 176,8 → 175,4 | 2,40 → 1,30 |
| Combate Canvas | 52,70 → 60,37 | 18,97 → 16,57 | 45,2 → 21,8 | 0,03 → 0,58 |
| Combate Econômico | 9,00 → 6,70 | 111,17 → 149,16 | 160,6 → 272,8 | 0,14 → 0,68 |
| Combate Normal | 4,54 → 7,20 | 220,23 → 138,87 | 364,4 → 183,4 | 0,71 → 0,42 |
| Combate Alto | 4,84 → 2,64 | 206,44 → 379,17 | 314 → 607,6 | 0,69 → 1,28 |

Na exploração, o custo de névoa caiu em Normal e Alto frente à base. Em Canvas e Econômico o gradiente continua dependendo da posição do herói e custa mais que o recorte da base. Houve queda de FPS em todos os perfis WebGL durante a exploração e em Alto e Econômico no combate. As passagens foram separadas por cenário e gravação, mas o servidor é compartilhado. Em particular, a exploração no Econômico coincidiu com testes locais e o combate de referência no Normal com o build. A variação da carga limita a comparação.

Em [performance.json](performance.json), os percentis seguem a ordem mediana, p95 e p99. `costs` acumula tempos de CPU; `lighting` inclui preparação das sombras. Os arquivos `combat.json` ficam na subpasta de cada perfil. Faltam validação em GPU física, conferência humana na prévia, planta grande, memória gráfica e tráfego incremental. Os vídeos de combate e coop e a contagem entre andares concentram-se em Canvas e Normal.
