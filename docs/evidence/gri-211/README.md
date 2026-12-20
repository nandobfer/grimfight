# GRI-211 · Experiência na Aventura

`XP_CSV=docs/evidence/gri-211/routes.csv pnpm test __tests__/game-adventure/AdventureExperienceBalance.test.ts` reproduz o levantamento com plantas e encontros do gerador do jogo. Cada série começa no primeiro andar e usa o saldo após o chefe como entrada do andar seguinte. O CSV recorta cinco andares. A projeção supõe que os grupos das salas visitadas sejam derrotados e não simula o combate.

## Comparação controlada no jogo

Dark Dungeon pequena, semente 3, Laherce solo, sem equipamentos nem recrutamento, vida inicial cheia e Rei Esqueleto com 1.800 HP nas duas partidas. `AdventureExperience.browser.test.cjs` usa os controles de movimento, mira e interação; o piloto lê a planta e os golpes para escolher a direção. Sem teleporte, alteração de atributos ou entrega de itens. Tempos pelo relógio de combate, em segundos. [Vídeo do confronto](desktop.webm).

|Rota|Abates antes do rei|Entrada|Primeira evolução|Luta|Resultado após o rei|
|---|---:|---|---:|---:|---|
|[Direta](rota-0.json) · 4→8→9→10→6→7→3|3|[Nv. 1, 75/100 XP](ficha-0.png), 200/200 HP|93,6|[56,43](rei-0.png)|Vitória, Nv. 2, 75/120 XP|
|[Exploração](rota-1.json) · 4→0→4 e depois o mesmo percurso|4|[Nv. 2, 0/120 XP](ficha-1.png), 260/260 HP|37,6|[41,32](rei-1.png)|Vitória, Nv. 2, 100/120 XP|

Para reproduzir, siga ao sul da entrada, depois a leste, norte e leste até a antessala. No desvio, primeiro vá ao norte, derrube o esqueleto e volte ao centro da entrada. Mate os três esqueletos da sala 6 à distância, mire o portão e use E. Saia das áreas anunciadas pelo rei. O desvio atrasou a entrada na batalha em 12,2 s, mas a luta foi 15,1 s mais curta (26,8%). As duas partidas terminaram sem queda, reanimação ou perda de vida observada contra o rei. O ganho de sobrevivência demonstrado aqui é a reserva adicional de 60 HP; este par não mede uma diferença na taxa de vitória. O piloto anterior ficou preso em uma porta em algumas tentativas; a volta pelo centro foi incluída no roteiro.

## Rodada 1 — comparação jogável por formação

`AdventureExperience.browser.test.cjs` executa os dois caminhos na mesma configuração. Na pequena 3, exige vitória nos dois, a primeira evolução no desvio antes do rei, nível de entrada maior, mesma vida proporcional, equipamentos, personagens e vida máxima do rei, além de XP adicional pela vitória. O início e o fim da batalha são medidos no relógio do anfitrião. O dano aqui é a perda de HP observada entre quadros, sem contar escudo absorvido. Uma cura simultânea pode mascarar dano. Os totais de vida somam os integrantes.

|Mapa e formação|Rota|Abates|Entrada (nível / XP parcial)|Vida de entrada|HP do rei|Luta|XP total após vitória|
|---|---|---:|---|---:|---:|---:|---:|
|Pequena 3, solo|Direta|3|1 / 75|200/200|1800|62,20 s|175|
|Pequena 3, solo|Desvio|4|2 / 0|260/260|1800|56,12 s|200|
|Pequena 3, dupla|Direta|3|1 / 75|420/420|3060|63,35 s|175|
|Pequena 3, dupla|Desvio|4|2 / 0|546/546|3060|48,11 s|200|
|Média 15, recrutamento|Direta|2|1 / 19|750/750|2340|41,04 s|119|
|Média 15, recrutamento|Desvio|4|1 / 38|750/750|2340|44,73 s|138|
|Grande 11, grupo completo|Direta|6|1 / 45|2063,46/2100|4500|29,40 s|145|
|Grande 11, grupo completo|Desvio|7|1 / 52|2010,46/2100|4500|26,92 s|152|

