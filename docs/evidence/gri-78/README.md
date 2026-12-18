# GRI-78: Saulo migrado para o atlas do rig 2D, com portrait novo

Branch `feat/gri-78-migrar-saulo-para-o-atlas-do-rig-2d-com`. O processo está em
`docs/creature-rig.md` e os critérios de migração em `docs/evidence/gri-36/README.md`.

As evidências vêm de:

- `saulo-check.json`, escrito por `saulo-check.mjs` (`run-in-docker.sh`) e complementado por
  `stitch-captures.mjs`: preview de `/preview/creature-saulo` e `/preview/creature-pilotos`, carga,
  combate com criaturas migradas e legadas, Toxic Overdrive e reutilização de recursos;
- `saulo-check-cost.json`, de uma execução de custo e reversão (`GF_ONLY=cost GF_COST_SECONDS=100`),
  com medições de 100 s por cenário e o fluxo completo de troca de visual pelo menu de debug;
- `stitched.json`, gerado por `stitch-captures.mjs` ao unir as partes das capturas;
- a linha de Saulo de `docs/evidence/gri-36/inventory.json`, escrita por `pnpm atlas:creatures`
  (o `loadTime` vem de `docs/evidence/gri-36/load-times.json`).

## Decisões (plano v1)

- **D1, identidade visual:** Saulo mantém a cabeça adulta calva e pálida, a máscara respiratória escura
  com lentes esfumaçadas, o traje em grafite/preto, o cilindro verde luminoso com válvula, a mangueira
  e o vapor verde de `saulo.svg` e do portrait legado.
- **D2, prioridade da caminhada:** Saulo não ataca e vive em movimento; a caminhada de nove quadros é a
  ação mais revisada nas quatro direções, com inclinação do tronco, alternância de pernas e braços e
  acompanhamento do reservatório.
- **D3, Toxic Overdrive:** o comportamento de `Saulo.ts` é preservado. O clipe `casting` existe no
  atlas e aparece na prévia, mas `castAbility()` continua sem trocar a animação de caminhada, e as
  nuvens de gás de combate continuam saindo da classe, nas mesmas posições e tempos.
- **D4, reversão:** o registro usa `rigAtlasVisualOrSvg("saulo")`; com a entrada em
  `RIG_ATLAS_MIGRATIONS` ele usa o atlas, e sem ela o registro volta ao SVG legado sem lançar erro.
- **D5, portrait:** o exportador da GRI-87 gera `portraits/saulo-rig.webp` a partir da primeira pose de
  `idle` na vista `front`, com recorte ajustado à postura encurvada e ao reservatório.
- **D6, escopo:** a migração muda apenas o visual de Saulo; gameplay, balanceamento e saves não mudam.

## Identidade, rig e timing

O kit completo é corpo e acompanha todas as ações: tronco com traje e cinto, cabeça com máscara e
lentes, reservatório (`tank`) e mangueira (`hose`), todos presos ao `torso`. O vapor é decorativo e
fica na camada `fx` em três fases determinísticas (`mistA`, `mistB`, `mistC`) ligadas ao `torso`;
cada pose tem exatamente uma fase ativa e nenhuma criação ou busca de animação consome `Phaser.Math.RND`.
As poses de recuperação e preparação compartilham as poses de repouso quando o desenho permite, o
que reduz os recortes únicos do atlas.

O `saulo.svg` legado desenha a sombra em (32, 56), o mesmo pivô `HUMANOID_FEET` dos demais humanoides.
No atlas, os quadros de `idle` e `casting` têm a linha de piso em 56 nas quatro direções, e nenhum
quadro cai abaixo de `feet.y + 1`; a sombra de contato fica abaixo do limiar de opacidade do contorno
e da checagem de piso. O SVG legado não traz arte nas linhas de ataque e conjuração (essas células
são transparentes), mas o contrato temporal padrão de `SvgSpritesheetLayout` continua valendo e o
atlas implementa as cinco ações nas quatro direções.

