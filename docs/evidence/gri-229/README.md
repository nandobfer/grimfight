# GRI-229 · Nevasca do Skeleton Cryomancer nos dois modos

A Frost Barrage saiu. A Nevasca (`CryomancerBlizzard`) é a única habilidade do Criomante na Torre e na Aventura: mesma execução (`TowerMonsterAbility`), disparada pela barra cheia de mana, com dano de frio crescendo só com o poder de habilidade e congelamento por `bind`. Regras em [game-monsters.md](../../../aicontext/game-monsters.md#skeletoncryomancer) e [game-adventure-combat.md](../../../aicontext/game-adventure-combat.md#nevasca-do-criomante).

## Navegador (Aventura, solo)

`AdventureCryomancer.browser.test.cjs` entra na Catedral Congelada (seed 42, masmorra pequena, Maximus), afasta os outros inimigos, põe o herói a 120 px do Criomante e lê pelo próprio jogo: o evento `cast` (com a mana e o clipe no instante da conjuração), o aviso exposto em `control.warning`, o dano recebido do Criomante e o congelamento do herói. Medições em [cryomancer-solo.json](cryomancer-solo.json).

| Leitura | Resultado |
|---|---|
| Mana antes do contato (andar novo) | 100 / 100 |
| Primeira conjuração | 33 ms após o contato, antes de qualquer ataque básico, clipe `skeleton_cryomancer-casting-right` |
| Mana no início de cada conjuração | 0 (barra gasta ao começar) |
| Intervalo entre conjurações | 3998, 4000, 3999 e 4000 ms (alvo do plano: ~4 s) |
| Aviso | círculo no ponto do herói no início da conjuração; um aviso por conjuração |
| Impacto | dano do Criomante e congelamento no mesmo quadro em que o aviso termina, a cada conjuração |

| Aviso | Impacto |
|---|---|
| [nevasca-aviso](nevasca-aviso.png) | [nevasca-impacto](nevasca-impacto.png) |

Gravação: [cryomancer-solo.webm](cryomancer-solo.webm).

## Vitest

- `CryomancerBlizzard.test.ts` (Torre): única habilidade, conjurada pela barra cheia vinda da regeneração; frio e congelamento a cada inimigo dentro do círculo, uma vez, no impacto; círculo fixo onde foi anunciado (quem sai escapa, quem entra é atingido), mesmo com a morte do primeiro alvo; dano só pelo poder de habilidade; barra cheia mantida sem alvo válido e com o Criomante congelado; ataque básico chega ao impacto antes do aviso; golpe letal que enche a barra não conjura; cópias invocadas conjuram a mesma Nevasca.
- `CryomancerBlizzardBalance.test.ts`: dano original no perfil original, proporcional só ao poder de habilidade efetivo, multiplicador de andar ou dificuldade aplicado uma vez, resultado finito e não negativo, mana da Aventura coerente.
- `AdventureCryomancer.test.ts`: primeira Nevasca do andar novo antes do ataque básico; regeneração só em combate e intervalos de cerca de quatro segundos; nada em patrulha, busca ou retorno; alcance próprio além do básico; porta fechada bloqueia; uma área por grupo; congelar o Criomante ou afastar o grupo cancela sem impacto atrasado.
- `AdventureCryomancerResume.test.ts`: retomada com o mesmo círculo e o tempo restante, sem gastar mana nem repetir impacto; mana gravada preservada e `cooldown` legado ignorado; congelado no save não retoma; fragmentos `barrage` de saves antigos descartados.
- `SkeletonCryomancerRigAtlas.test.ts`: a Nevasca toca o clipe de conjuração na direção do alvo, mantém pose e alvo durante o clipe mesmo com a queda do alvo e acerta uma vez, sem shards; alternância `attacking1`/`attacking2` e impacto do básico preservados.

## Reprodução

```sh
pnpm dev-nolog --host 127.0.0.1 --port 18229 --strictPort
W=$PWD; docker run --rm --name gri229-cryo-$$ --network host --ipc=host -v "$W:$W" -w "$W" \
  -e PREVIEW_URL=http://127.0.0.1:18229 -e CHROME_PATH=/ms-playwright/chromium-1255/chrome-linux64/chrome \
  -e ADVENTURE_SHOTS=docs/evidence/gri-229 \
  mcr.microsoft.com/playwright:v1.65.1-noble node --test __tests__/game-adventure/AdventureCryomancer.browser.test.cjs
```

Ambiente: Linux, Chromium 1255 da imagem `mcr.microsoft.com/playwright:v1.65.1-noble`, Canvas (`--disable-webgl`), qualidade Econômica, 1366 × 768.

## Pendências

- Torre Infinita e cooperativo conferidos só no Vitest, sem captura no navegador.
- O aviso "Falha ao salvar" visível nas capturas apareceu na execução em que o teste altera a vida do herói para 10⁹; não foi investigado.
- `MonsterContracts.test.ts › documents monster systems without numeric balance contracts` já falha na base (a data da "Regra do dono" em `aicontext/game-monsters.md`); não foi alterado.
- Aparelhos físicos e o renderizador WebGL não foram conferidos.
