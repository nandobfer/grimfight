# GRI-56 — Helyna no atlas do rig 2D

Helyna humana mantém o cabelo verde comprido, a túnica marrom, a faixa de folhas e a magia nas mãos. Urso e onça usam o novo rig quadrúpede com silhuetas, passada e golpes próprios.

**Identidade das formas animais (decisão D1 do plano aprovado):** a preservação da identidade do LPC vale só para a forma humana. O dono do produto decidiu, no planejamento, que o urso e o gato deixam de ser os bípedes do LPC (homem-javali marrom e felino cinza com adorno rosa) e passam a ser animais quadrúpedes: um urso e uma onça, porque Helyna é uma druida metamorfa. A mudança de silhueta, postura, paleta e adornos nas comparações com o LPC é intencional e aprovada; o colar de folhas verde liga as duas formas à druida. O urso mantém a escala de 1,5× em jogo; em torno da origem `(0,5; 0,75)`, a linha visual dos pés desce cerca de quatro pixels, como no LPC.

**Onça maior (plano v2).** A pedido do dono do produto, a onça foi desenhada 20% maior (`DRUID_CAT_SCALE`). A figura cresce a partir dos pés, pela escala do osso `root` em todas as poses; a escala em jogo, a hitbox de 64 px e o LPC não mudam. Para caber no quadro de 64, a ponta da cauda passou a curvar para cima, o bote avança menos e os efeitos da garra e da mordida ficam mais perto do focinho (`fxInset`). Área opaca da onça, antes → depois:

| Vista | Antes (L × A) | Depois (L × A) |
| --- | --- | --- |
| Perfil parado | 46 × 27 | 51 × 31 |
| De frente | 20 × 26 | 24 × 31 |
| De costas | 20 × 31 | 24 × 37 |
| Ataque de perfil (com o efeito) | 53 × 32 | 55 × 37 |

Na tela, a onça fica com cerca de 31 px de altura parada, ante ~42 px da Helyna e do urso a 1,5×: maior que antes, mas ainda a forma mais baixa e alongada.

## Prévia e retrato

| Visual | Escala real | Impacto (1×) | Revisão a 2× | Antecipação · impacto · acompanhamento (2×) |
| --- | --- | --- | --- | --- |
| Helyna | [1×](preview-helyna-1x.webp) | [impacto](preview-helyna-impact.webp) | [2×](preview-helyna-2x.webp) | [antes](preview-helyna-2x-anticipation.webp) · [impacto](preview-helyna-2x-impact.webp) · [depois](preview-helyna-2x-follow.webp) |
| Urso | [1×](preview-druid_bear-1x.webp) | [impacto](preview-druid_bear-impact.webp) | [2×](preview-druid_bear-2x.webp) | [antes](preview-druid_bear-2x-anticipation.webp) · [impacto](preview-druid_bear-2x-impact.webp) · [depois](preview-druid_bear-2x-follow.webp) |
| Onça | [1×](preview-druid_cat-1x.webp) | [impacto](preview-druid_cat-impact.webp) | [2×](preview-druid_cat-2x.webp) | [antes](preview-druid_cat-2x-anticipation.webp) · [impacto](preview-druid_cat-2x-impact.webp) · [depois](preview-druid_cat-2x-follow.webp) |
| Todos os atlas do manifesto | [1×](preview-pilotos-1x.webp) | [impacto](preview-pilotos-impact.webp) | — | — |

O PNG LPC compara quatro ações; as quatro células de casting exibem “sem animação”. Nas três comparações, o ataque longo chega ao quadro 5 de 8 e o curto ao quadro 5 de 6. As folhas nos animais fazem a ligação visual com a druida. As folhas e o retrato vêm das mesmas partes usadas nos atlas.

Revisão a 2×: a prévia pausa o `attacking1` (atlas e LPC, quatro direções) em três momentos: no quadro anterior ao impacto, no impacto e no acompanhamento. O roteiro confere que os oito sprites estão parados exatamente nesse quadro antes de cada captura. O acompanhamento é o primeiro quadro depois do impacto cuja pose difere da do impacto nas quatro direções, comparando a região do atlas. Na Helyna o golpe fica parado por dois quadros (5 e 6), então o acompanhamento é o quadro 7. No urso e na onça é o 6. O relatório grava o quadro do atlas de cada direção em cada momento.

