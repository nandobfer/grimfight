# GRI-24 — evidência: texturas de Fireball, FireHit e tochas abaixo de 30 MiB (RGBA)

## 1. Inventário antes/depois (`inventory.json`, gerado por `pnpm atlas:fire`)

Método: largura × altura × 4 por textura carregada (RGBA). Cada página entra uma única vez,
contando o espaço vazio. Mipmaps e memória do driver não entram na conta.

| Sequência | Antes | RGBA antes | Depois (1 página) | RGBA depois |
|---|---|---|---|---|
| Fireball (`fx-fireball`) | 41 × 1666×1070×4 | 278,81 MiB | 1096×358×4 (41 quadros, 40 únicos) | 1,50 MiB |
| FireHit (`fx-firehit`) | 34 × 930×934×4 | 112,66 MiB | 628×979×4 (23 quadros usados) | 2,35 MiB |
| Tocha (`fx-torch`) | 53 × 339×404×4 | 27,69 MiB | 418×1528×4 (53 quadros, 52 únicos) | 2,44 MiB |
| **Total** | 128 texturas | **419,16 MiB** | 3 texturas | **6,28 MiB** (< 30 MiB) |

Os originais ficaram em `assets-src/particles/fx1/`. Eles não são carregados, não vão para o
`dist` e não entram no contexto do Docker.

A conferência no jogo (`game-after.json`) mostra:
- `legacyKeys: 0`: nenhuma chave `fireN`, `fireballN` ou `firehitN`;
- exatamente as 3 chaves de atlas carregadas;
- tamanhos de página iguais aos do inventário.

Monitor de performance da GRI-22, linha `textures RGBA (est.)`, que soma todas as texturas do jogo:

| | Valor |
|---|---|
| Antes (`main`) | 976,06 MiB |
| Depois | 563,19 MiB |
| Diferença | −412,9 MiB |

## 2. Comparação lado a lado

### Offline: `compare.mjs`, saída em `compare.json` e `compare-*.png`

Cada quadro foi desenhado no tamanho do jogo de duas formas: a partir do PNG original e a
partir do quadro do atlas, recomposto no tamanho de origem com a escala compensada.

| Sequência | Tamanho na tela | Diferença média por canal (0–255), média / máx. | Deslocamento máx. do centróide | Diferença máx. de tremor entre quadros | Diferença máx. da borda da caixa de alfa |
|---|---|---|---|---|---|
| Fireball | 125×80 | 0,88 / 1,75 | 0,07 px | 0,07 px | 1 px |
| FireHit | 140×140 | 0,89 / 1,40 | 0,02 px | 0,02 px | 1 px |
| Tocha | 51×61 | 2,55 / 3,44 | 0,04 px | 0,04 px | 1 px |

Leitura dos resultados:
- **Sem cortes:** a caixa de alfa difere no máximo 1 px, que é o arredondamento da reamostragem.
- **Sem tremor:** o movimento do centróide de um quadro para o seguinte é o mesmo antes e depois, com diferença abaixo de 0,1 px.
- **Mesma origem:** o centróide fica no mesmo lugar.

### No jogo: `game-check.mjs`, saída em `game-before.json`, `game-after.json` e `game-*-before-after.webp`

As medições foram feitas nos sprites vivos (tocha em preparação, Fireball e FireHit em
combate) e ficaram idênticas antes e depois:

| Sprite | Animação (quadros / fps) | Tamanho exibido | Origem | Hitbox (corpo) |
|---|---|---|---|---|
| Tocha | `fire-burning` (53 / 30) | 50,85 × 60,6 | 0,5 / 1 | — |
| Fireball | `fireball` (41 / 30, loop) | 124,95 × 80,25 | 0,5 / 0,5 | 8,75 × 5,62 |
| FireHit | `fire-hit` (23 / 45) | 139,5 × 140,1 | 0,5 / 0,5 | 139,5 × 140,1 |

A duração não muda, porque a quantidade de quadros e os fps são os mesmos.

A trajetória e as colisões também não mudam: a velocidade, o lançamento comum e o corpo
físico são os mesmos. O teste `FireAtlases.test.ts` confirma ainda que a hitbox do Fireball
no mundo e a escala aparente (inclusive a do orbe do Banguela) se mantêm.

Nas duas execuções não houve:
- `Frame missing`;
- `Texture key already in use`;
- requisição com falha;
- erro de página.

O único erro de console foi um aviso do React (`keepMounted`), que já existia na `main` e não tem relação com esta tarefa.

## 3. Cenário, navegador e FPS

**Cenário**
- `game-check.mjs` rodou com Playwright 1.65.1 (`mcr.microsoft.com/playwright:v1.65.1-noble`) contra o servidor de desenvolvimento do Vite.
- Viewport de 1280×900, densidade de pixels 1 e canvas interno de 768×768 (`Scale.FIT`).
- Nova masmorra no andar 1, com Megumin, Banguela e Megumin adicionados ao time, velocidade de debug 1×.
- A medição de preparação foi feita depois de 6 s; a de combate, numa janela de 15 s depois de Espaço.
- Além do lançamento natural, um Fireball (do primeiro aliado vivo contra um inimigo) e um FireHit foram criados com as classes reais.

**Navegador e GPU:** HeadlessChrome com ANGLE/SwiftShader (Vulkan por software). Não há GPU nem limite de monitor real; o `requestAnimationFrame` medido no headless ficou em ~9 Hz.

**FPS medido**

| | Preparação | Combate |
|---|---|---|
| Antes (`main`) | 0,42 fps | 0,30 fps |
| Depois | 0,38 fps | 0,26 fps |

Com renderização por software, esses números não servem para avaliar fluidez e não comparam
o efeito da tarefa. Servem apenas para registrar o cenário.

**Pendência:** a meta de 144 FPS em combate e em preparação ainda precisa ser conferida em
máquina com GPU e monitor de 144 Hz. Nessa conferência, registre:
- o valor de `fps` / `p95` / `p99` do monitor da GRI-22 antes e depois, em preparação e combate;
- as velocidades 1× e 2×;
- o navegador e a frequência do monitor.

## 4. Como reproduzir

```sh
pnpm atlas:fire --check                   # atlas commitados = gerador; total < 30 MiB
node docs/evidence/gri-24/compare.mjs     # comparação quadro a quadro + folhas
docker run --rm --ipc=host -v <checkout>:/work -v <dir com node_modules/playwright>:/pw \
  -v <saída>:/out -v <checkout>/docs/evidence/gri-24:/gri24:ro -e GF_LABEL=after \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /gri24/run-in-docker.sh
```

Para o "antes", monte um checkout da `main` em `/work` com `GF_LABEL=before`.

A prévia do Opex (build de produção) não foi conferida nesta etapa. `game-check.mjs` importa
módulos pelo servidor de desenvolvimento e serve só para o dev.