| Ação | Quadros no SVG legado | Quadros no atlas | Impacto (1-based) | Loop / impacto no atlas |
| --- | ---: | ---: | --- | --- |
| idle | 2 | 4 ticks (2 poses com hold 2) | — | mesmo loop de 0,67 s do SVG |
| walking | 9 | 9 | — | mesmo loop de 0,9 s do SVG |
| attacking1 | 8 | 8 | 5 → 5 | impacto na mesma fração do SVG; 3 ticks de antecipação |
| attacking2 | 6 | 6 | 4 → 4 | impacto na mesma fração do SVG; 2 ticks de antecipação |
| casting | 7 | 7 | — | mesmo loop de 0,875 s do SVG |

## 1. Prévia (5 ações x 4 direções)

- `/preview/creature-saulo` mostra o SVG legado e o atlas lado a lado nas 20 combinações de ação e
  direção, com 20 animações de cada lado, todas as animações presentes nos quadros. Avançar quadro
  moveu as animações pausadas (`2/8 → 3/8 → … → 7/8`), o botão de quadro anterior voltou ao quadro
  esperado, "Alinhar no início" recolocou todos os sprites no quadro 1 pausados e "Ir ao impacto"
  colocou 16/16 sprites de ataque no quadro de impacto.
- `/preview/creature-pilotos` mostra os 37 atlas da prévia coletiva (740 sprites, 0 legados), com
  Saulo presente uma única vez; 296/296 sprites de ataque ficaram no quadro de impacto.
- As fontes esperadas vêm do manifesto da própria prévia (`findPreviewAsset` + `compareSources`);
  Saulo está presente por nome (`preview-compare-legacy-saulo` e `preview-compare-atlas-saulo` na
  prévia dele; `preview-compare-atlas-saulo` na coletiva).

As capturas são as do roteiro: `preview-saulo-{1x,2x,4x,stepped,impact}.webp` e a coletiva
`preview-pilotos-1x-{1,2}.webp` (a grade de 30.816 px de largura em duas fatias verticais que se
juntam borda a borda). `stitched.json` registra 20/20 células de Saulo desenhadas em cada captura.
Capturas focadas complementares:

- `walking-cycle.webp`: os 9 quadros da caminhada nas quatro direções, com o primeiro quadro repetido
  no fim de cada linha para mostrar a continuidade do ciclo;
- `face-mask-4x.webp`: rosto, lentes, máscara e nuvem de conjuração ampliados 4x;
- `attack-impacts.webp`: os quatro ataques no quadro de impacto;
- `contact-sheet-1x.webp`: todos os quadros do atlas em escala real;
- `preview-saulo-*-saulo.webp` e `preview-pilotos-1x-saulo.webp`: mosaicos das 20 células de Saulo
  nas capturas correspondentes.

Leitura visual: a cabeça calva, as lentes e o respirador leem a 1x e 2x; o cilindro verde e a
mangueira mantêm a silhueta assimétrica em frente, costas e perfil; a caminhada alterna pernas e
braços nas quatro direções sem deslocar a origem nem derrubar o corpo abaixo da linha dos pés.

## 2. Combate com criaturas migradas e legadas

Vite dev server dentro de `mcr.microsoft.com/playwright:v1.65.1-noble`; criaturas construídas pelos
registries do jogo: Saulo x2, Dranho, Iago, Jacrost, Nala e Clover contra Skeleton x2, Zombie,
Armored Skeleton e Slime, com `Game.headlessStep`.

