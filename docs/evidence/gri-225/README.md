# GRI-225 · Ataque automático dos heróis corpo a corpo

Heróis corpo a corpo (classificados pelo `baseAttackRange` do perfil registrado) atacam sozinhos o inimigo no alcance básico. A mira manual escolhe entre os alvos válidos. No desktop, o mouse apontado para o vazio não segura o ataque; no toque, o direcional de mira apontado para fora segura, e soltá-lo devolve o automático. Regras em [game-adventure.md](../../../aicontext/game-adventure.md#ataque-automático-corpo-a-corpo).

## Navegador

`AdventureMeleeAutoAttack.browser.test.cjs` entra na Aventura com Maximus, prende um esqueleto parado e resistente ao lado do herói e lê os golpes pelo evento `afterAttack` do próprio jogo, com o instante do relógio de combate (`combatClock.nowMs`), a orientação e o alvo.

| Cenário | Leitura | Captura |
|---|---|---|
| Desktop, cursor fora do canvas | golpes em 732 e 1747 ms, virado para a direita, alvo = esqueleto | [desktop-sem-mira](desktop-sem-mira.png) |
| Desktop, mouse no vazio (`aimX -1`, `aimSource mouse`) | golpes em 3781, 4631 e 5641 ms, virado para o esqueleto | [desktop-mouse-vazio](desktop-mouse-vazio.png) |
| Desktop, caminhando para longe até sair do alcance | sem alvo e 0 golpes fora do alcance | [desktop-caminhando-para-longe](desktop-caminhando-para-longe.png), [desktop-fora-do-alcance](desktop-fora-do-alcance.png) |
| Toque, direcional de mira solto | golpes em 549 e 1565 ms, virado para a direita | [toque-solto](toque-solto.png) |
| Toque, mira para fora (`aimSource touch`) | 0 golpes em 2 s, sem alvo | [toque-mira-fora](toque-mira-fora.png) |
| Toque, mira no esqueleto e depois solta | golpes nas duas fases | — |
| Cooperativo, convidado Grok sem mira | o anfitrião escolhe o esqueleto como alvo do convidado e aplica os golpes | [coop-convidado](coop-convidado.png) |
| Cooperativo, convidado mira para fora pelo toque | 0 golpes, sem alvo | — |

Gravações: [melee-desktop.webm](melee-desktop.webm) e [touch-melee.webm](touch-melee.webm).

## Vitest

`AdventureCombatFlow.test.ts` cobre, pelo `AdventureController` real: Maximus sem mira, mirando, com mouse e toque para fora; alcance exato e um pixel além; todos os heróis do catálogo exceto Saulo e Dranho conforme a classificação original (corpo a corpo atacam e viram, à distância não; nenhum projétil); retenção do alvo automático, troca pela mira, cobertura e morte; soltura revalidada (toque para fora descarta, mouse não, saída do alcance descarta); Mordred, Dracula, Fandral e Rukia só conjuram sozinhos com inimigo no alcance básico e mantêm a investida distante pela mira; Maximus conjura sem alvo; Laherce continua exigindo mira; painel aberto bloqueia. `AdventureRules.test.ts` cobre `nearestTarget`/`autoReachable` (limite, cobertura, desempate por ID, retenção). `AdventureTouch.test.ts` cobre a origem da mira (mouse, direcional ativo, solto) e `AdventureMultiplayer.test.ts` a validação de `aimSource` e a revisão `aim-1`.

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

Ambiente: Linux, Chromium 1255 da imagem `mcr.microsoft.com/playwright:v1.65.1-noble`, Canvas (`--disable-webgl`), qualidade Econômica, 1366 × 768. O direcional de toque é acionado pelo próprio `AdventureTouchInput` (`start`/`update`/`end`) com uma base simulada.

## Pendências

- O alvo automático na habilidade de deslocamento (Mordred) foi conferido só no Vitest, sem captura.
- O cooperativo usou sinalização local (`LOCAL_SIGNAL`) com canais WebRTC reais; o Soketi compartilhado não foi exercitado.
- Aparelhos físicos (iOS e Android), retrato e paisagem reais e o renderizador WebGL não foram conferidos.
