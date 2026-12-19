# GRI-156 · Templo Celestial

Na preparação, selecione **Debug → Arena → Templo Celestial**, escolha a seed `42` e aplique. Alterne para `73` e volte a `42`. O piso e as fases iniciais voltam à composição original. A Masmorra continua sendo a arena inicial.

## Capturas do jogo

Os índices 0, 1 e 2 nos nomes representam Clássico, Ampliado e Retangular. `idle` é preparação e `fight` é combate. No Canvas, cada par tem versões em 1280 × 720, 360 × 800, 390 × 844 e 844 × 390; o sufixo é a largura. O WebGL foi exercitado no desktop.

| Tabuleiro | Canvas | WebGL | Toque emulado |
|---|---|---|---|
| 5×5 | [Preparação](canvas-0-idle-1280.jpg) · [Combate](canvas-0-fight-1280.jpg) | [Preparação](webgl-0-idle-1280.jpg) · [Combate](webgl-0-fight-1280.jpg) | [Retrato](canvas-0-idle-360.jpg) · [Paisagem](canvas-0-fight-844.jpg) |
| 7×7 | [Preparação](canvas-1-idle-1280.jpg) · [Combate](canvas-1-fight-1280.jpg) | [Preparação](webgl-1-idle-1280.jpg) · [Combate](webgl-1-fight-1280.jpg) | [Retrato](canvas-1-fight-390.jpg) · [Paisagem](canvas-1-idle-844.jpg) |
| 9×8 | [Preparação](canvas-2-idle-1280.jpg) · [Combate](canvas-2-fight-1280.jpg) | [Preparação](webgl-2-idle-1280.jpg) · [Combate](webgl-2-fight-1280.jpg) | [Retrato](canvas-2-fight-360.jpg) · [Paisagem](canvas-2-idle-844.jpg) |

Compare [Templo](canvas-2-celestial-temple.jpg), [Catedral](canvas-2-frozen-cathedral.jpg), [Trono](canvas-2-infernal-throne.jpg) e [Masmorra](canvas-2-dark-dungeon.jpg). A luz no templo vem dos recortes e da cena. A Masmorra conserva o tratamento do brilho legado; nos dois cenários, os cantos não exibem um segundo halo atrás dos estabelecimentos. O templo não adiciona chamas ou luzes globais.

### Revisão 1 — céu e relógio

- **F1:** montanhas, horizonte iluminado e bancos de nuvens ocupam os vãos laterais [mesmo sem atmosfera](canvas-2-static.jpg). A camada móvel atravessa o vão interno de 24 px do rig da esquerda para a direita. Os balaústres terminam antes dessa abertura. O teste compara o deslocamento dos pixels nas 16 transições, incluindo a volta ao início. [Clássico em 360 × 800](canvas-0-idle-360.jpg).
- **F2:** o primeiro painel superior tem fundo azul escuro e a ornamentação fica abaixo dos dígitos. Combate em 844 × 390: [Clássico](canvas-0-fight-844.jpg), [Ampliado](canvas-1-fight-844.jpg), [Retangular](canvas-2-fight-844.jpg).
- Para repetir apenas as capturas de preparação, combate e arquitetura estática, use `REVIEW=1` nos comandos de `capture.cjs` em `canvas` e `webgl`. Vídeos, medições, perfis e interações abaixo são registros da rodada inicial, anteriores à revisão da arte.

Perfis: [Econômico](canvas-2-low.jpg), [Normal](canvas-2-normal.jpg), [Alto](canvas-2-high.jpg). Na preparação, observe a balança e a placa de caneca; em combate, compare [a invocação](canvas-2-summon.jpg) com [o mesmo cenário em WebGL](webgl-2-summon.jpg).

## Peças e interações

[Detalhes ampliados](details.png) · [Mouse](video-2.webm) · [Toque](touch-2.webm) · [Auditoria com mouse](video-actions.json) · [Auditoria com toque](touch-actions.json)

O roteiro compra uma unidade, guarda outra equipada na taverna com a bolsa fechada, abre o relicário e vende uma terceira com a bolsa aberta. Confere a contagem e a identidade do equipamento, sua visibilidade e o slot após o voo. Em seguida, troca do Trono para o Templo com duas entregas em curso e mostra as fases da tampa. As gravações usam Canvas, com redução temporária da velocidade durante depósitos e abertura. O toque é via Chromium e CDP, em contexto descartável.

Nos dois registros, ouro 50 → 49 → 50, reserva 2 → 3 e bolsa 4 → 5 → 6. Cada equipamento gerou um depósito. O primeiro ficou oculto com a bolsa fechada e o segundo ocupou o índice 5 dos componentes na bolsa aberta. A primeira captura com mouse excedeu a espera pelo voo sob carga; a repetição completa passou. Os WebM foram compactados em VP9 a 15 quadros/s, mantendo duração e resolução.

