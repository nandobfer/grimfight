# GRI-41 — Skeleton Assassin

## Reprodução

Na raiz, com as dependências instaladas, execute `pnpm dev-nolog --port 7141 --strictPort --host 127.0.0.1`.
Em outro terminal (Linux, Docker rootless):

```sh
mkdir -p /tmp/opencode/gri41pw
pnpm --dir /tmp/opencode/gri41pw add playwright@1.65.1
sh docs/evidence/gri-41/run-in-docker.sh
pnpm exec node docs/evidence/gri-41/record-load.mjs
pnpm atlas:creatures
pnpm atlas:creatures --check
pnpm test
```

`record-load.mjs` confere as medianas e os hashes da coleta antes de alimentar a tabela da GRI-36.
Para repetir somente a revisão de HUD, combate e reversão, use `GF_ONLY=review sh docs/evidence/gri-41/run-in-docker.sh`.
Esse modo conserva as prévias e a coleta de carga dos mesmos arquivos de atlas.
O exportador refaz o inventário. Para inspecionar as folhas sem depender do navegador, acrescente
`--only skeleton_assassin --sheet /tmp/opencode/skeleton_assassin` ao comando de exportação.

## Referência e inspeção visual

Recortes de 64×64 da coluna 0 das linhas 22–25, coluna 2 das linhas 8–11 e coluna 4 das linhas
4–7 e 12–15 do LPC, em ordem cima, esquerda, baixo, direita. O repouso lateral e traseiro omite
partes dos braços e da roupa; a caminhada e os golpes fornecem o kit completo. A adaga fica à
direita da imagem frontal (`handR`), com lâmina clara e punho castanho. Capuz grafite assimétrico,
ombreiras, roupa escura, cinto com fivela e botas cobrem os ossos compartilhados. Guarda baixa,
passada curta e duas trajetórias: estocada com brilho na ponta e corte com arco preso ao punho.

- [Comparação 1×](preview-skeleton-assassin-1x.webp), [passo a 2×](preview-skeleton-assassin-stepped.webp)
  e [impactos](preview-skeleton-assassin-impact.webp): o crânio fica parcialmente visível e o equipamento
  continua presente ao passar do repouso à caminhada. O LPC não tem conjuração. No atlas o repouso
  usa quatro ticks para a duração dos dois do LPC; a conjuração vem da família. Impactos 5/8 e 5/6.
- [Pilotos](preview-pilotos-1x.webp) e [impacto coletivo](preview-pilotos-impact.webp): coluna localizada
  pela textura da criatura, com o Skeleton desarmado à esquerda nesta revisão.
- Escala de autoria da família, sem margem. Pés em (32,56); `plantFeet` estabiliza as solas e a pelve
  sobe até 0,506 px conforme os cantos inferiores das botas no passo. Nos quadros dos golpes, contando
  contorno e pixels com alfa ≥ 128, estocada x=4…59 e corte x=6…59, ambos y=8…56. A sombra não entra.

## Verificações

- `SkeletonAssassinRig.test.ts` verifica as peças da família, os slots de roupa e arma por pose,
  efeitos, antecipação e limites renderizados. `PilotAtlases.test.ts` cobre o contrato parametrizado.
- `SkeletonAssassinRigAtlas.test.ts` usa o registro real com Phaser simulado. Confere os dois impactos,
  o alvo distante, o callback sem dano antecipado, a escala calculada do chefe, os times e o tint.
  A sequência controlada intercala `weightedPick([1, 2])` herdado e `RNG.pick` de loot. A mutação
  temporária para uma variante fixa falhou nos dois visuais; restaurado o sorteio, ambos passaram.
- `SkeletonAssassinMigrationRemoval.test.ts` retira só a entrada do Assassin da lista local do teste.
  O preload pede sua folha LPC e mantém o atlas do Skeleton. Para reverter em definitivo, remova
  a linha de `skeleton_assassin` em `RIG_ATLAS_MIGRATIONS`. O catálogo de exportação é independente.
- No navegador, a troca [atlas](reversal-atlas.webp) ↔ [LPC](reversal-legacy.webp) pelo debug compara
  o save inicial de nível 1 com o armazenamento imediatamente antes de aplicar a troca. A sonda
  suspende a gravação automática só para evoluir a unidade ao nível 2, mudar de linha e equipar a
  espada em memória. Após a recarga, compara `characters` e `progress.record.comp` com a equipe
  esperada, o restante de `progress`, `bench`, `store` e `runjournal` com o save inicial, além dos
  IDs, níveis, itens e posições em cena. A segunda troca inclui o time montado pela sonda.
  Em testes negativos separados, simular sucesso sem gravar no interruptor fez a comparação falhar
  em cada direção: voltou a unidade de nível 1 na linha anterior e sem espada.
  A seleção de [Zairon](summons-zairon.webp) e do [Necromancer](summons-necromancer.webp) foi forçada
  somente durante as invocações. A textura é única nas duas versões, inclusive para o [chefe](boss.webp).
  Comparação com o [chefe LPC](boss-legacy.webp) no mesmo enquadramento a 2×: escala, origem e corpo
  coincidem. No atlas a borda inferior da mana fica acima do quadro lógico, com o capuz e os olhos
  livres também a 1× no combate misto.
- Shadow Strike contra Iago: [início](shadow-strike-start.webp), [avanço](shadow-strike-dash.webp)
  sem dano, [chegada](shadow-strike-hit.webp) com uma única aplicação. A vida de Iago só caiu na chegada,
  com um único número de dano e uma emissão de sangue com partículas vivas junto ao alvo. A vida de
  Zairon, o inimigo próximo, permaneceu igual. A sonda suspende as demais
  decisões durante o avanço, controla `randomPointAround` e desacelera os tweens para capturar o
  movimento. O resíduo de 0,33 px no destino é compatível com `Expo.easeOut`. Com as atualizações
  retomadas, o [combate misto](combat-mixed.webp) manteve o corpo 64×64, a profundidade da linha e
  as mesmas 20 animações. O relatório inclui as posições, os quadros e as contagens.

## Custo

| Medida | LPC | Atlas |
|---|---:|---:|
| Textura | 832×3456 | 1396×164 |
| RGBA | 11.232 KiB | 894,3 KiB |
| Bytes em disco | 228.472 | 222.799 PNG + 47.587 JSON = 270.386 |
| Animações | 16 | 20 |
| Recortes endereçados / ticks tocados | 100 / 100 | 108 / 136 |
| Mediana local de preload | 163,2 ms | 226,7 ms |

O atlas economiza 92% de memória de textura e acrescenta 41.914 bytes ao download, dentro dos
300 kB. No LPC a contagem corresponde aos índices usados, sem deduplicar imagens iguais.
O [relatório](skeleton-assassin-check.json) registra sete preloads alternados por visual, com chaves
e URLs novas, conferência da textura e dos metadados, em Chromium headless com SwiftShader.
A mediana do atlas foi maior nesta coleta; a variação entre amostras e a carga do servidor
durante a exportação simultânea limitam a comparação.
Desempenho em desktop com GPU física permanece pendente (GRI-36), assim como a aprovação artística
do responsável na rota `/preview/creature-skeleton_assassin`.
