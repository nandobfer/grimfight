# GRI-56 — Helyna no atlas do rig 2D

Helyna humana mantém o cabelo verde comprido, a túnica marrom, a faixa de folhas e a magia nas mãos. Urso e onça usam o novo rig quadrúpede com silhuetas, passada e golpes próprios.

**Identidade das formas animais (decisão D1 do plano aprovado):** a preservação da identidade do LPC vale só para a forma humana. O dono do produto decidiu, no planejamento, que o urso e o gato deixam de ser os bípedes do LPC (homem-javali marrom e felino cinza com adorno rosa) e passam a ser animais quadrúpedes: um urso e uma onça, porque Helyna é uma druida metamorfa. A mudança de silhueta, postura, paleta e adornos nas comparações com o LPC é intencional e aprovada; o colar de folhas verde liga as duas formas à druida. O urso mantém a escala de 1,5× em jogo; em torno da origem `(0,5; 0,75)`, a linha visual dos pés desce cerca de quatro pixels, como no LPC.

## Prévia e retrato

| Visual | Escala real | Impacto (1×) | Revisão a 2× | Antecipação · impacto · acompanhamento (2×) |
| --- | --- | --- | --- | --- |
| Helyna | [1×](preview-helyna-1x.webp) | [impacto](preview-helyna-impact.webp) | [2×](preview-helyna-2x.webp) | [antes](preview-helyna-2x-anticipation.webp) · [impacto](preview-helyna-2x-impact.webp) · [depois](preview-helyna-2x-follow.webp) |
| Urso | [1×](preview-druid_bear-1x.webp) | [impacto](preview-druid_bear-impact.webp) | [2×](preview-druid_bear-2x.webp) | [antes](preview-druid_bear-2x-anticipation.webp) · [impacto](preview-druid_bear-2x-impact.webp) · [depois](preview-druid_bear-2x-follow.webp) |
| Onça | [1×](preview-druid_cat-1x.webp) | [impacto](preview-druid_cat-impact.webp) | [2×](preview-druid_cat-2x.webp) | [antes](preview-druid_cat-2x-anticipation.webp) · [impacto](preview-druid_cat-2x-impact.webp) · [depois](preview-druid_cat-2x-follow.webp) |
| Seis atlas | [1×](preview-pilotos-1x.webp) | [impacto](preview-pilotos-impact.webp) | — | — |

O PNG LPC compara quatro ações; as quatro células de casting exibem “sem animação”. Nas três comparações, o ataque longo chega ao quadro 5 de 8 e o curto ao quadro 5 de 6. As folhas nos animais fazem a ligação visual com a druida. As folhas e o retrato vêm das mesmas partes usadas nos atlas.

Revisão a 2×: a prévia pausa o `attacking1` (atlas e LPC, quatro direções) no quadro anterior ao impacto, no impacto e no seguinte, e o roteiro confere que os oito sprites estão parados exatamente nesse quadro antes de cada captura. Nas capturas: a Helyna junta a luz verde nas mãos antes e solta no impacto; o urso arma a pata erguida e a desce no impacto; a onça arma a garra e o golpe aparece no impacto. Em todos, o quadro seguinte mostra a recuperação. A revisão da arte em monitor desktop, fora do Chromium headless, fica com quem revisa a entrega.

[Retrato LPC × retrato do rig](portrait-sizes.webp): legado na primeira linha, novo na segunda; 64, 48, 35, 30 e 20 px, mais o avatar circular de 48 px. A arte nova é a primeira pose de idle, vista de frente, recortada pelo exportador de portraits.

## Combate e reversão

[Combate com atlas](battle-atlas.webp) · [Combate com LPC](battle-legacy.webp) · [Relatório do Chromium](helyna-check.json).

O cenário junta as três Helynas (humana na retaguarda, a do urso na frente, a da onça no meio) com Iago e Zombie (atlas) e Arthas e Fandral (legados), com Druid ativo. O combate corre pelo laço normal do jogo, com física, relógio de combate, eventos de animação e o temporizador da transformação. O roteiro só dá mana cheia no início, para que as três lancem a habilidade, e deixa o Zombie sem dano e com vida alta, para a luta durar mais que a transformação. Nenhum ataque, habilidade ou FX é chamado à mão; o roteiro só envolve `landAttack`, `hitBearCleave`, `drawRakeBite`, `shapeshift` e `returnToHuman` para registrar o que o jogo fez.