**Dupla:** mesmos percursos da pequena acima. Dois Chromium independentes, WebRTC com sinalização local. Laherce percorre o mapa; Megumin guarda a entrada e recebe o crédito a distância. Ambos confirmam o portão, miram o rei e saem das áreas anunciadas. Sem itens, dano injetado ou teleporte de teste. Os dois clientes registraram 75→175 e 100→200 XP. A primeira evolução no desvio ocorreu aos 43,38 s. A luta encurtou 24,1%, mas o desvio custou 17,07 s e a vitória chegou 1,83 s depois. Nas duas lutas, ambos sobreviveram com zero perda observada (0%), sem queda nem reanimação. Ensaios com vida proporcional diferente foram excluídos da comparação controlada.

**Grupo completo:** 26→27→28→22→16→10→9→8→7→6→0; o desvio acrescenta 26→25→26 no início. O botão de prévia Grupo completo prepara Arthas, Vania, Yue, Grok e outro Arthas junto de Laherce. A caminhada, os abates e a luta usam o jogo real, sem equipamentos. Os seis sobreviveram nas duas rotas sem queda, reanimação ou perda de HP observada contra o rei (0%). O desgaste de exploração difere. O desvio de uma sala não virou nível aqui; a diferença de tempo não demonstra ganho de poder por XP nessa planta.

Para reproduzir, use `WIDTH=960 HEIGHT=600 CHROMIUM_GUEST=1 LOCAL_SIGNAL=1 PREVIEW_URL=http://127.0.0.1:19211` e `node --test __tests__/game-adventure/AdventureExperience.browser.test.cjs`. Solo é o padrão. Acrescente `DUO=1` para a dupla ou `DUNGEON_SIZE=Grande DUNGEON_SEED=11 FULL=1` para o grupo completo. `XP_RESULTS=/tmp/rota` salva os registros `-0.json` e `-1.json`.

Dados brutos em [partidas.json](partidas.json): `one`, `double`, `grok`, `six`, sempre direta e desvio. A pequena repete a rota 4→8→9→10→6→7→3 com o desvio 4→0→4. No solo Laherce também venceu ambas sem perda de vida contra o rei. Tempos variam entre execuções.

**Recrutamento:** `DUNGEON_SIZE=Média DUNGEON_SEED=15 RECRUIT=1`. Laherce percorreu 14→9→4→3→2→7→6→5→10→15, com 2→1→2 no desvio. Grok entrou pelo diálogo na antessala em ambas. Os dois sobreviveram sem queda, reanimação ou perda de vida contra o rei (0%). Nas duas rotas a evolução veio ao vencer o chefe. O piloto foi validado nas plantas indicadas; em outras sementes, como a média 11, pode parar em uma porta.

## Distribuição

[Dados brutos](routes.csv): 0 a 27, 42 e 182 em cada tamanho, 20 andares consecutivos, 1.800 plantas, 10.800 combinações de andar, rota e curva. A curta usa o menor número de ligações até o chefe; a parcial inclui desvios até cobrir cerca de dois terços dos encontros (arredondados); a completa visita todos. Um encontro cruzado em mais de um trecho conta uma vez. Algumas plantas já atingem a meta parcial na rota curta. Os créditos independem de herói, composição e equipamento, portanto os registros são comuns a essas configurações. A GRI-209 estava ausente da `origin/main` (`ef772777`); não há guardas de tesouro nesta amostra.

|Curva e rota|Nível 2 antes do primeiro rei|Média de nível antes dos reis 1 / 2 / 5 / 10 / 20|
|---|---:|---|
|A curta|9/90|1,10 / 2,47 / 6,38 / 12,53 / 24,62|
|A parcial|25/90|1,28 / 3,01 / 7,86 / 14,92 / 28,34|
|A completa|90/90|2 / 4 / 10 / 18 / 34|
|B curta|12/90|1,13 / 2,79 / 6,37 / 11,60 / 21,37|
|B parcial|52/90|1,58 / 3,04 / 7,27 / 13,20 / 24,18|
|B completa|90/90|2 / 4 / 9 / 16 / 29|

Ambas exigem 100 XP inicialmente. A acrescenta 12 por nível, distribui 155 entre os monstros (peso forte 1,5), concede 80 pelo rei e aumenta recompensas em 12% da base por andar. Multiplica vida, AD e AP por 1,5 no nível 2 e soma 0,12 por nível posterior. **B**, escolhida, usa respectivamente 20, 175, 2, 100, 10%, 1,3 e 0,14. Na exploração parcial, B alcançou a meta em 16/30 pequenas, 16/30 médias e 20/30 grandes; A em 9, 8 e 8. A vantagem persiste no andar 20 sem aumentar o orçamento por tamanho.

