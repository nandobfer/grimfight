# GRI-48 — Maximus: atlas 2D e retrato

Maximus usa o atlas por padrão. O menu de debug permite voltar à folha LPC e ao retrato antigo e restaurar o rig na mesma partida. Os assets legados continuam nos caminhos originais. Remover só a entrada de `RIG_ATLAS_MIGRATIONS` também reverte de vez: o registro cai na folha LPC e no retrato antigo, coberto por teste.

## Prévia e combate

- [Comparação a 1x](preview-1x.webp), [impactos a 2x](preview-impact-2x.webp), [Maximus entre os pilotos](preview-pilotos.webp). São 20 animações do atlas e 16 da folha LPC: a prévia mostra «sem animação» nas quatro direções de casting do legado. O script pausa, realinha, avança um quadro e verifica os dois impactos nas quatro direções.
- [Combate com dois Maximus, Dranho, Iago, Zombie e unidades legadas](battle.webp). O Maximus começa em `idle_down_0`, textura `maximus`, origem `(0.5, 0.75)` e corpo `64×64` sem deslocamento. As cópias compartilham uma textura e 20 animações. Cada ataque acerta uma vez no quadro de impacto. Raise Shield dispara pelo fluxo normal: a luta avança quadro a quadro, com regeneração e acertos, até a barra de mana encher. A mana lida no início de `startCastingAbility`, antes do reset, é igual à mana máxima. No quadro em que isso acontece, o Maximus ganha escudo, a mana volta a zero e um `MagicShieldFx` surge na posição dele. Um teste confirma que um ganho que deixa a barra logo abaixo do máximo não gera escudo nem efeito.
- [Volta ao LPC](reversal-legacy.webp) e [retorno ao atlas](reversal-restored.webp): a reversão usa a interface do menu de debug e o botão Continuar. `progress`, `characters`, `bench`, `store` e `runjournal` mantêm os mesmos valores nas duas trocas, e o Maximus volta com o mesmo DTO.

## Leitura visual

O elmo fechado com fenda, as placas de aço, a espada curta e o escudo marfim com verso de madeira foram conferidos nas folhas de contato a 1x e 4x. O idle usa espada e escudo; a caminhada tem passada curta e guarda firme. Os golpes têm dois ticks de antecipação, transferência de peso e acompanhamento após o impacto: a estocada marca a ponta da espada e o corte mantém o arco branco. As solas permanecem na linha do chão em todas as vistas: quando a pélvis desce ou a base se abre nos ataques, as coxas recuperam a altura, e um teste confere pela cinemática que nenhum tornozelo desce abaixo do repouso; `right` espelha `left`, com o escudo em primeiro plano nos dois lados. O brilho de casting é parte da prévia do atlas; o efeito de Raise Shield na arena é o `MagicShieldFx` existente.

O [retrato nas cinco escalas](maximus-portrait-sizes.png) mostra LPC em cima e rig embaixo, a 64, 48, 35, 30 e 20 px, além do recorte circular. O retrato usa a primeira pose do idle (`idle_0`) na vista frontal, sem pose própria; o recorte do skin enquadra elmo, ombros e escudo e mantém os cantos transparentes. No histórico de partidas, o avatar circular de 48 px mostra [o retrato do rig](history-atlas.webp) e [o retrato legado após a reversão](history-legacy.webp).

## Inventário

| Visual | Página RGBA | Memória teórica da textura | Quadros reproduzidos | Tamanho dos arquivos |
| --- | ---: | ---: | ---: | ---: |
| LPC | 832×3456 | 11.232 KiB | 100 | 265.965 B (PNG) |
| Atlas | 716×253 | 707,6 KiB | 136 (96 únicos) | 246.071 B (PNG 198.431 B + JSON 47.640 B) |

O atlas usa 6,3% da memória RGBA teórica da folha LPC e fica abaixo do orçamento de 300 kB. O retrato é um arquivo separado. O [inventário gerado](../gri-36/inventory.json) registra as dimensões e os bytes. No [relatório do navegador](maximus-check.json), a mediana de sete carregamentos com cache busting foi de 722 ms para o LPC e 825 ms para o atlas, do início da carga até a conclusão do loader do Phaser. Entre execuções, essas medianas variaram de 0,7 s a 3,1 s e a ordem entre LPC e atlas se inverteu: neste ambiente, a diferença de tempo de carga está dentro do ruído. As amostras são de Vite local com Chromium headless e SwiftShader; não medem custo de GPU em desktop. O critério 7 da GRI-36 permanece em aberto.

## Reprodução

Com `pnpm install --frozen-lockfile` executado no checkout e `playwright@1.65.1` instalado no diretório montado em `/pw`:

```sh
docker run --rm --ipc=host \
  -v "$PWD":/work -v /tmp/opencode/pw:/pw -v /tmp/opencode/gri48-browser:/out \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-48/run-in-docker.sh
pnpm atlas:creatures --check --sheet /tmp/opencode/maximus
pnpm test
```

Na prova por mutação, apontar apenas `texturePath` do Maximus em `rigAtlasPaths` para `maximus.png` derrubou tanto o teste de proteção da folha LPC quanto o da fábrica, que compara a imagem carregada com `meta.image`. Após restaurar o caminho, os testes da suíte voltaram a passar.
