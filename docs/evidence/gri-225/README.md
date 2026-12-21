# GRI-225 · Ataque automático dos heróis corpo a corpo

Heróis corpo a corpo (classificados pelo `baseAttackRange` do perfil registrado) atacam sozinhos o inimigo no alcance básico. A mira manual escolhe entre os alvos válidos. No desktop, o mouse apontado para o vazio não segura o ataque; no toque, o direcional de mira apontado para fora segura, e soltá-lo devolve o automático. Regras em [game-adventure.md](../../../aicontext/game-adventure.md#ataque-automático-corpo-a-corpo).

## Navegador

`AdventureMeleeAutoAttack.browser.test.cjs` entra na Aventura com Maximus, prende um esqueleto parado e resistente ao lado do herói e lê cada golpe pelo evento `afterAttack` do próprio jogo, com o instante do relógio de combate (`combatClock.nowMs`), a orientação e o alvo. Em cada fase confere também o dano que o esqueleto recebeu **do herói** (`damage-taken` com o atacante) e a vida que ele realmente perdeu. Nos casos positivos, golpes, dano do herói e perda de vida são positivos. Nos casos bloqueados, não há golpe nem dano do herói. O direcional de mira do toque é operado por eventos de toque reais no canvas (`Input.dispatchTouchEvent`, como em `Touch.browser.test.cjs`), e o comando amostrado é conferido após cada gesto.

| Cenário | Leitura | Captura |
|---|---|---|
| Desktop, cursor fora do canvas | golpes em 732 e 1748 ms, virado para a direita; dano do herói 30,6 = vida perdida | [desktop-sem-mira](desktop-sem-mira.png) |
| Desktop, mouse no vazio (`aimX -1`, `aimSource mouse`) | golpes em 3776, 4794 e 5636 ms, virado para o esqueleto; dano 40,4 = vida perdida | [desktop-mouse-vazio](desktop-mouse-vazio.png) |
| Desktop, caminhando para a esquerda ainda no alcance | virado para o esqueleto, alvo mantido | [desktop-caminhando-para-longe](desktop-caminhando-para-longe.png) |
| Desktop, fora do alcance | 0 golpes, 0 dano, 0 vida perdida | [desktop-fora-do-alcance](desktop-fora-do-alcance.png) |
| Toque, direcional de mira solto | golpes em 550 e 1719 ms; dano 27,6 = vida perdida | [toque-solto](toque-solto.png) |
| Toque, mira para fora (`aimX -1`, `aimSource touch`) | 0 golpes, 0 dano, 0 vida perdida, sem alvo | [toque-mira-fora](toque-mira-fora.png) |
| Toque, mira no esqueleto (`aimX 1`, `aimSource touch`) | 3 golpes; dano 46,2 = vida perdida | — |
| Toque, soltura real do polegar (`aimX 0`) | 2 golpes; dano 31,3 = vida perdida | — |
| Cooperativo, convidado Grok sem mira | o anfitrião escolhe o esqueleto para o convidado; golpes e 45,0 de dano do convidado | [coop-convidado](coop-convidado.png) |
| Cooperativo, convidado mira para fora pelo toque | 0 golpes e 0 dano do convidado, sem alvo (a vida perdida vem do Maximus do anfitrião, ao lado) | — |
| Cooperativo, convidado solta o direcional | 3 golpes e 77,8 de dano do convidado | — |

Gravações: [melee-desktop.webm](melee-desktop.webm) e [touch-melee.webm](touch-melee.webm).

## Vitest

`AdventureCombatFlow.test.ts` cobre, pelo `AdventureController` real: Maximus sem mira, mirando, com mouse e toque para fora; alcance exato e um pixel além; todos os heróis do catálogo exceto Saulo e Dranho conforme a classificação original (corpo a corpo atacam e viram, à distância não; nenhum projétil); retenção do alvo automático, troca pela mira, cobertura e morte; soltura revalidada (toque para fora descarta, mouse no vazio não, saída do alcance descarta); soltura real sem mock de `landAttack` (a vítima perde vida e todo `damage-taken` vem do herói; com toque para fora, nenhum dano); golpe pendente que não acerta o alvo antigo nem passa ao novo quando o mouse escolhe outro inimigo; Saulo sem alvo automático, com Toxic Overdrive provocando só o alvo da mira; Mordred, Dracula, Fandral e Rukia só conjuram sozinhos com inimigo no alcance básico e mantêm a investida distante pela mira; Maximus conjura sem alvo; Laherce continua exigindo mira; painel aberto bloqueia. `AdventureRules.test.ts` cobre `nearestTarget`/`autoReachable` (limite, cobertura, desempate por ID, retenção). `AdventureTouch.test.ts` cobre a origem da mira (mouse, direcional ativo, solto) e `AdventureMultiplayer.test.ts`, a validação de `aimSource` e a revisão `aim-1`.

## Classificação conferida

Pelo `heroRange(profile.baseAttackRange)` de cada piloto, conferida em `AdventureCombatFlow.test.ts` (corpo a corpo atacam sem mira, à distância não): os corpo a corpo seguem o automático, os à distância (Laherce, Megumin, Helyna e demais atiradores e conjuradores) seguem só a mira. Saulo e Dranho ficam fora por não terem ataque básico comum.

## Reprodução

```sh
pnpm dev-nolog --host 127.0.0.1 --port 18225 --strictPort
W=$PWD; docker run --rm --name gri225-melee-$$ --network host --ipc=host -v "$W:$W" -w "$W" \
  -e PREVIEW_URL=http://127.0.0.1:18225 -e CHROME_PATH=/ms-playwright/chromium-1255/chrome-linux64/chrome \
  -e ADVENTURE_SHOTS=docs/evidence/gri-225 -e LOCAL_SIGNAL=1 -e CHROMIUM_GUEST=1 \
  mcr.microsoft.com/playwright:v1.65.1-noble node --test __tests__/game-adventure/AdventureMeleeAutoAttack.browser.test.cjs
```

O caso cooperativo abre o convidado sempre no Chromium (o direcional usa toques CDP), mesmo sem `CHROMIUM_GUEST`; com `LOCAL_SIGNAL=1` apenas, ele também passa.

Ambiente: Linux, Chromium 1255 da imagem `mcr.microsoft.com/playwright:v1.65.1-noble`, Canvas (`--disable-webgl`), qualidade Econômica, 1366 × 768. O direcional de toque é acionado pelo próprio `AdventureTouchInput` (`start`/`update`/`end`) com uma base simulada.

## Pendências

- O alvo automático na habilidade de deslocamento (Mordred) foi conferido só no Vitest, sem captura.
- O cooperativo usou sinalização local (`LOCAL_SIGNAL`) com canais WebRTC reais; o Soketi compartilhado não foi exercitado.
- Aparelhos físicos (iOS e Android), retrato e paisagem reais e o renderizador WebGL não foram conferidos.
