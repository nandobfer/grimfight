# GRI-45 — Skeleton Cryomancer

Comparação em `/preview/creature-skeleton_cryomancer`: [1x](preview-cryomancer-1x.webp),
[2x](preview-cryomancer-2x.webp), [passo a passo](preview-cryomancer-stepped.webp) e
[impacto](preview-cryomancer-impact.webp). Em `/preview/creature-pilotos`, o
[recorte centrado na coluna do Cryomancer](preview-pilotos.webp) mostra a entrada ao lado do Skeleton.

## Arte e animação

| Linha LPC | Referência usada nas quatro direções |
|---|---|
| Repouso | Crânio sob capuz azul-escuro, mãos livres. Túnica incompleta nas costas e no perfil. |
| Caminhada | Capuz, túnica escura, mangas, punhos, faixa azul-clara diagonal, botas. |
| Spellcast | Mesmo conjunto da caminhada, gestos com as mãos livres. |

O rig mantém o conjunto completo da caminhada e do golpe em todos os clipes. O crânio,
os ossos, a postura e os ciclos vêm da GRI-38. As mãos concentram o gelo durante a preparação.
Na descarga, o brilho das mãos se apaga e o clarão nasce na origem do sprite (32, 48),
preso à raiz nas três vistas. A projeção com uma mão e a abertura dos dois braços terminam no
início do sexto quadro, a 5/6 do ciclo. A alternância é por unidade, sem sorteio.

O exportador e o manifesto usam `meta.legacy.attacks` (o nome efetivo do campo na base).
As duas ações apontam à mesma linha LPC. A prévia mostra “sem animação” nas quatro células
de casting legado. O novo casting usa o ciclo da família, sem atrasar Frost Barrage.
O runner confere os 16 impactos, incluindo a sequência completa dos oito ataques LPC.

Limites inclusivos dos pixels com alfa ≥ `OPAQUE_ALPHA` nos recortes recolocados no quadro
64×64 (a sombra fica abaixo do limiar). Pivô dos pés (32, 56), sem margens extras.

| Ação | X | Y |
|---|---|---|
| Repouso | 15–48 | 8–56 |
| Caminhada | 14–49 | 8–56 |
| Ataque 1 | 4–50 | 7–56 |
| Ataque 2 | 4–59 | 7–56 |
| Conjuração | 12–52 | 7–56 |

## Jogo e reversão

- [Combate misto](battle-cryomancer.webp): Skeleton, Zombie, Armored Skeleton, Skeleton Necromancer,
  duas cópias do Cryomancer e três personagens. Dano recebido e ganho de mana desativados
  apenas no cenário misto para manter o grupo estável.
- [Saída do ataque básico](battle-cryomancer-impact.webp): no duelo isolado o runner observa o
  primeiro `postrender` com o IceShard ativo. O disparo começa na posição do conjurador e
  percorre a distância dos passos de física já executados até a renderização. O teste de pixels
  verifica o núcleo branco na origem somente no quadro de impacto, nos oito clipes direcionais.
- [Frost Barrage em voo](battle-frost-barrage.webp) e [contato](battle-frost-barrage-hit.webp):
  com a IA dos dois combatentes parada e o dano ativo, o runner espera o projétil básico e seu
  número sumirem. Registra o relógio de cada timer, origem, lançamento, deslocamento, vida e
  número de dano frio no alvo. Para cada acerto, observa o retorno real de `Game.onHitFx` e
  exige um `ColdHit` novo, ativo e visível na lista de renderização da câmera, com um quadro
  de `cold-hit` da textura `ice2` nas coordenadas do alvo. Só então captura o primeiro impacto.
  O relatório registra a animação, o quadro e a posição em `barrage.hits[].effect`.
  O teste de arena avança o relógio antes e até cada vencimento,
  executa `IceShard.fire` e entrega a colisão ao callback real nos dois visuais.
- Invocações reais de [Zairon](summon-zairon.webp) e do [Skeleton Necromancer](summon-necromancer.webp),
  forçando a escolha da espécie só durante cada chamada. Tint `0x6645aa` apenas no aliado de Zairon.
