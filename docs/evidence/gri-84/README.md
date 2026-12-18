# GRI-84 — Sorita

[Comparação 1x](preview-sorita-1x.webp) · [Impactos 2x](preview-sorita-impact.webp) · [Folha completa](contact-sheet-2x.webp) · [Portrait](portrait-sizes.webp) · [Resultados do Chromium](sorita-check.json)

## Arte e movimento

`assets-src/creatures/sorita/` usa o humanoide proporcional com ombros estreitos e pescoço visível. O cabelo prateado curto, couro rosa e bordô, acabamentos dourados e adaga vêm da identidade do SVG. As peças novas articulam cotovelo, pulso e pernas. A adaga fica presa à mão direita da tela de frente e costas e à mão próxima no perfil. A direita espelha a esquerda. O par de dados flutua no repouso e na caminhada. Nos golpes dá lugar ao arco e à explosão; na conjuração, à runa, ao seis e às faíscas. Esse seis é só arte de pose: o resultado é desenhado por `SoritaDiceFx`.

| Ação | Quadros SVG → rig, por direção | Impacto, contado de 1 |
| --- | --- | --- |
| Repouso | 2 → 2 | — |
| Caminhada | 9 → 9 | — |
| Corte amplo | 8 → 8 | 5 → 5 |
| Golpe curto | 6 → 6 | 4 → 4 |
| Loaded Dice | 7 → 7 | dano imediato |

Pés em (32,56), quadro lógico 64×64. [Repouso 4x](idle-4x.webp) e [portrait 4x](portrait-rig-4x.webp): `idle_0` frontal, recorte de 24 px em (20,10), WebP transparente de 64×64. `portrait-sizes.webp` compara o legado em cima e o rig embaixo, incluindo o círculo e a redução até 20 px.

## Verificações

- `/preview/creature-sorita`: 20 animações por visual, pausa, alinhamento, avanço, retrocesso e 16 impactos. A captura de `/preview/creature-pilotos` registra 40 atlas, 800 animações e 320 impactos, antes da integração de Nala e Maricuri. As capturas coletivas publicadas são quatro faixas da grade, uma por direção, mantendo as criaturas vizinhas para comparar escala. O JSON registra cobertura da grade capturada e coordenadas das 20 células de Sorita. Com a integração, o inventário passa a 42 atlas; o manifesto associa Nala, Maricuri e Sorita aos respectivos SVGs e atlas.
- Combate misto: origem (0,5; 0,75), corpo 64×64 sem deslocamento, profundidade por linha, uma textura e 20 animações mesmo ao repetir Sorita. Na arena, `landAttack` executa o golpe real. A vida do alvo permanece constante antes do impacto, cai no quadro 5 ou 4 conforme a variante e permanece no novo valor até a conclusão, em ambos os visuais.
- `battle.{legacy,atlas}.shots`: passos de 1/60 s no Phaser. Em `idle`, a vida fica em 150 e os sete quadros aparecem nos passos 0, 5, 9, 13, 18, 22 e 26 (500 ms a 14 fps). Em `fighting`, contra um único esqueleto ativo, o dano ocorre antes de avançar o relógio e Sorita volta para `walking` no passo seguinte (17 ms).
- [SVG](loaded-dice-legacy.webp): vida 150 → 123,31, texto 27. [Atlas](loaded-dice-atlas.webp): vida 150 → 116,35, texto 34. As rolagens foram independentes. O probe confere o valor arredondado sobre o alvo e compara o mesmo quadro com e sem cada elemento: o texto alterou 599 e 595 pixels, respectivamente. Só o desenho do dado, sem contar o número ao lado, alterou 675 e 606 pixels na região sorteada. O Vitest compara variantes, rolagens e loot com semente fixa.
- Reversão: menu de debug → aplicar e recarregar → histórico → Continuar, nos dois sentidos. `reversal.historyAvatar` registra o atributo, URL efetiva, tamanho natural e exibido e SHA-256 do `<img>`. A prova sem entrada no catálogo usa o módulo isolado de `SoritaMigrationRemoval.test.ts`.
- Mutações em cópia temporária: encurtar `casting`, antecipar o impacto do corte, ocultar a adaga em repouso, fixar a variante sem `weightedPick` e exigir a migração no registro fizeram falhar os respectivos testes (incluindo falha de inicialização sem a entrada). O worktree contém as versões sem mutação.

## Custos

| Medida | SVG | Rig |
| --- | ---: | ---: |
| Arquivos, bytes | 40.306 | 263.772 (212.142 PNG + 51.630 JSON) |
| Página | 576×1280 | 765×312 |
| RGBA, KiB | 2.880 | 932,3 |
| Quadros reproduzidos | 128 | 128 (100 únicos) |
| Carga mediana local, 7 amostras, ms | 2.399,8 | 1.638,1 |
| Quadros consecutivos em combate, 220 s | 284 | 176 |
| Passo mediano / p95, ms | 3,4 / 61,1 | 4,5 / 71 |
| Intervalo mediano entre quadros, ms | 699 | 1.169,7 |

Com seis Soritas contra três esqueletos, o atlas foi mais lento nesta amostra por software. O intervalo inclui espera pela renderização; os dois visuais ficaram longe de 60 FPS neste ambiente. A medição não permite concluir o custo em GPU dedicada.

O download aumenta, mas fica abaixo de 300 KB e a textura ocupa 67,6% menos memória. As cargas incluem processamento pelo loader do jogo, com URLs distintas, no host compartilhado sob carga. O Chromium headless usou Canvas para prévias e combate controlado e WebGL via SwiftShader para carga e custo. O critério 7 da GRI-36 segue pendente de GPU desktop real. A primeira captura WebGL da batalha excedeu o timeout após a medição de carga; a seção de batalha foi refeita em Canvas.

## Reprodução

Na raiz, use `pnpm atlas:creatures --only sorita --sheet /tmp/opencode/sorita` para as folhas, `pnpm atlas:creatures` para o inventário, `pnpm atlas:creatures --check` para comparar pixels e metadados e `pnpm test` para a suíte. Para o navegador, prepare um diretório externo `PW` com Playwright 1.65.1 instalado via pnpm e quatro diretórios vazios em `OUT` (caminhos absolutos). Execute para cada `SECTION` em `preview`, `load`, `battle`, `cost`:

```sh
docker run --rm --ipc=host -e GF_ONLY="$SECTION" -e GF_COST_SECONDS=220 \
  -v "$PWD:/work" -v "$PW:/pw" -v "$OUT/$SECTION:/out" \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-84/run-in-docker.sh
```

```sh
D=docs/evidence/gri-84
pnpm exec node "$D/stitch-captures.mjs" "$OUT/preview" "$D"
pnpm exec node "$D/publish.mjs" "$OUT/preview" "$OUT/load" "$OUT/battle" "$OUT/cost"
```