A vista `pilotos` mostra todos os atlas do manifesto da prévia, com 20 células cada. O roteiro lê o manifesto e confere três coisas: a quantidade, os nomes exibidos e a presença da Helyna, do urso e da onça. Depois da integração com a `main` são 25 atlas, com 500 sprites. O roteiro roda as prévias sozinhas com `GF_ONLY=previews` (relatório `helyna-previews.json`) e o combate sozinho com `GF_ONLY=combat`. Nas capturas: a Helyna junta a luz verde nas mãos antes e solta no impacto; o urso arma a pata erguida e a desce no impacto; a onça arma a garra e o golpe aparece no impacto. Em todos, o quadro seguinte mostra a recuperação. A revisão da arte em monitor desktop, fora do Chromium headless, fica com quem revisa a entrega.

[Retrato LPC × retrato do rig](portrait-sizes.webp): legado na primeira linha, novo na segunda; 64, 48, 35, 30 e 20 px, mais o avatar circular de 48 px. A arte nova é a primeira pose de idle, vista de frente, recortada pelo exportador de portraits.

## Combate e reversão

[Combate com atlas](battle-atlas.webp) · [Combate com LPC](battle-legacy.webp) · [Relatório do Chromium](helyna-check.json).

O cenário junta as três Helynas (humana na retaguarda, a do urso na frente, a da onça no meio) com Iago e Zombie (atlas) e Arthas e Fandral (legados), com Druid ativo. O combate corre pelo laço normal do jogo, com física, relógio de combate, eventos de animação e o temporizador da transformação. O roteiro só dá mana cheia no início, para que as três lancem a habilidade, e deixa o Zombie sem dano e com vida alta, para a luta durar mais que a transformação. Nenhum ataque, habilidade ou FX é chamado à mão. Para registrar o que o jogo fez, o roteiro só envolve estes métodos: `landAttack`, `hitBearCleave`, `drawRakeBite`, `shapeshift` e `returnToHuman` das Helynas, e o `takeDamage` do Zombie.

O relatório confere, nos dois visuais:

- todo ataque cai exatamente no quadro de impacto da animação que a textura atual está tocando (`helyna-*`, `druid_bear-*` ou `druid_cat-*`);
- a flecha nasce na posição da Helyna humana, no quadro de impacto;
- o cleave do urso e o Rake da onça acertam de fato. O Zombie é o único inimigo, então cada golpe tem um só alvo. Para cada dano atribuído a `Bear Cleave` (do urso) ou a `Rake` (cada pulso do sangramento, da onça), o roteiro confere:
  - a vida do Zombie cai;
  - o jogo mostra o número desse dano sobre ele;
  - no cleave, a área varrida cobre o corpo Arcade dele;
  - no Rake, a mordida é desenhada com as duas presas na posição dele.

  Na execução registrada, nos dois visuais, houve 8 golpes de cleave, 3 mordidas e 12 pulsos de Rake (`hits` no relatório);
- depois do passo da física, o corpo Arcade fica centrado no quadro desenhado, inclusive no urso a 1,5×;
- a troca de forma acontece em `fighting`, já com um quadro válido do atlas;
- a volta à humana vem do temporizador, ainda em `fighting`, e recupera textura e escala.

**Tempo (`timingChecks` no relatório).** Cada evento grava `CombatClock.nowMs`, o tempo simulado em que rodam os temporizadores de cena e as animações. Também grava o relógio dos tweens (`tweens.time × timeScale`). O roteiro confere três intervalos contra os valores que deriva da própria configuração, sem números fixos:

- do início da animação de ataque até o impacto, `(impacto − 1) × msPerFrame` da animação tocada, no relógio de combate;
- do impacto do urso até o golpe do cleave, o ponto em que o tween do corte passa do progresso de impacto (`FANDRAL_FLAME_SLASH_*`), no relógio dos tweens;
- da transformação até a volta, `HELYNA_TRANSFORMATION_DURATION_MS`, no relógio de combate.

A tolerância é de dois passos do relógio medido, porque cada evento só acontece numa fronteira de quadro. No cleave, são os passos dos tweens em volta do próprio golpe, e não o maior da partida. Na execução registrada, nos dois visuais:

