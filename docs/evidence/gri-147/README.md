# GRI-147 · Deathbolt, Life Drain e almas

Base `0b98ff25`. Esquerda: base. Direita: cinco atlas novos. Recorte da arena em 1×, uma amostra a cada quatro passos de 60 Hz.

- [Canvas, templo sem iluminação](canvas.webp) · [WebGL, masmorra](webgl.webp) · [fim do canal em câmera lenta](interruptions.webp).
- [Soltura](release.webp) · [recuperação do aliado](recovery.webp) · [drenagem e círculo](drain.webp) · [morte da vítima](interruption.webp).
- [Traits em Canvas](traits.webp): morte do portador de Death Eater, bônus de Cleric e retorno na posição da morte. O roteiro aplica os traits diretamente para isolar o feedback.

## Reprodução

Use `pnpm dev-nolog --host 127.0.0.1 --port 17147 --strictPort` primeiro na base e depois nesta revisão. Use o mesmo [roteiro](combat-check.mjs) nas duas. No ambiente de captura foi usado Chromium do Playwright 1.65.1 com SwiftShader para WebGL. Com `playwright` instalado externamente em `$PW/node_modules` e `$PW/out` criado, execute para cada par `LABEL MODE` (`before canvas`, `before webgl` na base; `after canvas`, `after webgl`, `traits canvas` nesta revisão):

```sh
docker run --rm --network host -i -v "$PW:/pw" -v "$PW/out:/out" -w /pw mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - "$LABEL" "$MODE" < docs/evidence/gri-147/combat-check.mjs
pnpm exec node docs/evidence/gri-147/preview-check.mjs "$PW/out" # após as cinco execuções
```

Seed 147, Clássico, ações controladas com IA suspensa, animação e Arcade reais. Arthas (420,460), Megumin (540,480), Drainer (250,290), Necromancer (460,260) e esqueleto ferido (330,350). Ataques no início, dreno no passo 52 com disparo pendente, fogo no 86, movimento da vítima no 114, invocação no 132, Alto → Econômico → Normal nos passos 168 e 184, velocidade dupla no 200, morte no 212 e descarte no 228.

## Medidas

Dados brutos: [Canvas](canvas.json) e [WebGL](webgl.json). `flights`: passo, índice do dono, centro físico x/y, diâmetro, sprite x/y, escala e FPS. `events`: passo, índice da unidade, valor, tipo, origem e perda de vida (curas usam `heal`). `samples`: passo, canalização, alvo, x/y do Drainer, x do aliado e da vítima, x/y do Necromancer, sprites visíveis e acumulados dos efeitos observados, luzes da cena, y da vítima e vida do aliado.

O Drainer solta no passo 66: centro físico (223,714; 263,714) e sprite antigo (254,714; 294,714). O novo pivô acompanha o centro. A comparação usa tolerância de 10⁻⁹ px somente para posições de voo. Compara exatamente os passos, donos, diâmetros, eventos, vida do aliado e estado final do gerador Phaser. Os contatos ocorrem nos passos 101 e 126; pulsos e curas no 52, 96, 141 e 186. A vítima se move e as duas âncoras são verificadas a cada passo até a interrupção. Nenhum dos sprites observados resta na cena após o descarte, e `perRoundFx` termina vazio.

Tempo de `game.step` nos passos 60–199, em ms (mediana / p95):

| Renderizador | Base | GRI-147 |
|---|---:|---:|
| Canvas | 0,9 / 4,9 | 0,5 / 1,3 |
| WebGL via SwiftShader | 6,1 / 61,3 | 1,1 / 6,0 |

Leituras locais com carga variável, sem sincronização de GPU. Na [execução concorrente](concurrent-canvas.json) com testes, exportação e outras capturas, Canvas marcou 0,9 / 49,8 ms; a tabela usa a repetição isolada. Os números não demonstram ganho de FPS. O pico de sprites observados passou de 3 a 9 (a base desenhava o feixe em Graphics). Pico e saldo final de luzes da cena se mantiveram em 0/0 no Canvas e 7/1 no WebGL.

## Validações

`pnpm atlas:fx --check` e `pnpm build-nolog` passaram. Vitest: 301 testes de exportação, modificadores e cena, mais 836 testes de FX e esqueletos. O `tsc --noEmit` global acusa 35 declarações sem uso e a resolução de `@mui/types` em arquivos fora da alteração. A avaliação estética final cabe à revisão da prévia jogável.

## Pré-carga

| Atlas | RGBA (bytes) | Folhas |
|---|---:|---|
| Deathbolt | 281.000 | [1×](deathbolt-1.png) · [4×](deathbolt-4.png) |
| Extração | 393.680 | [1×](vital-drain-source-1.png) · [4×](vital-drain-source-4.png) |
| Pulso | 108.000 | [1×](vital-drain-pulse-1.png) · [4×](vital-drain-pulse-4.png) |
| Absorção | 461.824 | [1×](vital-drain-receiver-1.png) · [4×](vital-drain-receiver-4.png) |
| Almas | 317.376 | [1×](soul-particles-1.png) · [4×](soul-particles-4.png) |

O inventário da base já incluía as migrações até a GRI-146. O total de atlas passou de 57.712.308 para 59.274.188 bytes (55,04 → 56,53 MiB), acima da referência histórica de 30 MiB. Acréscimo bruto de 1.561.880 bytes e líquido de 906.520 bytes descontando a folha retirada. Valores de textura decodificada, sem overhead do driver. Para repetir as folhas use `pnpm atlas:fx --check --only <id> --sheet docs/evidence/gri-147`.

Busca por `deathbolt`, `particles/deathbolt.png` e `death_particles` em código, testes, scripts, inventário e fontes de arte: só o projétil e o Preloader consumiam a folha avulsa `public/assets/particles/deathbolt.png`. A chave de paleta do Necromancer e registros históricos de rede não carregam textura. Removida a folha de 640 × 256 (655.360 bytes RGBA, 67.616 bytes PNG) e sua carga manual. `death_particles.png` segue com uma carga para `DeathSkullFx` e `Xfx`. O registro carrega cada um dos cinco atlas uma vez. Os atlas preexistentes permanecem intactos, inclusive o círculo.
