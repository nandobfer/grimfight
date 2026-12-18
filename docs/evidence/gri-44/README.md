# GRI-44 — Skeleton Pyromancer

Abra `/preview/creature-skeleton_pyromancer` para comparar os visuais e `/preview/creature-pilotos` para ver a família. [Escala real](preview-skeleton-pyromancer-1x.webp) · [2×](preview-skeleton-pyromancer-2x.webp) · [passo a passo](preview-skeleton-pyromancer-stepped.webp) · [impacto](preview-skeleton-pyromancer-impact.webp) · [catálogo](preview-pilotos-1x.webp).

## Referência e animação

Inspeção das quatro direções da folha LPC original (13 colunas; índices iniciais em base zero):

| Ação | Início | Kit |
| --- | ---: | --- |
| Repouso | 286 | Crânio exposto e chifres laranja; roupa incompleta de costas e de perfil. |
| Caminhada | 104 | Chifres, manto vermelho, túnica escura, mangas, punhos e botas. Mãos livres. |
| Ataque | 1 | Mesmo kit da caminhada, gesto com as duas mãos, sem arma. |

O rig mantém o kit completo da caminhada e do ataque inclusive em repouso e canalização. Crânio, ossos, contorno, ordem dos membros e ciclos são da GRI-38. As peças de roupa seguem os mesmos ossos. `withFlamePhases` alterna três silhuetas nas mãos a cada tick aceso; não há emissor em tempo real. A faísca de impacto sai da origem (32,48), onde nasce a Fireball.

`Skeleton.extractSkeletonSpellcast` (GRI-45) é o único extrator LPC para Pyromancer, Cryomancer, Drainer e Necromancer. A prévia compara os dois ataques com a mesma linha, sem inventar casting legado. No rig, a carga baixa e a alta alternam por instância sem sorteio. O começo do quadro 11 de 12 coincide com o do quadro 6 de 6 (5/6 do ciclo); o último tick acompanha o gesto. O casting segue o ciclo SVG e não controla a abóbora.

### Apoio e enquadramento

`plantFeet` compensa a cadeia das pernas nos gestos; a caminhada recolhe as botas em 0,8 px antes da compensação. Quadro 64×64, pés (32,56), sem margem extra. Clarão lateral com escala local (0,78; 1,6) antes da rotação. Extremos inclusivos dos pixels com alfa ≥ `OPAQUE_ALPHA`, união das quatro direções por tick, na ordem x mínimo, y mínimo, x máximo, y máximo:

| Ticks | Ataque 1 | Ataque 2 |
| --- | --- | --- |
| 1–2 | 15,8,48,56 | 15,8,48,56 |
| 3–4 | 15,10,48,56 | 15,10,48,56 |
| 5–8 | 5,9,58,56 | 7,9,56,56 |
| 9–10 | 8,8,55,56 | 4,9,59,56 |
| 11 | 7,6,56,56 | 7,6,56,56 |
| 12 | 10,7,53,56 | 10,7,53,56 |

## Medições

| Métrica | LPC | Rig |
| --- | ---: | ---: |
| Página | 832×3456 | 1021×266 |
| RGBA (KiB) | 11.232 | 1.060,9 |
| Quadros físicos | 702 células | 128 recortes únicos |
| Quadros reproduzidos | 68 | 176 ticks, 160 nomes |
| PNG (bytes) | 197.616 | 228.507 |
| JSON (bytes) | — | 64.503 |
| Total (bytes) | 197.616 | 293.010 |
| Mediana de carga (ms) | 2.000 | 1.786,4 |

Redução de 90,6% da memória da página, com aumento de 95.394 bytes no download. O orçamento é de 300.000 bytes. [Medições brutas](skeleton-pyromancer-check.json): sete cargas por visual alternadas pelo loader do jogo, URLs distintas, medição até `complete`, remoção entre amostras. Chromium headless com SwiftShader em servidor compartilhado; a latência absoluta varia com a concorrência. O critério 7 da GRI-36 continua aberto para desktop com GPU física.

## Combate e reversão

