# GRI-86 — Slime

O atlas vale a pena pela redução de **65% dos pixels RGBA** e pela troca de 128 texturas por uma. O custo é o download de 257.967 bytes e um carregamento local mais lento. O atlas é o padrão; a escolha procedural continua disponível no debug.

## Comparação visual

- [Prévia 1x](preview-slime-1x.webp), [impactos 2x](preview-slime-impact.webp), [comparação do casting](preview-slime-casting.webp) e [catálogo coletivo](preview-pilotos.webp). Em `/preview/creature-slime` há 40 sprites, um par para cada ação e direção. Em `/preview/creature-pilotos` há 20 do Slime, uma coluna. O script alinha o início, avança, retrocede e confere os 16 impactos pausados.
- [Repouso 4x](idle-4x.webp) e [derretimento completo 2x](casting-2x.webp): linhas de costas, esquerda, frente e direita. Na revisão, os olhos escuros acompanham o perfil e desaparecem de costas. A crista recua, a base alarga e os olhos submergem enquanto as gotas sobem. O pseudópode se estende no primeiro golpe; a segunda pancada espalha o corpo. Aprovação estética final a cargo do responsável pela tarefa.
- [Combate com atlas](combat-atlas.webp), [procedural](combat-legacy.webp), [chefe](slime-boss.webp), crescimento [novo](slime-growth.webp) e [anterior](legacy-growth.webp), divisão [nova](slime-split.webp) e [anterior](legacy-split.webp). A imagem transitória do volume crescido fica na linha dos pés anterior à divisão. Como crescimento e divisão ocorrem no mesmo tick, o efeito tem origem nos pés e não precisa mudar a origem ou o offset físico das metades.
- [Reversão pelo debug](debug-reversal.webp): em preparação, marcar `slime (PROCEDURAL)`, aplicar, recarregar e continuar. `before` e `after` conferem andar, ouro, vidas e identificadores da equipe e da loja. O teste de boot também retira a migração em módulo isolado e verifica a geração procedural e os demais monstros.

| Ação | Quadros por direção em ambos | FPS de referência | Impacto (base 1) |
| --- | ---: | ---: | ---: |
| idle | 2 | 3 | — |
| walking | 9 | 10 | — |
| attacking1 | 8 | 9 | 5 |
| attacking2 | 6 | 7 | 4 |
| casting | 7 | 8 | — |

O combate aplica sua própria velocidade de ataque. `SlimeRig`, `SlimeRigCombatFlow` e `SlimeSplitFlow` verificam raster, temporização, golpes, sorteios, limites, cura, herança e retorno ao combate. Mutações temporárias em memória pelo transform do Vitest: retirar o `play` da divisão e fixar a variante em 1 produziram quatro falhas nos dois visuais; omitir `slime-atlas-data` no cache provocou erro explícito de metadados. As mutações não fazem parte da aplicação.

## Medições

[Amostras e hashes](slime-check.json) · [inventário canônico](../gri-36/inventory.json) · [medianas](../gri-36/load-times.json).

| Métrica | Procedural | Atlas |
| --- | ---: | ---: |
| Texturas / animações, antes e após dois clones | 128 / 20 | 1 / 20 |
| RGBA estimado | 2.097.152 B | 734.160 B |
| Assets distintos | nenhum | PNG 206.333 B + JSON 51.634 B |
| Carga, mediana de sete amostras | 81,7 ms | 494,9 ms |
| Batalha, mediana / p95 de 90 quadros | 3,1 / 51,8 ms | 1,3 / 49,3 ms |

O atlas de 460×399 contém 108 recortes únicos para 128 quadros lógicos. A primeira exportação tinha 259.752 B; após o ajuste da arte, 257.967 B, abaixo do teto de 300.000 B. A memória considera a página inteira e exclui overhead. O procedural desenha 128 texturas 64×64 em Graphics sem pedir assets. A medição do atlas usa `load.atlas` (PNG e JSON) e `load.json` (metadados), com URLs de prova e chaves novas até `complete`. Os bytes são dos dois arquivos em disco, não tráfego HTTP: o JSON é solicitado pelos dois loaders e a transferência depende do cache.

Linux, Chromium headless 160.0.8195.19, WebGL via ANGLE/SwiftShader. A janela `prestep` → `postrender` mede trabalho do jogo, não o intervalo entre frames apresentados. Seis Slimes enfrentam dois Arthas e um Fandral, com dano recebido e ganho de mana neutralizados para manter o elenco. Depois entram Zombie, Armored Skeleton e um chefe Slime que conjura duas vezes. A amostra em software não demonstra ganho de FPS; **pendente** medição em desktop com GPU física.

## Reprodução

Na raiz, use `pnpm dev-nolog --port 7186 --host 127.0.0.1 --strictPort`. Em outro terminal, com Playwright acessível pelo `NODE_PATH` e Chromium instalado (ou `GF_CHROME` apontando para o executável):

```sh
pnpm exec node docs/evidence/gri-86/slime-check.mjs
pnpm exec node docs/evidence/gri-86/record-load.mjs
pnpm exec node docs/evidence/gri-86/frames.mjs
pnpm atlas:creatures
pnpm atlas:creatures --check
pnpm test --maxWorkers=4
```

`GF_URL` substitui a URL local. A coleta usa um contexto de navegador descartável. `record-load.mjs` valida as amostras e os hashes antes de atualizar a tabela. A regeneração completa preservou os arquivos anteriores, incluindo Nala e Silvia.
