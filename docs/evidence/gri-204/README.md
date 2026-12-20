# GRI-204 · Aventura

## Reprodução

Com `pnpm dev-nolog --host 127.0.0.1 --port 18205`, abra **Jogar → Aventura**, masmorra média, seed **42**. O botão `<>` fica entre o ouro e a mochila. Pesquise um item, selecione na lista e pressione **spawn**. Repita sem alterar a seleção. **Esc** fecha o painel; **I** abre a mochila. Selecione o item e use **Equipar**. Confira a ficha, ataque um inimigo e se afaste até cessarem os impactos. A mochila deixa o tempo passar. Para pausar no solo feche o painel e use **Esc** de novo.

Os testes usaram contextos descartáveis do Chromium e Firefox, renderização Canvas e WebRTC com troca local de SDP (`LOCAL_SIGNAL=1`), sem servidor de sinalização da produção. O auxiliar `economyBrowser.cjs` usa `PREVIEW_URL=http://127.0.0.1:18205` e aceita `ADVENTURE_SHOTS` para gerar PNGs e WebM em outra pasta. As gravações aqui foram comprimidas em MP4, a 8 quadros/s. Foram capturadas antes da integração do comércio da GRI-202. Os testes de debug e acúmulos foram repetidos após a integração.

```sh
pnpm test __tests__/game-adventure
PREVIEW_URL=http://127.0.0.1:18205 LOCAL_SIGNAL=1 pnpm exec node --test --test-concurrency=1 __tests__/game-adventure/AdventureDebug*.browser.test.cjs __tests__/game-adventure/AdventureCombatProgress.browser.test.cjs
PREVIEW_URL=http://127.0.0.1:18205 LOCAL_SIGNAL=1 COOP=1 pnpm exec node --test __tests__/game-adventure/AdventureEconomyReconnect.browser.test.cjs
PREVIEW_URL=http://127.0.0.1:18205 pnpm exec node --test __tests__/game-adventure/AdventureTower.browser.test.cjs
PREVIEW_URL=http://127.0.0.1:18205 LOCAL_SIGNAL=1 pnpm exec node --test --test-name-pattern='^Maximus$|^Coop$' __tests__/game-adventure/expeditionBrowser.cjs
```

## Resultados observados

