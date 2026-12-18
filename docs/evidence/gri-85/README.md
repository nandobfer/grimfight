# GRI-85 — Edno, guardião do Spectral Aegis

[Prévia 1×](preview-edno-1x.webp) · [2×](preview-edno-2x.webp) · [4×](preview-edno-4x.webp) · [impactos](preview-edno-impact.webp) · [avanço](preview-edno-stepped.webp) · [pilotos](preview-pilotos-1x.webp)

## Arte e animação

O SVG de Edno usa a guarda frontal com gema verde, a borda estreita de perfil e as correias vistas de costas. Os dois ataques repetem a investida com cadências diferentes. No repouso, caminhada, ataques e magia mantivemos o kit dessas referências: cabelo escuro azulado, túnica verde, couro, botas e escudo dourado com gema. Sem espada. A silhueta foi redesenhada no humanoide proporcional, com ombros abertos, pescoço visível e rosto adulto sério. Na caminhada o quadril transfere o peso e o braço amortece a oscilação da guarda.

![Folha de contato](edno-contact-sheet.webp)

| Ação | SVG → rig, por direção | Leitura |
| --- | --- | --- |
| idle | 2 → 2 | Respiração e guarda |
| walking | 9 → 9 | Passada curta com os pés no chão |
| attacking1 | 8 → 8 | Recuo, compressão, avanço, contato no 5, acompanhamento e volta |
| attacking2 | 6 → 6 | Mesma preparação, golpe ascendente no 4 e recuo curto |
| casting | 7 → 7 | Acende a gema, sustenta o anel e dissipa |

Os dois impactos começam a 50% do ataque. Em `parts/shield.svg`, os centros locais da energia são (21;38) de frente, (23,5;42,5) atrás e (24,5;42) de perfil; os clarões ficam respectivamente em (26;45), (23,5;31,5) e (23;42). As peças seguem a mesma matriz de `weapon`. Direita espelha esquerda. O clarão lateral usa escala 0,86 e o anel lateral, 0,67 no eixo X. Escudo em escala nativa, sem margem extra.

De costas, a alça esquerda passa pelo punho em (18,5;42,5). Ombro e cotovelo conduzem a investida; a arma só gira no punho. `EdnoRigAtlas.test.ts` transforma separadamente a alça e a mão para coordenadas do quadro e verifica a coincidência em todas as poses, inclusive preparação, impacto e retorno.

[Limites por quadro](bounds.json): `[esquerda, topo, direita, base]` inclusivos, somando o deslocamento `spriteSourceSize` ao recorte do PNG para pixels com alfa ≥ `OPAQUE_ALPHA`. Extremos globais (3,7)–(57,56), sem corte, sombra translúcida fora da medição. Quadro lógico 64×64, pés (32,56), origem (0,5;0,75).

## Retrato e reversão

![Rosto 4×](edno-portrait-4x.png) ![Legado e rig em 64, 48, 35, 30, 20 e círculo](edno-portrait-sizes.png)

`idle_0`, frontal, recorte quadrado de 40 px em (10,5). WebP sem perdas de 64×64, cantos transparentes, cabelo inteiro e borda do escudo abaixo do queixo. Revisão a 4× no repouso e no retrato; em 20 px a leitura depende sobretudo do cabelo e do escudo.

| Escolha | Tabuleiro | `<img>` do histórico |
| --- | --- | --- |
| Atlas | [inicial](reversal-atlas.webp) | [edno-rig.webp](history-atlas.webp) |
| Visual anterior | [SVG](reversal-legacy.webp) | [edno.webp](history-legacy.webp) |
| Atlas | [restaurado](reversal-restored.webp) | [edno-rig.webp](history-restored.webp) |

O menu de debug recarregou a run nas duas trocas. O teste compara os DTOs por ID, incluindo posições, níveis e itens (slots vazios nesta run), andar, vidas, ouro, banco e loja. O histórico de teste contém Edno para inspecionar a mesma imagem nas três etapas. Após `decode()`, `src`, `complete`, tamanhos natural e renderizado e SHA-256 da URL servida estão em [edno-check.json](edno-check.json). O hash inicial retorna na restauração. A remoção da migração é testada em um grafo de módulos isolado com o `CharacterRegistry` real e preload sem atlas do Edno.

## Custo

| Medida | Legado SVG | Rig |
| --- | ---: | ---: |
| Textura | 576×1280 | 1669×109 |
| RGBA | 2.880 KiB | 710,6 KiB |
| Bytes em disco, sem portrait | 41.161 | 275.712 (224.233 PNG + 51.479 JSON) |
| Quadros reproduzidos | 128 | 128 |
| Quadros distintos | 109 | 84 |
| Mediana em 7 cargas | 717 ms | 517 ms |
| Portrait | 1.416 B | 4.590 B |

O SVG foi rasterizado com Sharp e comparado por hash RGBA dos quadros usados, ignorando células vazias. A primeira versão do par ocupava 326.936 B. Reutilizar a preparação e o retorno e sustentar o pico da magia permitiu deduplicar quadros sem mudar a resolução, os ticks ou o contato. O atlas usa 24,7% do custo RGBA original. O download é maior que o SVG.