## Abertura

Antes da XP, novas partidas começavam no nível 2 (fator 1,5) e a vitória concedia um nível independentemente do caminho. Na primeira experiência com nível 1 e inimigos sem ajuste, Laherce sem itens caiu nas duas rotas na pequena 182: 29 XP na direta, 59 XP passando pela sala 4. Megumin sem itens caiu no arqueiro na pequena 12, com 0 e 35 XP. São ensaios de uma estratégia específica de mira e movimentação, sem inferir taxa de vitória populacional.

O ajuste aplica 65% da vida, AD e AP originais aos inimigos do primeiro andar, exceto o rei. Mantém o CR usado para distribuir XP e loot. Na pequena 12, Laherce venceu o arqueiro da sala 5 na direta e chegou ao rei com 70 XP e menos de 5 de vida. Caiu após cerca de 36 s, com o rei ainda em 646/1800. Pelo desvio chegou a 105 XP e caiu antes do portão. Megumin ainda caiu diante do arqueiro após o desvio. A abertura permanece perigosa para personagens frágeis sem equipamentos.

## Alcance das medições

O levantamento das duas curvas até o andar 20 é de distribuição de XP. O par de combates acima usa B. Não foi executado o cruzamento completo de partidas reais entre curvas, formação, herói, loot natural e profundidade. O balanceamento com guardas e o salvamento no meio do andar dependem da integração da GRI-209.

## Verificações no Phaser

Prévia local `pnpm dev-nolog`, Chromium Playwright 1.65.1, `PREVIEW_URL=http://127.0.0.1:19211`. Executar os arquivos abaixo de `__tests__/game-adventure/` com `node --test` no contêiner Playwright com `playwright-core` disponível. `ADVENTURE_SHOTS` indica a pasta de saída de imagens e vídeos. As provas técnicas de eventos e persistência usam preparação programática isolada das rotas por controles.

- `AdventureExperienceHud.browser.test.cjs`, média 42: [movimento](mobile/movimento.png), [vídeo](mobile/touch-xp.webm), [Megumin](mobile/heroi.png), [Grok](mobile/companheiro.png) e [paisagem](mobile/paisagem.png). No Canvas 390×844, a faixa dourada mediu 18 px de 18,72 previstos. A ficha aberta foi atualizada no abate por Grok: grupo no nível 2 com 75/120, companheiro sem mana no nível 1, 162 XP desde o recrutamento. O mesmo fluxo passou no desktop WebGL (`WEBGL=1 WIDTH=1024 HEIGHT=600`); a leitura de pixels foi feita apenas em Canvas.
- Na mesma partida, a interceptação de `Storage.setItem` capturou o pedido com o saldo vivo e simulou falta de espaço: nenhuma gravação parcial. Após substituir Grok, o segundo pedido gravou o mesmo progresso com serial 2 e histórico zero. A nova cena leu o progresso no andar 2 com um único ouvinte de XP. A escrita nesta base é síncrona; a pendência foi inspecionada no limite da gravação.
- `LOCAL_SIGNAL=1 CHROMIUM_GUEST=1` com `AdventureExperienceCoop.browser.test.cjs`, média 182: dois Chromium, sinalização local e canal WebRTC. Primeiro abate: 10 XP para ambos. Após recrutar Grok e derrubar o convidado, abate pelo NPC: grupo 21, Grok 11. Fechamento do canal, outros abates durante a reserva e sincronização integral: anfitrião e convidado retornaram `[nível 2, total 175, saldo 75, Grok 165]`. O convidado continuou caído.
- `expeditionBrowser.cjs --test-name-pattern=Maximus` (passar a opção antes do arquivo), média 42, grupo completo e equipamentos da prévia de teste: duas vitórias, 5 NPCs mantidos, andar 2 com 30 de ouro e andar 3 com 60, ambos no nível 2. Retomada e encerramento sem mudança nas chaves da Torre.
- Vitest: três mutações em cópia isolada fizeram falhar os três casos correspondentes. Sem consumir a fonte, o segundo crédito deu 59 em vez de zero. Sem capturar a XP viva, a gravação ficou incompatível com o histórico do NPC. Sem atualizar a formação, os dois níveis exibidos permaneceram em 1 após o salto para 3. A suíte da Aventura passou com as três proteções presentes.
