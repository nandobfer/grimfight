# GRI-39 — Armored Skeleton

## Revisão visual

O [LPC e o atlas a 1×](preview-armored-skeleton-1x.webp) mostram a diferença de equipamento no repouso. A linha LPC de idle preserva a armadura, mas omite espada e escudo. A caminhada fornece o escudo redondo de madeira com aro de ferro e a lâmina curta; os golpes confirmam a empunhadura. O rig mantém couraça, ombreira, grevas, espada e escudo do repouso até a conjuração. A mão do escudo fica à frente no perfil, e o braço da espada passa atrás do corpo. Crânio, ossos, contorno e ciclos são os da GRI-38.

- [Guarda e caminhada a 2×](preview-armored-skeleton-2x.webp): 16 combinações LPC e 20 do atlas. A folha original não tem conjuração; a guarda elevada no atlas não atrasa a habilidade.
- [Preparação](preview-armored-skeleton-stepped.webp) e [impacto](preview-armored-skeleton-impact.webp): estocada com brilho na ponta e corte com arco, ambos no quinto tick nas quatro direções. A estocada conserva a sustentação do impacto. As recuperações reutilizam as poses de guarda, e a conjuração sustenta o ponto alto por dois ticks para deduplicar recortes.
- Pilotos [alinhados](preview-pilotos-1x.webp) e [no impacto](preview-pilotos-impact.webp): recorte centrado pela chave do sprite, não pelo índice na lista. A automação consulta as 20 animações do Armored Skeleton na cena completa.

## Enquadramento

Quadro lógico 64×64, origem (0,5; 0,75), pés (32; 56), sem margens adicionais. A lâmina e o FX têm escala longitudinal 0,74 na frente (perspectiva) e 1 nas outras vistas. A caminhada compensa a pélvis em −0,9 px. O teste percorre todos os recortes com `OPAQUE_ALPHA` do exportador. Nenhum pixel com esse alfa ultrapassa y=56; a menor folga lateral durante os ataques é 3 px.

Limites inclusivos `x mín., y mín., x máx., y máx.` por recorte na sequência do JSON. Índices de reprodução da estocada: 0 1 1 2 3 3 4 5; do corte: 0 1 1 2 3 4.

| Ação / direção | 0 | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| Estocada ↑ | 7,13,52,56 | 8,14,55,56 | 7,13,52,56 | 6,12,53,56 | 7,12,51,56 | 7,13,52,56 |
| Estocada ← | 11,13,45,56 | 18,13,46,56 | 9,13,45,56 | 4,14,44,56 | 7,14,45,56 | 11,14,45,56 |
| Estocada ↓ | 7,13,45,56 | 8,12,55,56 | 7,13,48,56 | 6,14,44,56 | 6,14,44,56 | 7,14,45,56 |
| Estocada → | 18,13,52,56 | 17,13,45,56 | 18,13,54,56 | 19,14,59,56 | 18,14,56,56 | 18,14,52,56 |
| Corte ↑ | 7,13,52,56 | 8,13,58,56 | 7,13,58,56 | 6,12,60,56 | 7,13,52,56 | — |
| Corte ← | 11,14,45,56 | 22,9,45,56 | 12,13,45,56 | 6,14,44,56 | 11,13,45,56 | — |
| Corte ↓ | 7,14,45,56 | 8,12,58,56 | 7,13,56,56 | 6,14,57,56 | 7,13,45,56 | — |
| Corte → | 18,14,52,56 | 18,9,41,56 | 18,13,51,56 | 19,14,57,56 | 18,13,52,56 | — |

## Custo

| Métrica | LPC | Atlas |
|---|---:|---:|
| Página | 832×3456 | 464×449 |
| RGBA (bytes) | 11.501.568 | 833.344 |
| Download (bytes) | 254.850 | 296.485 (248.838 PNG + 47.647 JSON) |
| Quadros reproduzidos / únicos | 100 / 100 | 136 / 96 |
| Mediana de carregamento (7 amostras) | 1.753,7 ms | 2.763,5 ms |

O LPC foi contado pelas quatro direções das linhas de repouso, caminhada, estocada e corte, comparando os bytes RGBA de cada quadro. O atlas tem 116 nomes de quadro e deduplica recortes idênticos. A redução de memória de textura é de 92,8%. O download aumenta 41.635 bytes, dentro do orçamento de 300.000 bytes.

Medição em Chromium 159.0.8154.6 headless, WebGL via ANGLE/Vulkan SwiftShader, com outras sessões no servidor. Cada amostra passa pelo carregador do jogo com URL nova e verifica a textura e os metadados necessários à reprodução. O atlas demorou mais neste ambiente. As amostras e os hashes estão em [load](armored-skeleton-check.json). A medição em GPU desktop da GRI-36 continua pendente.

## Combate e reversão

- [Combate misto](combat-mixed.webp): dois Armored Skeletons normais, [chefe](combat-boss.webp), Skeleton, Zombie, Skeleton Necromancer, Iago, Dranho e Zairon com LPC selecionado. A cena de teste impede dano e ganho de mana para manter os participantes vivos e controlar as conjurações. O corpo Arcade passou de 64 para 107,55 px no chefe, proporcional à escala de 1,68, sem deslocar a origem.
- [Escudo mágico](combat-magic-shield.webp): a posição do FX coincidiu com a do chefe, escala 0,672, escudo concedido e mana bloqueada na mesma chamada. A quebra parcial e total em dois ciclos é coberta no Vitest.
- [Zairon](summon-zairon.webp) e [Skeleton Necromancer](summon-skeleton-necromancer.webp): o sorteio foi direcionado ao Armored Skeleton durante cada chamada. Só o primeiro recebeu `0x6645aa`. Antes e depois das cópias, do chefe e dos dois invocados: uma textura e 20 animações da criatura.
- Debug: [atlas](reversal-atlas.webp) → [LPC](reversal-legacy.webp) → [atlas restaurado](reversal-restored.webp). Largura da página 464 → 832 → 464, sem clipe de casting no LPC. O Skeleton continuou com a mesma página. Após cada recarga, andar, ouro, vidas, equipe, posições, loja e banco coincidiram com o estado inicial. Nenhum erro de página ou textura registrado.

## Reprodução

Na raiz, com as dependências instaladas:

```sh
pnpm atlas:creatures --only armored_skeleton --sheet /tmp/opencode/armored_skeleton
pnpm dev-nolog --host 127.0.0.1 --port 7139 --strictPort
```

Em outro terminal, com Docker e o mesmo diretório:

```sh
sh docs/evidence/gri-39/run-in-docker.sh
pnpm atlas:creatures --check
pnpm test --maxWorkers=2
```

Para atualizar as medições, copiar `inventory` dos dados brutos para `creatures.armored_skeleton` de `../gri-36/load-times.json` e executar `pnpm atlas:creatures` na raiz. O teste `RigLoadTimes` confere os hashes do par medido.

`ArmoredSkeletonRig`, `ArmoredSkeletonRigAtlas` e `ArmoredSkeletonMigrationRemoval` cobrem kit, geometria, tempos, dano único, habilidade, invocações e boot sem atlas. A seleção herdada é comparada a um gerador Phaser independente com semente `GRI-39`, incluindo a rolagem seguinte e o estado do gerador. A retirada simulada de `f-shield` no repouso falhou no teste de kit; uma escolha fixa de `attacking1` falhou nos dois visuais por omitir a chamada ponderada. Ambas as mutações foram retiradas.
