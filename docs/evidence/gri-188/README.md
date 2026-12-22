# GRI-188 · Templo Celestial e Vazio Abissal

Em **Jogar → Aventura**, escolha tamanho **Pequena** e informe a seed. Para reproduzir só os especiais, use `/?preview=expedition`, Maximus, **Grupo completo → Antessala → E → Enfrentar**. Os chefes e golpes variam por andar. As seeds abaixo são do primeiro andar.

| Masmorra | Prévia dos especiais | Jornada integral | Anfitrião | Convidado |
|---|---|---|---|---|
| Templo Celestial | `1483` · Serafim, Égide e Juízo da Luz | [6910 solo](solo/6910.mp4) | [6910 J1](dupla/6910.mp4) | [6910 J2](dupla/6910-j2.mp4) |
| Vazio Abissal | `1327` · Devorador, Colapso e Ondas | [4788 solo](solo/4788.mp4) | [4788 J1](dupla/4788.mp4) | [4788 J2](dupla/4788-j2.mp4) |

## O que foi exercitado

- `AdventureA13Journey.browser.test.cjs`: quatro expedições contínuas gravadas em Chromium, Canvas, 1366 × 768, comprimidas em H.264 sem cortes. Dracula percorre o mapa com comandos de movimento, combate os guardas, abre o tesouro, recolhe o saque, vende e compra, equipa, recruta e convoca o grupo. Na dupla, Frank entra pelo segundo navegador. O piloto usa a planta para decidir o caminho. A URL habilita a prévia, mas o percurso não usa os atalhos, alterações de saldo, teleporte ou morte forçada. A vitória libera a recompensa e a escada; após a descida, o anfitrião recarrega o jogo e continua sozinho ou reúne o grupo. O teste exige o mesmo tema e o aliado recrutado ativo no segundo andar. Os PNGs `*-retomada-*` mostram o retorno de cada cliente.
- `AdventureA13Coop.browser.test.cjs`: na seed `42`, compara a planta e as espécies, disputa o mesmo baú e a mesma oferta e fecha o canal de estado do convidado. Após reconectar, verifica oferta, abertura, ouro e cópias de itens. Este diagnóstico isolado posiciona o grupo, congela os monstros e fornece o preço da oferta. [Templo](Templo%20Celestial-reconectado.png) · [Vazio](Vazio%20Abissal-reconectado.png).
- `AdventureA12Resume.browser.test.cjs`: na prévia dos especiais, salva e recarrega durante o aviso e compara plano, espécie, preparação, posição na rotação, tempo restante e parcela da proteção. [Serafim](seraph-retomado.png) · [Devorador](devourer-retomado.png).
- `AdventureA12Visual.browser.test.cjs`: seed `42`, exploração e reinício após derrota induzida. No Vazio, enquadra a passarela. Referências em movimento: [Torre](torre/torre.mp4), [Masmorra](canvas/Masmorra.mp4), [Templo](canvas/Templo%20Celestial.mp4), [Vazio](canvas/Vazio%20Abissal.mp4) e [WebGL](webgl/). As jornadas e referências precedem o acabamento final das portas e a redução da opacidade dos selos. As medições finais em Canvas usam a arte atualizada.
- `DungeonThemes.test.ts`: mil seeds por tamanho e tema novo, além das contingências. Verifica acessos, bifurcação, rota alternativa, portão, espaço de passagem, spawns, tesouros, máscaras e normais. `AdventureA13Warnings.test.ts` verifica núcleos simultâneos, paralelismo e recorte nas duas orientações. `AdventureBossResume.test.ts` cobre restauração, escudo de outra origem e movimento contrário à atração.

- `AdventureA13Gravity.browser.test.cjs`: [anfitrião](gravidade/gravity.mp4) e [convidado](gravidade/gravity-j2.mp4). A prévia posiciona o grupo e seleciona o Colapso na rotação. Com o convidado parado, a distância caiu de 138,24 para 133,24 px. Com a tecla D pelo segundo cliente, subiu para 256 px antes do impacto, fora do raio de 160 px. O contato físico começava em 116,48 px: um ensaio anterior a 110 px já encostava no corpo e bloqueou a atração.

