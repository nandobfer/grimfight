# GRI-137 · Steel Tempest

À esquerda, `ef95db67` (Graphics); à direita, o atlas. Recortes do Chromium em escala real, com um quadro capturado a cada três passos de 1/60 s.

| Captura | O que observar |
| --- | --- |
| [Canvas · Econômico](canvas.webp) | Direita, esquerda com diagnóstico magenta, vertical, diagonais ascendente e descendente, combate misto. |
| [WebGL · Normal e Alto](webgl.webp) | Mesma sequência no Templo Celestial. No final, dois tornados, magia de Megumin e Wind Razor de Chichi; morte do primeiro Iago e aceleração durante o voo. |
| [Emenda em câmera lenta](loop.webp) | Primeira passagem do quadro final ao inicial durante o avanço. |
| [Isolado](isolated.webp) · [1×](iago-whirlwind-1.png) · [4×](iago-whirlwind-4.png) | Lâminas, crista, espirais e base. O WebP isolado arredonda a duração para milissegundos. |

Na inspeção em escala real, o topo aberto e a base estreita se distinguem mesmo em Canvas. A crista mantém a orientação vertical nas diagonais. A luz da explosão e os números de dano encobrem parte das lâminas por alguns quadros no encontro misto; o contorno escuro permite separar os dois funis.

## Medições

`combat-check.mjs` congela a movimentação autônoma, fixa as sementes e força a face máxima no navegador de captura. A substituição de `Between` com máximo 20 também fixa a deriva horizontal dos números de dano nas duas versões. Cada ataque passa por `landAttack`. Os testes unitários cobrem as demais faces. O quarto inimigo está a 27 px na perpendicular; o círculo magenta mostra o raio de 26 px. Nas cinco passagens simples, apenas os três inimigos em linha recebem dano. Na última, o segundo tornado visa o quarto inimigo.

| Por revisão | Amostras | Between (d20) | Eventos de dano | Acertos de Steel Tempest | Vida perdida pelo tornado, somada | Descartes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Canvas](canvas.json) | 306 | 103 (7) | 32 | 20 | 2.254,074 | 7 |
| [WebGL](webgl.json) | 306 | 103 (7) | 32 | 20 | 2.318,134 | 7 |

A comparação é entre revisões no mesmo renderizador. O comparador exige igualdade exata de `flight` (passo, id, x, y, distância), `rolls` (passo, mínimo, máximo, resultado), `events` (passo, índice da vítima, habilidade, tipo, dano, crítico, retorno, perda de vida) e `ends` (passo, id). `clips` registra passo, quadro e presença de luz. `requests` registra os caminhos do PNG e JSON, uma solicitação por arquivo. O teste de pré-carga repete a chamada com a textura residente e exige zero cargas adicionais.

O inventário passou de 36.781.756 para 37.368.732 bytes RGBA (35,08 → 35,64 MiB, acima da referência histórica de 30 MiB). A nova página de 332 × 442 ocupa 586.976 bytes RGBA, 217.272 de PNG e 5.077 de JSON. A parametrização das lâminas passou em `pnpm atlas:fx --check` antes de adicionar o tornado. A regeneração completa preservou todos os PNG e JSON anteriores. Nenhuma remoção: o desenho procedural não possuía textura; a busca pelas chaves e arquivos `wind`/`windFx.png` e `wind2`/`windFx2.png` identificou os consumidores `SoothingMist` e `WindProjectileFx`. O `Preloader` mantém essas folhas.

Os caminhos de Destiny, crítico, ângulo, dano e chance em `Iago`, `Character` e `IagoDice`, a amostragem em `damageEnemies`, `calculateDamage`, `takeDamage` e `onHitFx` foram preservados. Nove mutações temporárias em memória foram detectadas: repetição de vítima, exclusão da borda, delta bruto, término na repetição, sorteio visual, cancelamento na morte, luz retida, pré-carga duplicada e deslocamento da origem.

## Reprodução

Para avaliação manual, inicie uma masmorra, posicione Iago na linha dos inimigos e observe os ataques que disparam Steel Tempest em cada preset. Durante o voo, mude a velocidade e o preset; confira a continuidade e o descarte ao terminar a rodada. As rolagens são naturais no jogo.

Para automatizar, use o roteiro desta pasta nas duas revisões. Sirva primeiro a base em outro worktree e depois esta versão, com `pnpm dev-nolog --port 17737 --strictPort` em cada uma, encerrando o servidor anterior. Execute os comandos de captura a partir da raiz da versão nova, alterando `label` para `after` na segunda execução. Use um diretório temporário exclusivo.

```bash
out=/tmp/opencode/gri137pw
mkdir -p "$out"
pnpm --dir "$out" add playwright@1.65.1
label=before
for mode in canvas webgl; do
  docker run --rm -i --network host -v "$out:/out" -w /out mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - "$label" "$mode" < docs/evidence/gri-137/combat-check.mjs
done
```

Após as quatro capturas, `pnpm exec node docs/evidence/gri-137/preview-check.mjs /tmp/opencode/gri137pw` compara as revisões e gera os WebP e os relatórios. As folhas vêm de `pnpm atlas:fx --only iago-whirlwind --sheet /tmp/opencode/grimfight-gri-137`.