- os ataques caíram exatamente no intervalo esperado;
- as duas transformações voltaram em `10000/10000` ms;
- o cleave caiu a 264 ms do impacto contra 175 ms esperados, com tolerância de 133 ms. São quatro passos de 66 ms do relógio dos tweens, já que o tween começa no quadro seguinte ao impacto.

A tolerância do cleave usa o maior passo dos tweens entre o impacto e o golpe, registrado quadro a quadro em `tweenTrace`. Na execução atual (plano v2, onça maior), o LPC repetiu os 264 ms em todos os golpes. No atlas, metade dos golpes também caiu em 264 ms; nos outros, o host travou o laço headless entre o impacto e o golpe, e um passo de tween chegou a ~1 s (o `maxLag` do Phaser limita esse passo). Esses golpes caíram entre 0,9 e 1,6 s, dentro da tolerância correspondente, e por isso só confirmam a ordem dos eventos, não o tempo fino. Nessa execução, a mudança da onça não tocou o urso nem o cleave: o atlas do urso é o mesmo, byte a byte. Uma repetição para ter um traço limpo foi interrompida pelo host no meio do combate, sem mensagem de erro do roteiro.

O cleave é medido no relógio dos tweens porque o `TweenManager` do Phaser avança por `Date.now()` (com `maxLag`/`lagSkip`), e não pelo delta limitado do laço. Com o host carregado (cerca de 1,7 quadro por segundo), o corte chegava entre 33 e 100 ms de combate depois do impacto, contra cerca de 175 ms esperados. No relógio dos tweens, o intervalo bate. Esse descompasso é do motor e já existe na `main`, porque o corte é o mesmo do Fandral e esta tarefa não o alterou. A 60 quadros por segundo os dois relógios coincidem.

Na execução atual (depois da integração com a `main`), todos os 39 intervalos do atlas e os 40 do LPC ficaram dentro da tolerância. O cleave caiu a 264 ms do impacto em todos os golpes, nos dois visuais.

**Física na troca.** Depois de cada `shapeshift` e `returnToHuman`, o roteiro lê o corpo duas vezes:

- **`*:step`, dentro do primeiro passo de física** (evento `worldstep`): já depois da integração e da separação dos colliders desse passo, mas antes de o sprite acompanhar o corpo. Um quadro a 2× pode ter mais de um passo (`stepsLastFrame` fica no relatório), por isso esta leitura não espera o fim do quadro. O roteiro confere o ponto de partida do passo, o `prevFrame` que o Arcade copiou do sprite, e não a posição final. Assim o deslocamento ainda não aplicado ao sprite não conta. O corpo tem de ter começado o passo com o tamanho do quadro na escala nova (96 px no urso a 1,5×) e centrado nele.
- **`*:sync`, depois do pós-update do mundo:** verificação separada de que o sprite seguiu o corpo e continua centrado nele.

Tamanho, deslocamento e escala no ataque, no início do primeiro passo e depois da sincronização, por forma, são idênticos entre atlas e LPC.

Na execução registrada, nos dois visuais:

- o urso começou o primeiro passo com 96 px, centrado no quadro;
- a onça e as voltas à humana começaram com 64 px, também centradas;
- no passo da onça, o corpo já tinha andado cerca de 1 px na horizontal e 3 px na vertical, e o sprite só acompanhou na sincronização.

Nesses quadros houve um passo por quadro (`stepsLastFrame` = 1), porque o Phaser limita o delta quando o laço está lento. A leitura dentro do passo continua valendo quando o quadro tem vários passos.

As páginas e definições de animação das três formas são compartilhadas entre as cópias.

**Espera do combate.** A espera conta tempo de combate, não tempo real. Com o host carregado, o laço headless chegou a 1,7 quadro por segundo. Como o Phaser limita o delta de cada quadro, os 10 s simulados levavam vários minutos. Nas rodadas anteriores, esses casos esgotavam a espera fixa de 180 s, com o temporizador correto mas lento: o diagnóstico mostrou `elapsed` igual ao relógio de combate e `actualFps` perto de 1,7. Agora o roteiro só falha se o relógio de combate parar por 60 s ou se a luta passar do tempo da transformação sem os eventos esperados. A captura do combate usa o `renderer.snapshot` do próprio Phaser.

No Vitest, o stub de Phaser não tem relógio de animação: o teste de formas emite os eventos de animação à mão. Ele cobre o escopo do impacto e o disparo único do callback; o quadro real e as posições ficam com o roteiro do Chromium acima.