- [Chefe](boss-cryomancer.webp): quadro 64×64, origem (0,5; 0,75), corpo Arcade de 64×64
  na unidade normal e 107,55×107,55 na escala de 1,68 do chefe. Uma textura e 20 animações
  compartilhadas, sem custo adicional de textura ou animação por cópia. A profundidade segue a linha da grade.
- O interruptor de debug passou para [LPC](reversal-legacy.webp) e voltou ao [atlas](reversal-atlas.webp).
  Após cada recarga, a comparação da run verificou andar, ouro, vidas, IDs, níveis, posições,
  loja e banco. A largura da textura mudou de 832 para 2032; Skeleton continuou com o atlas.
  `SkeletonCryomancerMigrationRemoval.test.ts` simula a remoção isolada da migração e inicializa
  o registro e o preload LPC sem exigir o atlas.

## Custo

| Métrica | LPC | Rig |
|---|---:|---:|
| Textura | 832×3456 | 2032×111 |
| RGBA | 11.232 KiB | 881,1 KiB |
| Download | 207.409 bytes | 270.906 bytes (224.712 PNG + 46.194 JSON) |
| Quadros reproduzidos | 68 | 128 |
| Quadros únicos | 67 | 104 |
| Mediana de carga | 222,7 ms | 194,4 ms |

O LPC conta a linha de disparo uma vez; quadros únicos por hash dos pixels RGBA das linhas
utilizadas. O atlas tem 112 nomes para 104 recortes. Reusar a pose inicial e sustentar a
antecipação reduziu o conjunto de 333.426 para menos de 300.000 bytes. A textura consome
92% menos memória. O download aumentou e a mediana de carga foi menor nesta medição.

Chromium 159.0.8154.6 headless, WebGL por software, Vite local. Sete amostras alternadas
por visual, URLs sem reuso de cache, chaves novas por cena, `preload` real até a conclusão
do loader. [Amostras, hashes do PNG e JSON e resultados](skeleton-cryomancer-check.json).
SHA-256 da folha original: `182d2ac0e1a54c1eb20aad980057ce7d03b63fdbc3b9d9631e9eb0d9867e3c8c`.
O critério 7 da GRI-36 continua pendente em desktop com GPU física.

## Reprodução

1. `pnpm install --frozen-lockfile` e `pnpm atlas:creatures --only skeleton_cryomancer --sheet /tmp/opencode/g45sheet`.
2. `pnpm dev-nolog --host 127.0.0.1 --port 7145 --strictPort` e, em outro terminal na raiz,
   `sh docs/evidence/gri-45/run-in-docker.sh`. O script monta a instalação isolada do Playwright
   e grava as capturas e o relatório aqui. `GF_ONLY=preview`, `load`, `reversal`, `isolated` ou `battle`
   executa somente a etapa indicada, sem substituir o relatório completo.
3. Para atualizar as medições, copiar `inventory` do relatório para `creatures.skeleton_cryomancer`
   em `../gri-36/load-times.json`. Executar `pnpm atlas:creatures`, `pnpm atlas:creatures --check` e `pnpm test`.

Provas de mutação realizadas e revertidas:

- No duelo isolado, suprimir apenas o efeito `cold` no observador de `onHitFx` fez o runner
  falhar com `Missing or reused ColdHit at hit 1`. Restaurada a chamada real, os cinco acertos
  produziram cinco efeitos distintos no Chromium.

- Suprimir `takeDamage` no alvo antes da colisão fez `pnpm test SkeletonCryomancerRigAtlas -t 'launches on the round clock'`
  falhar nos dois visuais: a vida ficou em 325 em vez de cair. O teste usa a vida inicial observada.

- `SkeletonSpellcastContract.test.ts` verifica Cryomancer, Drainer, Necromancer e Pyromancer
  nas quatro direções. Restaurar a extração duplicada no Drainer fez `pnpm test SkeletonSpellcastContract -t drainer`
  falhar por zero chamadas a `Skeleton.extractSkeletonSpellcast`. Com o helper, os quatro casos passaram.
- Remover `animations` temporariamente no cache do caso nominal `pnpm test SkeletonCryomancerRigAtlas -t alternates`
  fez `JsonAtlasCreatureVisualDefinition` falhar por falta de metadados. Restaurado o JSON, o caso passou.
  A suíte preserva os casos negativos para JSON ausente e chave ausente.