- `battle.tracks` registra as mudanças de quadro e de linha ao fim do `update` real de cada unidade, antes do deslocamento do Arcade em `postUpdate`. Foram 51 amostras do Pyromancer normal e 49 do chefe. Ambos caminharam pelas linhas 0, 1 e 2 e chegaram ao quadro de impacto 11 na linha 2. Em cada amostra a profundidade coincidiu com a linha, o corpo mediu 64 × escala em ambos os eixos, o deslocamento permaneceu (0,0) e a origem local (32,48).
- [Combate misto](battle-skeleton-pyromancer.webp) com duas instâncias, incluindo [chefe](boss-skeleton-pyromancer.webp) em escala 1,68048. A origem continua (0,5; 0,75), o corpo passa de 64 para 107,55 px com a escala. Para capturar a formação, o script desliga dano e ganho de mana só nessa cena de teste.
- [Zairon](summon-zairon.webp) e [Skeleton Necromancer](summon-necromancer.webp) usaram as habilidades reais, com o sorteio direcionado ao Pyromancer durante cada chamada. Tint `0x6645aa` no aliado à direita do chefe, cor natural no pequeno inimigo à esquerda. Uma textura e 20 animações antes e depois das cópias e invocações.
- Duelo isolado com movimento automático suspenso e dano ativo: [Fireball](battle-fireball.webp) saiu de (350,390) no quadro 11, a 1×. Antes da habilidade, o roteiro exige [um único acerto](battle-fireball-hit.webp) no alvo, perda de vida igual ao dano e texto arredondado na posição inicial de `DamageNumbers` (até 2 px de variação horizontal e 18 px acima do alvo). Dados em `basic.hits`. [Explosive Pumpkin](battle-explosive-pumpkin.webp) nasceu no ponto sorteado em torno do alvo; [explosão](battle-explosion.webp) a 2× com um evento de dano de fogo no quadro 24 e remoção do FX.
- Menu de debug → `skeleton_pyromancer (LPC)` → aplicar e recarregar → Continuar. Com `belt` equipado e `bow` na mochila, [LPC](reversal-legacy.webp) e [atlas reativado](reversal-atlas.webp) preservaram byte a byte `progress`, `characters`, `bench`, `store` e `runjournal` (ausente após o commit). `before` e `reloaded` também comparam o progresso hidratado, os DTOs do time com equipamentos, a loja e o banco em memória. O Pyromancer da captura foi criado após a comparação da preparação. O Skeleton manteve a página de 1.229 px. O teste de remoção simula a ausência da entrada e exercita o preload do PNG original.
- Prova por mutação em memória: cinco falhas esperadas ao ocultar o manto em `idle_0`, deslocar o impacto, retirar `plantFeet`, duplicar a extração LPC e consumir o RNG de loot. `SkeletonSpellcastContract.test.ts` detectou a duplicação no Pyromancer e manteve verdes os outros três conjuradores.

## Verificação

`pnpm test --maxWorkers=3 --testTimeout=120000 --hookTimeout=120000`: 4.130 testes passaram, 51 ignorados, nenhuma falha. `pnpm atlas:creatures --check` passou; após a exportação integral nenhum outro atlas ou portrait mudou. As medianas e hashes do inventário coincidem com o relatório. `pnpm exec tsc --noEmit` continua com erros fora dos arquivos alterados (entre eles `PlayerTeam.ts:59` e `Reno.ts:111`).

## Reprodução

```sh
pnpm atlas:creatures --sheet /tmp/opencode/skeleton_pyromancer --only skeleton_pyromancer
pnpm atlas:creatures --check
pnpm test
pnpm dev-nolog --host 127.0.0.1 --port 7144 --strictPort
# Em outro terminal, na raiz do worktree:
sh docs/evidence/gri-44/run-in-docker.sh
```

Para repetir apenas um cenário, prefixe o comando `sh` com `GF_ONLY=isolated`, `GF_ONLY=battle` ou `GF_ONLY=reversal`. Cada execução atualiza apenas a seção correspondente e suas capturas, mantendo as medições da mesma versão do Chromium. Para atualizar as medições, transfira `inventory` do relatório para `creatures.skeleton_pyromancer` em `docs/evidence/gri-36/load-times.json` e rode `pnpm atlas:creatures`.