## Validação local

`pnpm test --maxWorkers=4 --testTimeout=180000`: 8.454 testes passaram e 74 foram ignorados. Passaram também TypeScript, build de produção, inventário público e de distribuição, os três exportadores com `--check` e as 24 miniaturas da Torre (script executado no container). A regeneração manteve os arquivos anteriores de `public/assets` sem diferenças em relação à base Git.

## Desempenho

Chromium headless em Linux, sem GPU física, 1366 × 768, vídeo ativo. `AdventureA13Metrics` mede intervalos de `requestAnimationFrame`, descarta os dez primeiros e usa os sessenta seguintes. Cada célula mostra **FPS / média em ms / p95 em ms**. A exploração foi amostrada na entrada; a luta começa no primeiro aviso do chefe. A amostra final de Canvas foi feita sem exportações ou transcodificação concorrentes.

| Tema e gravação | Canvas: exploração | Canvas: combate | WebGL SwiftShader: exploração (seed 42) |
|---|---:|---:|---:|
| [Masmorra](combate/42.mp4) | 60,6 / 16,5 / 19,4 | 26,0 / 38,4 / 77,5 | 3,07 / 325,3 / 503,5 |
| [Templo](combate/1483.mp4) | 60,9 / 16,4 / 20,1 | 59,8 / 16,7 / 19,3 | 0,98 / 1024,7 / 1388,5 |
| [Vazio](combate/1327.mp4) | 60,7 / 16,5 / 20,6 | 27,8 / 36,0 / 91,1 | 0,70 / 1424,8 / 2007,8 |

Repetição em SwiftShader com as mesmas seeds da coluna Canvas e sem gravar vídeo (`WEBGL=1`, sem `ADVENTURE_SHOTS`):

| Tema | Exploração | Combate |
|---|---:|---:|
| Masmorra | 3,66 / 273,1 / 481,9 | 4,31 / 231,8 / 402,4 |
| Templo | 5,32 / 187,9 / 216,2 | 5,05 / 197,9 / 260,6 |
| Vazio | 1,86 / 537,3 / 1468,5 | 4,62 / 216,2 / 298,4 |

A meta de 60 FPS não se manteve em combate no Vazio e na referência em Canvas. As amostras curtas variaram com a carga do host. O WebGL por software teve custo elevado nos três mapas. A execução com aceleração física permanece sem medição.

## Reprodução dos testes de navegador

Com `pnpm dev-nolog` ativo, exporte `PREVIEW_URL` com a URL local, `CHROMIUM_GUEST=1` e, para gravar, `ADVENTURE_SHOTS` com uma pasta independente por execução. No ambiente de validação, o Chromium foi executado em `mcr.microsoft.com/playwright:v1.65.1-noble` porque falta `libnspr4.so` no host. `LOCAL_SIGNAL=1` substitui a sinalização por troca de SDP local entre páginas; estado, movimento e comandos passam pelo WebRTC real. Esta execução não valida o serviço externo de sinalização ou TURN.

```sh
pnpm exec node --test __tests__/game-adventure/AdventureA13Journey.browser.test.cjs
LOCAL_SIGNAL=1 pnpm exec node --test __tests__/game-adventure/AdventureA13Journey.browser.test.cjs
LOCAL_SIGNAL=1 pnpm exec node --test __tests__/game-adventure/AdventureA13Coop.browser.test.cjs
LOCAL_SIGNAL=1 pnpm exec node --test __tests__/game-adventure/AdventureA13Gravity.browser.test.cjs
pnpm exec node --test --test-name-pattern='Templo|Vazio' __tests__/game-adventure/AdventureA12Resume.browser.test.cjs
pnpm exec node --test __tests__/game-adventure/AdventureA13Tower.browser.test.cjs
pnpm exec node --test __tests__/game-adventure/AdventureA13Metrics.browser.test.cjs
WEBGL=1 pnpm exec node --test --test-name-pattern='Masmorra|Templo|Vazio' __tests__/game-adventure/AdventureA12Visual.browser.test.cjs
```