O relatório confere, nos dois visuais:

- todo ataque cai exatamente no quadro de impacto da animação que a textura atual está tocando (`helyna-*`, `druid_bear-*` ou `druid_cat-*`);
- a flecha nasce na posição da Helyna humana, no quadro de impacto;
- o cleave do urso e a mordida do Rake da onça acontecem pelo fluxo real;
- depois do passo da física, o corpo Arcade fica centrado no quadro desenhado, inclusive no urso a 1,5×. O tamanho e o deslocamento do corpo, por forma, são idênticos entre atlas e LPC;
- a troca de forma acontece em `fighting`, já com um quadro válido do atlas;
- a volta à humana vem do temporizador, ainda em `fighting`, e recupera textura e escala.

As páginas e definições de animação das três formas são compartilhadas entre as cópias.

Nesta rodada, duas execuções do roteiro de combate esgotaram a espera de 180 s sem a volta pelo temporizador. Nas duas, o combate seguia e os ataques caíam no quadro de impacto. Elas rodaram enquanto o worktree era editado, com a suíte completa do Vitest em paralelo, e a causa não foi confirmada. Em seguida, três execuções sem outra carga passaram: uma completa e duas só de combate. Se a espera esgotar, o roteiro grava o estado do temporizador de cada Helyna (`delay`, `elapsed`, `paused`, `progress`) para investigar.

No Vitest, o stub de Phaser não tem relógio de animação: o teste de formas emite os eventos de animação à mão. Ele cobre o escopo do impacto e o disparo único do callback; o quadro real e as posições ficam com o roteiro do Chromium acima.

O interruptor `helyna (LPC)` no menu de debug foi acionado nos dois sentidos. As chaves `progress`, `characters`, `bench`, `store` e `runjournal` permaneceram idênticas após cada recarga.

## Carga e memória

Valores de [`gri-36/inventory.json`](../gri-36/inventory.json). Download é o tamanho dos arquivos (PNG legado ou PNG + JSON); memória é a página decodificada RGBA, incluindo áreas vazias.

| Textura | Download LPC → atlas | RGBA LPC → atlas | Quadros tocados → atlas (únicos) |
| --- | ---: | ---: | ---: |
| Helyna | 262.710 → 243.774 B | 11.232 → 681,4 KiB | 100 → 136 (112) |
| Urso | 224.053 → 176.223 B | 11.232 → 478,1 KiB | 100 → 136 (92) |
| Onça | 220.178 → 181.136 B | 11.232 → 492,6 KiB | 100 → 136 (92) |

Os três atlas somam 601.133 bytes, ante 706.941 bytes dos LPC. As páginas caem de 32,9 MiB para 1,61 MiB (cerca de 95% a menos). Cada atlas fica abaixo de 300 KB. A medição de desempenho em GPU desktop do critério 7 da GRI-36 permanece aberta; as capturas usaram Chromium headless com SwiftShader.

O relatório de rede confirma um PNG por forma e as leituras do JSON pelo loader do atlas e pelo cache de animações. No modo LPC, a cena carrega apenas os três PNGs originais. Os tempos do relatório são de uma execução local e não representam um benchmark.

## Reprodução

1. `pnpm atlas:creatures --check` valida os artefatos e `pnpm test` valida metadados, carregamento, combate com ambos os visuais e impacto por textura. Ao omitir o JSON da onça no cache de teste, o teste de combate falhou explicitamente; restaurar a entrega fez o caso passar.
2. [`run-in-docker.sh`](run-in-docker.sh) executa [`helyna-check.mjs`](helyna-check.mjs) com Chromium pela imagem Playwright. Os argumentos de montagem estão no cabeçalho do script. `GF_ONLY=combat` repete somente o combate e a reversão.
3. Sem a entrada da Helyna em `RIG_ATLAS_MIGRATIONS` (reversão definitiva), `HelynaWithoutMigration.test.ts` prova que o registro carrega, que o retrato volta ao legado e que as duas transformações usam as folhas LPC.
4. Para revisar arte fora do jogo, `pnpm atlas:creatures --check --sheet /tmp/opencode/helyna` gera as folhas a 1× e 4× e a comparação dos avatares.