`loadRows` registra sete carregamentos por definição Phaser, cada um com cena, chave e URL exclusivas, até o evento `complete`, com textura e metadados conferidos. Chromium headless com SwiftShader no servidor compartilhado, sob carga concorrente. As medianas descrevem essa execução; o critério 7 da GRI-36 (desktop com GPU real) continua aberto.

## Combate e reprodução

[Equipe mista](battle-mixed.webp) · [Barreira nova](battle-spectral-aegis.webp) / [legada](legacy-aegis.webp) · [Conjuração nova](edno-casting.webp) / [legada](legacy-casting.webp)

Dois Ednos, Iago e Nala enfrentam Zombie, Skeleton e Slime. O segundo Edno reutiliza uma textura e 20 animações. O corpo Arcade continua 64×64 sem deslocamento. O teste avança o relógio do Phaser em passos de 1/60 s e usa `step` para capturar a cena. Em ambos os visuais:

- **Decisão automática livre (`freeCast`):** ao completar a mana no início da aproximação, o Edno cria a barreira no mesmo passo. O próximo passo já exibe `walking`: o primeiro quadro dura um passo (~16,7 ms), e a barreira permanece ativa. `castAbility()` libera `casting` imediatamente e `withTargetUpdate()` pode retomar a caminhada. Não foi acrescentada uma trava.
- **Ataques (`attacks`):** a sonda deixa `landAttack` executar e observa `afterAttack`. O Zombie perdeu vida nos quadros 5 e 4. Em cada impacto, o texto novo na posição do alvo correspondeu à perda arredondada e o emissor de sangue ganhou partículas naquela posição.
- **Reprodução isolada (`casts`):** com movimento e ataques concorrentes suspensos, as quatro direções exibem os sete quadros em 30 passos (500 ms), uma vez. O primeiro centro é conferido contra `EDNO_SHIELD_FRONT_DISTANCE` no próprio disparo. As rolagens mínima e máxima produzem uma e quatro barreiras.
- **Interceptação (`protectedShot`, `control`):** a prova inicial detectou que o callback tratava a zona como projétil e o aliado sofria dano. Corrigida a leitura do segundo argumento do `overlap`. Nas quatro direções, um tiro inimigo atravessa a faixa lateral em direção ao segundo Edno, fora do corpo do conjurador. Com proteção, o projétil é destruído em interseção com a barreira, sem `onHit`, perda de vida ou consumo de escudo. Após a expiração do gráfico e da zona, o mesmo disparo atinge `gri85-1` e reduz sua vida. Os valores de dano podem variar com a rolagem.
- **Geometria (`tracking`):** 1.199 passos por Edno em cada visual. A sonda compara origem, tamanho, offset e posição real do corpo a cada passo ativo. Registra a geometria comum, contagens por animação e mudanças de linha/profundidade. Os dois cruzam linhas antes do reposicionamento da prova isolada. Como na GRI-36, a linha anterior só é aceita no próprio passo da travessia; no seguinte a profundidade precisa estar atualizada.

Para reproduzir, sirva este worktree com `pnpm dev-nolog --port 7185`. Copie `edno-check.mjs` para um diretório temporário com Playwright 1.65.1 e Chromium instalados. Rode `GF_URL=http://127.0.0.1:7185/ GF_OUT=/caminho/existente pnpm exec node edno-check.mjs` nesse diretório. `--fight-only` repete os combates em outra sessão, mantendo prévias, reversão e amostras de carga do relatório existente. As capturas originais são PNG; as cópias desta pasta são WebP. A prévia coletiva tem viewport limitado: a lista completa de texturas está em `pilots`, não só na área capturada.

## Regressões

Na revisão, `pnpm test EdnoRigAtlas EdnoMigrationRemoval EdnoAegis GameSceneContracts ProjectileFlight PilotAtlases RigLoadTimes --maxWorkers=2 --testTimeout=60000`: 578 testes passaram, 41 ignorados, zero falhas. Inclui as verificações de inventário e hashes. `pnpm exec tsc --noEmit` global continua com os mesmos diagnósticos do snapshot `fffc2c39` (saída idêntica byte a byte).

`EdnoRigAtlas.test.ts` compara a reprodução nos dois visuais com o relógio nativo de animação e o gerador Phaser com semente `GRI-85`. `EdnoMigrationRemoval.test.ts` cobre o retorno permanente ao SVG. Mutações temporárias no transform do Vitest produziram falha ao retirar o escudo frontal, fixar a variante em 1, antecipar o impacto, remover um quadro do atlas, omitir `playCastingAnimation()` ou substituir o resolvedor por um que exige a entrada no catálogo. O transform foi removido. `PilotAtlases.test.ts` cobre a geometria, espelhamento e timing compartilhados. `pnpm atlas:creatures --check` confirmou a regeneração dos atlas e portraits. O diff da exportação não altera imagens das demais criaturas.