Os oito cenários filtrados por `celestial-temple` passaram no Chromium com o atlas final. Incluem toque nos três controles, [arraste na última casa](2-drag-390.jpg), troca entre extremos ocupados com loja aberta após redimensionamento, falha de validação com preservação da sala e duas entregas simultâneas nos três tamanhos. A projeção usa as bases desenhadas para verificar os alvos, placas, preço, moeda, contador e destino de voo.

Na execução completa, 43 dos 44 casos passaram. O outro encontrou `EACCES` ao sobrescrever `0-drag-1280.jpg` com outro usuário do contêiner. Repetido com o usuário da pasta, o cenário passou e gravou as nove capturas. Os seis combates controlados (três tamanhos × dois renderizadores) coincidiram entre os temas em eventos, alvos, dano, resultado e próxima extração aleatória. A troca durante o combate foi bloqueada. Os casos de retomada verificaram ofertas, rerolls e preservação de uma gravação feita em outra aba.

## Atlas e regressão

- [Inventário](../gri-109/inventory.json): 1952 × 1510, 11,24 MiB RGBA adicionais, 62,63 MiB no catálogo. O PNG tem 1.159.622 bytes. Os feixes difusos usam a mesma resolução reduzida da Catedral. Os 33 recortes funcionais têm resolução dupla.
- [SHA-256](sha256.json): comparação binária contra `18327402` sem alterações nos dez PNG/JSON existentes. `CelestialTemple.test.ts` compara os recortes RGBA às fontes, inclusive `dust` de `atmosphere.ts` e `crack` de `floor.ts`. Na Masmorra, `dust0` e `crack0` correspondem a `dust` e `fracture` de `shared/art.ts`.
- O teste de cache intercepta os pedidos e oferece JSON sem peça para URLs antigas sem versão. Os dois renderizadores pediram uma vez cada um dos doze arquivos versionados, abriram partida, aplicaram o Templo pelo debug, exibiram os três controles e iniciaram o combate sem exceção. Ambiente Vite, sem alteração de versão ou implantação em produção.
- `pnpm atlas:arenas --check` passou. Vitest: 224 testes de arena na revisão e 1.021 das suítes relacionadas na rodada inicial. A verificação TypeScript isolada das fontes passou com tipos Node fornecidos fora do projeto. `pnpm exec tsc --noEmit` ainda relata erros em outros módulos, incluindo declarações sem uso em Dracula e Necromancer.

## Medições em preparação, 9×8

Chromium headless, Linux, DPR 1, servidor compartilhado. Cada perfil usa 120 intervalos de `requestAnimationFrame` após aquecimento, em contexto sem gravação. A carga concorrente variou durante a coleta. Os resultados medem o intervalo entre quadros do navegador; não permitem inferir desempenho em GPU dedicada ou celular físico.

| Renderizador | Perfil | FPS | Média (ms) | P95 (ms) | P99 (ms) |
|---|---|---:|---:|---:|---:|
| Canvas | Econômico | 33,2 | 30,1 | 66,7 | 66,7 |
| Canvas | Normal | 40,0 | 25,0 | 50,0 | 50,1 |
| Canvas | Alto | 36,5 | 27,4 | 50,1 | 83,3 |
| SwiftShader | Econômico | 3,9 | 253,5 | 516,7 | 616,6 |
| SwiftShader | Normal | 4,9 | 202,5 | 400,0 | 500,0 |
| SwiftShader | Alto | 1,0 | 964,1 | 1699,9 | 2116,6 |

Cada execução alternou 24 vezes entre temas, seeds e perfis. No retorno, ambas mantiveram uma textura `room:`, 214 texturas e 456 animações. Objetos, sprites, listeners, luzes, timers e tweens retornaram às contagens iniciais. Aplicação do templo: [Canvas](canvas-metrics.json) 2,8–7,3 ms, reaplicação 0,1 ms; [WebGL por software](webgl-metrics.json) 114,8–168,2 ms, reaplicação 0,4 ms. A meta de 60 FPS não foi atingida neste ambiente.

## Reprodução

Na raiz, rode `pnpm dev-nolog --host 127.0.0.1 --port 7656 --strictPort` em outro terminal. O auxiliar usa Docker rootless; em Docker convencional, exporte `CONTAINER_USER=$(id -u):$(id -g)`. Apenas a pasta de evidências é montada para escrita. Use um diretório temporário fora do repositório para Playwright.

```sh
pnpm atlas:arenas --check
pnpm test game-arena
pnpm test game-items game-systems game-scene game-run PlayerTeamBenchFlows CharacterCountFlows CreatureBarsBelowBag
export PW_DIR=$(mktemp -d)
pnpm --dir "$PW_DIR" add playwright-core@1.65.1
dir=docs/evidence/gri-156
sh "$dir/chromium.sh" --test __tests__/game-arena/Arena.browser.test.cjs
sh "$dir/chromium.sh" "$dir/capture.cjs" canvas
sh "$dir/chromium.sh" "$dir/capture.cjs" webgl
sh "$dir/chromium.sh" "$dir/capture.cjs" video 2
sh "$dir/chromium.sh" "$dir/capture.cjs" touch 2
pnpm exec node "$dir/details.cjs"
```
