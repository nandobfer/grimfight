# GRI-234 · Ataque automático para todos os heróis

O ataque automático da [GRI-225](../gri-225/README.md) vale agora para todos os heróis controlados por jogadores, no solo e no cooperativo. A mudança de regra foi retirar a condição corpo a corpo de `AdventureController.autonomous`. Regras em [game-adventure.md](../../../aicontext/game-adventure.md#ataque-automático).

## Navegador

`AdventureRangedAutoAttack.browser.test.cjs` usa Laherce contra esqueletos parados e resistentes, a 130 px (alcance de 256 px; corpo a corpo, 64 px). As fases são medidas pelo **relógio de combate** (`combatClock.nowMs`): em máquina carregada, o tempo de parede avança muito mais que o jogo, e uma fase sem disparos poderia passar só por falta de tempo. Nas fases bloqueadas, o combate avançou entre 1,6 e 2,5 s, mais que o intervalo de cerca de 1 s entre disparos. O roteiro lê os disparos na soltura, o dano recebido **do herói** e a vida realmente perdida, e espera os projéteis anteriores terminarem antes de medir um bloqueio.

| Cenário | Mira (`x, y, origem`) | Disparos | Dano do herói = vida perdida | Captura |
|---|---|---|---|---|
| Desktop, cursor fora do canvas | nula | 3 | 71,6 | [desktop-sem-mira](desktop-sem-mira.png) |
| Desktop, mouse no vazio | `-1, 0, mouse` | 3, virado para o alvo | 143,6 | [desktop-mouse-vazio](desktop-mouse-vazio.png) |
| Desktop, mira em outro inimigo | `-1, 0, mouse` | 3, todos no escolhido | 76,2 no escolhido, 0 no outro | [desktop-mira-outro](desktop-mira-outro.png) |
| Desktop, recuando | nula | atacando, virado para o alvo, em movimento | — | [desktop-recuando](desktop-recuando.png) |
| Desktop, mochila aberta | — | 0 | 0 | — |
| Desktop, mochila fechada de novo | nula | 4 | 122,4 | — |
| Desktop, a 276 px (além do alcance) | nula | 0 | 0 | [desktop-fora-do-alcance](desktop-fora-do-alcance.png) |
| Porta fechada, alvo a 144 px | nula | 0 | 0 | [desktop-porta-fechada](desktop-porta-fechada.png) |
| Mesma porta aberta | nula | 3 | 122,3 | [desktop-porta-aberta](desktop-porta-aberta.png) |
| Toque, direcional direito solto | nula | 3 | 72,3 | [toque-solto](toque-solto.png) |
| Toque, mira para fora | `-1, 0, touch` | 0, sem alvo | 0 | [toque-mira-fora](toque-mira-fora.png) |
| Toque, mira no inimigo | `1, 0, touch` | 3 | 129,8 | — |
| Toque, direcional solto de novo | nula | 3 | 92,8 | — |
| Toque, só o direcional esquerdo | nula | atacando, virado para o alvo ao recuar | — | [toque-andando](toque-andando.png) |
| Coop, convidado fora do alcance | nula | 0 | 0 | — |
| Coop, convidado sem mira | nula | 3 | 69,3 | [convidado](coop-convidado.png), [anfitrião](coop-anfitriao.png) |
| Coop, convidado mira em outro | `0, -1, mouse` | 3, todos no escolhido | 149,8 | — |
| Coop, convidado mira para fora | `-1, 0, touch` | 0 | 0 | — |
| Coop, convidado solta | nula | 3 | 136,5 | — |
| Coop, mochila do convidado aberta | — | 0 | 0 | — |

No cooperativo, as medidas são do anfitrião, filtradas pelo atacante. O Maximus do anfitrião fica a 66 px do alvo, fora do próprio alcance de 64 px, e por isso a vida perdida coincide com o dano do convidado. O roteiro também compara as duas telas quadro a quadro, pela sequência do snapshot: mesmo esqueleto (pelo ID), mesma vida logo após o convidado aplicar o quadro, alvo replicado de Laherce e cada flecha básica dele (pelo ID do projétil), desenhada sem corpo físico no caminho até o alvo. Na repetição feita na revisão, foram 66 quadros em comum, com 79,85 de vida perdida nas duas telas e 3 flechas; as capturas são da primeira execução.

`toque-andando.png` é tirada pelo menos meio segundo depois da medição; nela o herói já caminhou para fora do alcance.

Gravações: [desktop](ranged-desktop.webm), [toque](touch-ranged.webm) e [cooperativo, tela do convidado](touch-ranged-coop-j2.webm). O roteiro também grava a porta e a tela do anfitrião, não versionadas pelo tamanho.

`AdventureMeleeAutoAttack.browser.test.cjs` (GRI-225) passou como regressão nos 3 cenários. Os gestos comuns aos dois roteiros estão em `autoAttackBrowser.cjs`.

## Vitest

`AdventureCombatFlow.test.ts` exercita o `AdventureController` real: as cinco situações de mira com Maximus, Laherce e Megumin; limite de alcance; retenção e troca de alvo; tela, parede e porta; painel e comando ausente; soltura revalidada; guarda isolado; flecha em voo; mana cheia; Freud, Dranho, Saulo e Helyna; e o convidado à distância por pacotes no `AdventureReplication`. `AdventureRules.test.ts` mantém o desempate por ID e os limites de `nearestTarget`.

Provas por mutação:

- Devolver a restrição corpo a corpo derruba 46 testes.
- Zerar o vetor da mira manual do convidado derruba o teste do convidado.
- Anular o dano do pulso de Dranho ou manter o progresso ao trocar de alvo derruba o teste dele.
- Impedir a flecha humana de Helyna nas posturas frontal e intermediária, deixar o corpo dela desabilitado, parado ou fora da linha, tirar o dano dela, ou anular o dano da clivagem do urso, derruba os testes dela.
- No navegador, mostrar ao convidado metade do dano ou omitir a flecha derruba o cenário cooperativo.

## Classificação conferida

Cada herói atacou sozinho uma vez, sem mira, em `AdventureCombatFlow.test.ts`.

- **Corpo a corpo (21), sem projétil:** maximus, mordred, lizwan, grok, arthas, frank, dracula, rukia, ymir, lalatina, fandral, ragnaros, clover, iago, edno, statikk, rokmora, chichi, silvia, antonio, sorita.
- **À distância (18), com o disparo próprio:** laherce, megumin, jadis, vania, banguela, reno, freud, yue, robilton, lucio, nala, maricuri, zairon (acerta o alvo diretamente), helyna (na forma humana), melo, jacrost, melisandre, rodolfo.
- **Sem ataque básico:** Saulo não recebe alvo automático; Dranho recebe e canaliza parado.

## Reprodução

```sh
pnpm dev-nolog --host 127.0.0.1 --port 18234 --strictPort
W=$PWD; docker run --rm --name gri234-ranged-$$ --network host --ipc=host -v "$W:$W" -w "$W" \
  -e PREVIEW_URL=http://127.0.0.1:18234 -e CHROME_PATH=/ms-playwright/chromium-1255/chrome-linux64/chrome \
  -e ADVENTURE_SHOTS=docs/evidence/gri-234 -e LOCAL_SIGNAL=1 -e CHROMIUM_GUEST=1 \
  mcr.microsoft.com/playwright:v1.65.1-noble node --test __tests__/game-adventure/AdventureRangedAutoAttack.browser.test.cjs
```

Ambiente: Linux, Chromium 1255, Canvas (`--disable-webgl`), qualidade Econômica. Seed 42 no solo e 182 no cooperativo. Desktop e cooperativo em 1366 × 768, toque em 844 × 390.

## Limites

- O toque foi emulado: viewport de celular e eventos de toque no canvas, sem aparelho físico nem retrato.
- O cooperativo usou sinalização local (`LOCAL_SIGNAL`) com WebRTC real; o Soketi compartilhado não foi exercitado.
- WebGL não foi conferido.
- Dranho, Helyna, Freud e Saulo foram conferidos só no Vitest, sem captura.