| Check | Resultado |
| --- | --- |
| Textura / quadro inicial | Saulo na chave `saulo`, quadro `idle_down_0`, página 874x242 |
| Tamanho e origem | 64x64, origem 0.5, 0.75 para todas as unidades |
| Corpo Arcade | 64x64 @0,0 ao criar e em todos os quadros do combate para Saulo e demais migrados |
| Profundidade | Saulo desenhado na profundidade da linha da grade em 34/34 amostras |
| Unidades repetidas | 1 textura e 20 definições de animação por migrado; acrescentar cópias de Saulo, Iago, Dranho, Jacrost, Skeleton e Zombie não criou recurso |
| Animações de Saulo | apenas walking/idle (`saulo-walking-{up,left,right,down}` e idle); nenhum ataque básico |
| Toxic Overdrive | conjurado no quadro 24 (400 ms) durante `saulo-walking-up`, manteve a caminhada, ganhou Hot e velocidade e provocou 1 alvo |
| Erros | sem erro de textura, quadro ausente, HTTP ou console grave |

Antes dos passos sem renderização, `traceGas` executou a luta com `Game.step` a 60 Hz, primeiro
com SVG e depois com atlas. Em `saulo-check.json#battle`, `legacy` e `overdrive` registram a
posição de Saulo na emissão, o tempo de combate e o primeiro `renderWebGL` com a elipse e os
três círculos após o último `clear`. Os centros em coordenadas de mundo foram conferidos contra
a posição de emissão e a oscilação de cada nuvem (tolerância de 0,01 px).

Nos dois visuais, emissão e desenho coincidiram nos quadros 11, 24, 33 e 44 (183,333; 400;
550 e 733,333 ms). Duas nuvens foram desenhadas após o quadro da conjuração. A diferença máxima
entre posições de emissão do SVG e do atlas foi de 0,082 px arredondada para cima (limite: 1 px).
Captura: `battle-saulo.webp`, feita durante a luta após as duas emissões posteriores à conjuração.

## 3. Memória, quadros, download, carga e custo

| Métrica | SVG legado | Atlas novo |
| --- | ---: | ---: |
| Dimensão da página | 576x1280 | 874x242 |
| Memória RGBA | 2.880 KiB | 826,2 KiB (ratio 0,287) |
| Download do sprite | 43.259 B | 288.304 B (PNG 240.804 B + JSON 47.500 B) |
| Quadros lógicos | 128 | 136 jogados (2+9+8+6+7 x 4; 84 recortes únicos) |
| Tempo de carga, mediana de 7 | 294,2 ms | 360,8 ms |

- **Memória:** a textura cai de 2.880 KiB para 826,2 KiB (redução de 71,3%), pois o SVG é rasterizado
  na página inteira de 576x1280.
- **Download:** o atlas fica abaixo do orçamento de ~300 KB (288.304 B); o aumento sobre o SVG vetorial
  é de cerca de 245 KB.
- **Carga:** medida como na GRI-36, pelo próprio `migratedCreatureVisual` em cena de sondagem com URLs
  sem cache; o atlas faz dois pedidos (PNG e JSON). As amostras desta máquina (7 por visual) foram
  legacy 249,3–313,5 ms e atlas 100,0–518,1 ms; os bytes servidos coincidiram com os arquivos
  commitados (hashes em `saulo-check.json#load` e `load-times.json`).

### Custo em batalha

6 Saulos contra Skeleton x3, 100 s por cenário, dano desligado (o elenco permanece vivo); só quadros
consecutivos em `fighting` com o elenco inteiro vivo contam, e as métricas vêm do maior segmento
contínuo. Resultado de `saulo-check-cost.json#cost.saulo`:

| Cenário | Quadros medidos (segmento contínuo) | Passo + render CPU mediano / p95 | Intervalo entre quadros mediano / p95 |
| --- | --- | --- | --- |
| Saulo x6, atlas | 221 (221 de referência, 1 segmento) | 6,5 / 62,0 ms | 411,6 / 858,7 ms |
| Saulo x6, legado | 182 (182 de referência, 1 segmento) | 7,7 / 63,9 ms | 508,1 / 797,2 ms |

Ambiente: Chromium headless 159 com WebGL em SwiftShader (software), AMD EPYC 9355P, 8 CPUs,
viewport 1600x1000. O intervalo entre quadros reflete a rasterização por software, não as criaturas;
no SwiftShader os números não provam diferença estável de custo. O critério 7 da GRI-36 continua
**aberto**: medir o custo em navegador desktop com GPU real.