* **Criação:** Laherce criou Kraken, Cajado do Arcanjo, Titan e Guinsoo, repetiu o último e completou os 20 espaços. A tentativa seguinte mostrou **Mochila cheia.** As cópias tinham identificadores distintos e ouro, chão e ofertas ficaram intactos. [Painel](repetido.png) · [recusa](cheia.png) · [mochila](mochila.png) · [vídeo](debug.mp4).
* **Ataque:** o roteiro posiciona Laherce perto de um monstro da masmorra, mira com o mouse e espera perda de vida do inimigo e crescimento dos dois atributos antes de abrir a ficha. Retorna à entrada para interromper os impactos. AD `41,25 → 42 → 41,25`; ataques/s `1,5525 → 1,568025 → 1,5525`. A vida final permaneceu inferior à inicial. [Vídeo](ataques.mp4) · [antes](base.png) · [durante](ataque.png) · [depois](expirado.png).
* **Cooperativo, seed 182:** Maximus equipou Titan e Laherce equipou o Cajado em mochilas separadas. Para alcançar o teto de modo reproduzível, o teste chamou `takeDamage` na autoridade com um monstro da cena como origem. Observou a escala no convidado, a perda de vida e o ganho de atributos no anfitrião. A escala passou de `1` para `1,5` com 25 cargas e retornou a `1`; vida `617,75` antes e depois da expiração. O AP do convidado cresceu e voltou à base. O teste interrompeu o canal de estado e conferiu a recuperação da mochila. [Anfitrião](grupo.mp4) · [convidado](grupo-j2.mp4) · [Titan](titan.png) · [Cajado](cajado.png) · [retorno](reconectado.png).
* **Registros:** [base](base.json), [ataque](ataque.json), [expiração](expirado.json), [grupo](antes.json), [crescimento](titan.json), [reconexão](reconectado.json). `now` e `deadline` são milissegundos de simulação. Durante um confronto a última atividade é `deadline − 5000`; zero indica confronto encerrado. `generation` diferencia confrontos da mesma unidade.
* **Toque e pausa:** Megumin, seed 42, tela 844 × 390, busca com setas e Enter, criação por toque. A prévia de expedição completa o grupo; o teste equipa dois Arthas diretamente pela economia em cenário controlado. Somente o atingido acumulou AP; ele expirou enquanto Megumin renovou o próprio prazo. A pausa congelou o relógio. A base integrada não inclui a interface de equipamento de NPC da GRI-203.
* **Chefe e retomada:** `?preview=expedition`, **Grupo completo**, **Equipamentos**, **Antessala**, **E**, confirmar entrada. Maximus solo e dupla com Laherce derrotaram o Rei Esqueleto em dois andares, desceram e retomaram o terceiro com 60 de ouro. O cooperativo verificou queda, reanimação e movimento após retorno. Os vídeos mostram as lutas completas; os quadros avulsos ilustram a entrada. [Solo](Maximus.mp4) · [anfitrião](Coop.mp4) · [convidado](Coop-j2.mp4).
* **Torre:** o teste criou Kraken pelo formulário de itens, percorreu os três pilotos na Aventura, verificou as chaves locais e retomou a Torre até concluir outra rodada. O teste de comércio cooperativo também passou com perda de confirmação, reconexão e reversão da escala de Titan.
* **Regras controladas:** Vitest cobre os limites temporais, danos com escudo e sem emissão, cópias duplicadas, conversões, amplificações, estágios de Arcanist, gastos do andar, conflitos de revisão e cancelamento de ataque ao abrir o painel. A composição de Arcanist é exclusiva do teste.

## Revisão 1 · seed 42, prévia de expedição

```sh
PREVIEW_URL=http://127.0.0.1:18205 CONTINUITY_REPORT=/tmp/opencode/continuidade.json pnpm exec node --test --test-concurrency=1 --test-name-pattern='Continuidade|Sterak|toque' __tests__/game-adventure/AdventureCombatProgress.browser.test.cjs __tests__/game-adventure/AdventureDebugTouch.browser.test.cjs
```

* **Isolamento:** com o debug aberto, o teste tenta focar os botões da expedição, percorre o painel com Tab e Shift+Tab e clica nas coordenadas de **Queda** e **5**. Cada clique fechou o painel e devolveu o foco ao botão de código. Vida, andar e armazenamento permaneceram iguais.
* **Sterak:** Laherce equipa uma cópia criada pelo menu. O atalho **5** executa a descida e grava a cópia no checkpoint. O teste repõe a vida e limpa o escudo antes de cada golpe, usando `takeDamage` com um monstro da cena. O primeiro golpe abaixo do limiar concedeu escudo e gravou o ID. A mesma cópia não concedeu outro escudo após recálculo, expiração e reentrada, nem após recarregar a página e escolher **Continuar sozinho**. O atalho **10** iniciou outro andar e a proteção voltou a disparar.
* **[Continuidade de Kraken e Guinsoo](continuidade.json):** o roteiro posiciona dois monstros da masmorra sucessivamente na mesma linha de tiro. A mira usa o mouse; os IDs e a vida vêm dos alvos atingidos. Entre os impactos decorreram 2,245 s. As cargas por cópia passaram de 1 para 2 no mesmo confronto. Na entrada, após a expiração, a ficha voltou a 41,25 de AD e 1,5525 ataques/s, sem cargas. Com **Antessala** e **Grupo completo**, a composição mudou e o primeiro impacto no Rei Esqueleto abriu o segundo confronto com uma carga por cópia. Nove impactos em 5,438 s elevaram as cargas de 1 para 9, o AD de 49,5 para 55,5 e a velocidade de 1,568025 para 1,697946 ataques/s. O teste compara cada impacto com o prazo e as cargas anteriores, e confere os atributos e as cargas recebidos pela mochila.