O interruptor `helyna (LPC)` no menu de debug foi acionado nos dois sentidos. As chaves `progress`, `characters`, `bench`, `store` e `runjournal` permaneceram idênticas após cada recarga.

## Carga e memória

Valores de [`gri-36/inventory.json`](../gri-36/inventory.json). Download é o tamanho dos arquivos (PNG legado ou PNG + JSON); memória é a página decodificada RGBA, incluindo áreas vazias.

| Textura | Download LPC → atlas | RGBA LPC → atlas | Quadros tocados → atlas (únicos) |
| --- | ---: | ---: | ---: |
| Helyna | 262.710 → 243.774 B | 11.232 → 681,4 KiB | 100 → 136 (112) |
| Urso | 224.053 → 176.223 B | 11.232 → 478,1 KiB | 100 → 136 (92) |
| Onça | 220.178 → 222.601 B | 11.232 → 662,5 KiB | 100 → 136 (92) |

As páginas RGBA caem de 32,9 MiB para 1,78 MiB, cerca de 95% a menos.

**Orçamento: exceção registrada.** O orçamento da GRI-36 é de cerca de 300 KB de PNG + JSON *por criatura*. A Helyna é uma criatura só, e o visual dela (`ShapeshiftCreatureVisualDefinition`) carrega as três páginas juntas no preload, mesmo quando ela fica humana a luta inteira. O total da Helyna é **642.598 bytes, mais que o dobro do orçamento**. Cada página, sozinha, fica abaixo de 300 KB, mas esse não é o critério, e a entrega não está dentro do orçamento. A exceção se justifica pelos ganhos medidos contra o visual que ela substitui:

- **Download menor que o atual.** O LPC também carregava as três folhas sempre, `helyna.png` pelo registro e `druid_bear.png` e `druid_cat.png` fixas no `Preloader`. Eram 706.941 bytes, e o atlas baixa 64.343 bytes a menos (−9%). A Helyna já passava do orçamento antes da migração.
- **Memória de textura 18× menor.** As páginas decodificadas caem de 34.504.704 para 1.865.708 bytes. É o custo que pesa durante a partida.
- **Sem carga sob demanda.** Carregar uma forma só quando ela aparece exigiria um loader no meio do combate, e a troca de forma tem de mostrar um quadro válido no mesmo passo de física, como confere o roteiro de combate. Isso mudaria o contrato do preload de todas as criaturas e fica fora desta tarefa.
- **Corte de arte custaria a forma pedida.** Para caber em 300 KB, as três páginas teriam de perder mais da metade do peso, cortando quadros únicos das três formas. Isso iria contra o pedido do dono do produto, de duas formas animais completas, com a onça maior.

Se a exceção não for aceita, o caminho é uma tarefa própria de carga sob demanda das formas, que serve a qualquer criatura com mais de uma textura. A medição de desempenho em GPU desktop do critério 7 da GRI-36 permanece aberta; as capturas usaram Chromium headless com SwiftShader.

O relatório de rede confirma um PNG por forma e as leituras do JSON pelo loader do atlas e pelo cache de animações. No modo LPC, a cena carrega apenas os três PNGs originais. Os tempos do relatório são de uma execução local e não representam um benchmark.

## Reprodução

1. `pnpm atlas:creatures --check` valida os artefatos e `pnpm test` valida metadados, carregamento, combate com ambos os visuais e impacto por textura. Ao omitir o JSON da onça no cache de teste, o teste de combate falhou explicitamente; restaurar a entrega fez o caso passar.
2. [`run-in-docker.sh`](run-in-docker.sh.txt) executa [`helyna-check.mjs`](helyna-check.mjs.txt) com Chromium pela imagem Playwright. Os argumentos de montagem estão no cabeçalho do script. `GF_ONLY=combat` repete somente o combate e a reversão.
3. Sem a entrada da Helyna em `RIG_ATLAS_MIGRATIONS` (reversão definitiva), `HelynaWithoutMigration.test.ts` prova que o registro carrega, que o retrato volta ao legado e que as duas transformações usam as folhas LPC.
4. Para revisar arte fora do jogo, `pnpm atlas:creatures --check --sheet /tmp/opencode/helyna` gera as folhas a 1× e 4× e a comparação dos avatares.