## 4. Reversão e persistência

O menu de debug lista `saulo (SVG)`. O roteiro liga o visual anterior, recarrega, confere SVG e
portrait legados e o mesmo estado de run, e volta ao atlas; os resultados estão em
`saulo-check-cost.json#reversal`:

| Passo | Andar / ouro / vidas | Time | Texturas (dranho, iago, jacrost, zombie, skeleton, saulo) | Portrait de Saulo | Chaves da run |
| --- | --- | --- | --- | --- | --- |
| Antes da troca | 1 / 1 / 10 | dranho, iago, saulo (mesmos ids e níveis) | 1004x230, 842x273, 724x336, 830x241, 1229x152, 874x242 | `portraits/saulo-rig.webp` | — |
| Saulo legado (após recarregar) | 1 / 1 / 10 | mesmo estado hidratado | 1004x230, 842x273, 724x336, 830x241, 1229x152, **576x1280** | `portraits/saulo.webp` | idênticas (`legacy-creature-visuals` = `["saulo"]`) |
| De volta ao atlas (após recarregar) | 1 / 1 / 10 | mesmo estado hidratado | mesmas de antes da troca | `portraits/saulo-rig.webp` | idênticas; escolha legada removida |

Só Saulo troca de visual; os outros migrados mantêm o atlas. Capturas: `reversal-legacy.webp` e
`reversal-atlas.webp`.

**Avatar do histórico:** uma run encerrada com esse time é acrescentada aos recordes
(`gamerecords`, fora das chaves da run) e, após cada recarga, o roteiro abre "Histórico" no menu
principal e lê o avatar circular de Saulo como o `RecordItem` renderiza (`CharacterAvatar`): arquivo
carregado pelo `<img>`, decodificação, tamanho natural, tamanho exibido e hash dos bytes servidos.

| Momento | Avatar carrega | Decodificado | Exibido em | SHA-256 dos bytes servidos | Captura |
| --- | --- | --- | --- | --- | --- |
| Atlas, antes da troca | `/assets/portraits/saulo-rig.webp` | 64x64 | 48x48 | `1257e255…16575` | `history-avatar-atlas-before.webp` |
| Legado (após a troca) | `/assets/portraits/saulo.webp` | 64x64 | 48x48 | `464252d5…0fc` | `history-avatar-legacy.webp` |
| De volta ao atlas | `/assets/portraits/saulo-rig.webp` | 64x64 | 48x48 | `1257e255…16575` | `history-avatar-atlas.webp` |

Os bytes servidos coincidem com os portraits commitados nos três momentos
(`saulo-check-cost.json#reversal.historyAvatar`).

Reversão definitiva: `SauloMigrationRemoval.test.ts` carrega o registro com a entrada de Saulo
retirada da lista real de `RIG_ATLAS_MIGRATIONS` (fixture local). O registro continua carregando, Saulo
usa `SvgSpritesheetCreatureVisualDefinition` com as linhas e impactos do SVG, o portrait volta a
`portraits/saulo.webp` e as outras criaturas migradas mantêm seus atlas. Os arquivos legados
`public/assets/spritesheets/characters/saulo.svg` e `public/assets/portraits/saulo.webp` não foram
alterados.

## 5. Portrait: antigo x novo nos tamanhos da interface

Exportado do mesmo rig (`pnpm atlas:creatures`, GRI-87): primeira pose `idle_0`, vista `front`,
recorte `{ x: 13, y: 3, size: 38 }` (ajustado para manter cabeça, máscara e reservatório na postura
inclinada), contorno de 1 px, fundo transparente, WebP sem perdas de 64x64 e 3.864 B em
`public/assets/portraits/saulo-rig.webp`. O legado `portraits/saulo.webp` (2.448 B) permanece.

- `portrait-sizes.webp`: portrait antigo (linha de cima) e novo (linha de baixo) em 64, 48, 35, 30 e
  20 px sobre o fundo do avatar, mais o avatar redondo de 48 px do histórico de recordes.
