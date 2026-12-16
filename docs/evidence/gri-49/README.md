# GRI-49 — Laherce no atlas do rig 2D

## Prévia e arte

| Rota | Escala real | Quadro de impacto (2x) |
| --- | --- | --- |
| `/preview/creature-laherce` | [1x](preview-laherce-1x.webp) | [Impacto](preview-laherce-impact.webp) |
| `/preview/creature-pilotos` | [1x](preview-pilotos-1x.webp) | [Impacto](preview-pilotos-impact.webp) |

O [teste de navegador](preview-check.json) percorreu as cinco ações nas quatro direções: 16 animações LPC, 20 do atlas e 80 na prévia dos quatro pilotos. Pausou, avançou quadros e alinhou as animações no início e no impacto. As duas versões dos dois tiros marcaram `9/13`; no LPC, `casting` aparece como “sem animação”.

O rig mantém o verde vivo do cabelo preso no alto, a roupa verde escura, as botas, a aljava e o arco claro. O tiro mirado prepara e sustenta a puxada antes da soltura; o segundo baixa a postura, inclina o arco e recua no acompanhamento. Nas vistas laterais aparece a flecha encaixada na corda; de frente e de costas ela fica encurtada pela perspectiva. O clarão marca a soltura nas quatro direções. A arte do corpo e do equipamento fica sobre o pivô dos pés; a sombra é desenhada à parte. A folha LPC fica alguns pixels mais baixa no mesmo quadro, como no Zombie.

O [portrait comparado](laherce-portrait-sizes.png) mostra o LPC acima e o rig abaixo, a 64, 48, 35, 30 e 20 px e no recorte circular. O novo WebP transparente de 64×64 com contorno sai da primeira pose `idle` na vista `front` pelo exportador da GRI-87.

## Combate e reversão

- [Combate](battle-pilots.webp) e [medições](battle-check.json): duas Laherce com Dranho, Iago e Fandral contra Zombie, Skeleton e Slime. A textura da Laherce começa em `idle_down_0`, com quadro e corpo de 64×64 sem deslocamento, origem `(0,5; 0,75)` e profundidade correspondente à linha da arena. Cópias extras preservaram uma textura e 20 definições de animação para a Laherce.
- Com velocidade de ataque 1, os dois tiros duraram 1.000 ms e chamaram `landAttack` uma vez, a 617 ms, no quadro 9 de 13. Durante `fighting`, o Volley lançou todas as dez flechas na posição da Laherce. O teste de regressão também dispara o Volley com o LPC e com o atlas.
- [Dados da reversão](reversal-check.json): o menu de debug recarregou a página com a [folha LPC](reversal-legacy.webp) e depois voltou ao [atlas](reversal-atlas.webp). As chaves da run e a composição reidratada foram preservadas nas duas recargas. As versões [atlas](history-atlas.webp), [LPC](history-legacy.webp) e [atlas restaurado](history-restored.webp) também foram conferidas no avatar circular de 48 px do histórico.
- O teste de remoção da entrada em `RIG_ATLAS_MIGRATIONS` confirma o retorno do sprite e do portrait legados sem reverter Dranho ou Iago. Como prova de regressão do carregamento, trocar temporariamente o caminho do JSON no duplo de cache fez o teste da Laherce falhar com `ENOENT`; o teste passou ao restaurar o caminho.

## Inventário e carregamento

| Métrica | LPC | Atlas |
| --- | ---: | ---: |
| Página de textura | 832×3968 | 461×521 |
| Memória RGBA estimada | 12.896 KiB | 938,2 KiB |
| Download (PNG e, para o atlas, JSON) | 351.158 bytes | 303.459 bytes (296,3 KiB) |
| Quadros | 96 usados | 184 reproduzidos, 124 únicos |
| Mediana de carga fria, 3 amostras | 1.299,9 ms | 1.890,5 ms |

O [inventário gerado](../gri-36/inventory.json) conta a linha de tiro LPC apenas uma vez, pois é compartilhada pelos dois ataques. O atlas usa 92,7% menos memória RGBA e 13,6% menos bytes de download. A medição de [carga](load-check.json) usa o `preload` real de cada visual com cache contornado e inclui download e processamento. Neste ambiente, Chromium headless com SwiftShader e Vite local, o atlas levou mais tempo para ficar pronto. O critério 7 da GRI-36, medir o custo em um desktop com GPU, segue aberto.

## Reprodução

Instale as dependências da worktree com `pnpm install --frozen-lockfile`. Monte em `/pw` um diretório que contenha `node_modules/playwright` na versão `1.65.1`, e em `/out` um diretório para os resultados:

```sh
docker run --rm --ipc=host \
  -v "$PWD:/work" -v "$PLAYWRIGHT_DIR:/pw" -v "$EVIDENCE_DIR:/out" \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-49/run-in-docker.sh
```

O runner reaproveita `../gri-36/pilots-check.mjs`. Passe `-e GF_ONLY=preview`, `load`, `battle` ou `cost` (reversão, neste modo) ao `docker run` para selecionar uma seção; `-e GF_LOAD_RUNS=3` repete a amostragem registrada aqui. As capturas do navegador são gravadas em PNG e foram convertidas para WebP nesta pasta. `pnpm atlas:creatures --sheet /tmp/opencode/laherce` também produz as folhas de contato e a comparação de portraits.