- `portrait-rig-4x.webp`: o portrait novo em 4x sobre tabuleiro.
- As capturas `history-avatar-{atlas-before,legacy,atlas}.webp` mostram o `<img>` circular realmente
  renderizado pelo histórico de recordes; `saulo-check-cost.json#reversal.historyAvatar` registra
  `src`, decodificação, tamanho 64x64 e hash dos bytes servidos em cada momento.

## Testes

- `__tests__/game-creatures/SauloRigAtlas.test.ts`: registro e caminhos; `meta.creature`/`meta.legacy`;
  quadros 64x64 nas cinco ações e quatro direções; timing de loop e impacto derivado de
  `SvgSpritesheetLayout`; animações criadas batendo com o atlas; `walking` válido nas quatro direções
  nos dois visuais; unidades repetidas sem recursos novos; ausência de ataque básico e permanência da
  caminhada durante Toxic Overdrive; kit completo em todas as vistas e poses; vapor na camada `fx`,
  uma fase por pose, determinístico e sem consumo de RNG de gameplay; antecipação mínima de dois ticks
  e impacto correto nos dois ataques; portrait 64x64 transparente e troca de portrait pela escolha de
  visual; Saulo salvo e recarregado idêntico nos dois visuais.
- `__tests__/game-creatures/SauloMigrationRemoval.test.ts`: reversão definitiva por remoção da entrada
  com fixture local; legado intacto; demais migrados preservados.
- `__tests__/creature-visual/PilotAtlases.test.ts`: contrato compartilhado dos 37 atlas, incluindo
  Saulo (`-t saulo`: 13/13).
- `__tests__/game-creatures/SauloMovement.test.ts`, `SauloPoisonGas.test.ts` e
  `__tests__/creature-rig/RigLoadTimes.test.ts`: movimento, gás, overdrive e carga já existentes.
- `pnpm test`: 3561 testes passando com migração ativa e 3559 em cópia com apenas a entrada de
  Saulo removida. Em ambos os casos, 248 arquivos passaram, 1 foi pulado e 39 testes foram pulados.
  `pnpm atlas:creatures --check` confirmou os 37 atlas e portraits.

## Pendências e critérios

- Critério 7 da GRI-36: o custo e o tempo de carga em navegador desktop com GPU real continuam em
  aberto; tudo aqui rodou em Chromium headless com WebGL SwiftShader (software).
- A revisão visual final do dono nas prévias e no combate em execução fica registrada como conferência
  humana das capturas acima.

## Como reproduzir

```sh
pnpm atlas:creatures --check
pnpm atlas:creatures --only saulo --sheet /tmp/opencode/saulo
pnpm test

# Evidência completa em uma execução; para seções separadas use o mesmo mount em um diretório novo
# por seção e passe -e GF_ONLY=<preview|load|battle|cost> ao docker run:
mkdir -p /tmp/opencode/gri78-evidence
docker run --rm --ipc=host \
  -v "$PWD:/work" -v /tmp/opencode/gri78pw:/pw -v /tmp/opencode/gri78-evidence:/out \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-78/run-in-docker.sh

# Custo e reversão com amostra de 100 s por cenário:
docker run --rm --ipc=host \
  -v "$PWD:/work" -v /tmp/opencode/gri78pw:/pw -v /tmp/opencode/gri78-evidence-cost:/out \
  -e GF_ONLY=cost -e GF_COST_SECONDS=100 \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-78/run-in-docker.sh

node docs/evidence/gri-78/stitch-captures.mjs /tmp/opencode/gri78-evidence
node docs/evidence/gri-78/focus-sheets.mjs
```

Depois de uma nova medição de carga, copie as medianas, o `checkedAt` e os hashes de
`saulo-check.json#load` para a linha `saulo` de `docs/evidence/gri-36/load-times.json` e rode
`pnpm atlas:creatures` para levar os dados ao inventário.
