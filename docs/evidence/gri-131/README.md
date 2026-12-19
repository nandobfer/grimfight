# GRI-131 · Lava corporal e retaliação

[Canvas, Econômico](canvas.webp) · [WebGL, Normal e Alto](webgl.webp) · [Setor de dano em ciano](geometry.png) · [Eventos Canvas](canvas.json) · [Eventos WebGL](webgl.json)

À esquerda, `b9073ad5`; à direita, os dois atlas. A captura começa com deslocamento, passa por duas retaliações simultâneas, uma para a direita e outra para cima, e termina com disparos diagonais sobrepostos. O recorte corta a extremidade direita do jato vertical. A linha ciano é calculada por `getRagnarosLavaConePoints` só na imagem de diagnóstico. O primeiro jato aparece inteiro e permite comparar o arco, o vértice e as laterais com o setor real.

## Combate e recursos

O cenário controla posições, relógio e sementes, desliga a busca automática de alvo e entra por `Ragnaros.takeDamage`. Cada linha registra passo, tipo, índice da vítima e origem, ou conjurador e alvo no caso de `cast`. O último campo dos danos é o retorno de `takeDamage`. As unidades 0 e 1 são Ragnaros; 2 a 6 são esqueletos. O comparador exige igualdade exata dos eventos, inclusive ordem e dano. Em Canvas foram 23 registros idênticos: seis entradas de dano verdadeiro, cinco conjurações e doze acertos de fogo. O passo 42 cai na recarga. O passo 195 testa a interrupção imediata após `refreshStats`.

Permanecem as regras de `takeDamage`, `tryLavaRetaliation`, `triggerCastAgainst`, `releaseLavaCone`, `getLavaOrigin`, `isPointInsideRagnarosLavaCone`, `isRagnarosLavaRetaliationReady`, `calculateRagnarosLavaRetaliationDamage`, `CreatureCombat.takeDamage` e `getAttackingAnimation`. A única troca em `releaseLavaCone` é o consumo da origem e do ângulo pelo sprite. Alterar a duração e o recorte nos testes conserva o acerto imediato e único.

`peak` e `persistent` contam só sprites com as novas chaves de lava; os Graphics da base ficam fora dessa contagem. Pico de quatro sprites para duas unidades. O descarte da rodada deixou `perRoundFx` vazio e dois loops corporais. Nenhuma luz, tween, emissor ou corpo de física adicional. Não havia folha legada de lava para remover. Uma pré-carga por chave pelo `EffectVisualRegistry`.

| Textura | Página | Bytes RGBA |
|---|---:|---:|
| `fx-ragnaros-lava` | 126 × 561 | 282.744 |
| `fx-ragnaros-lava-cone` | 961 × 164 | 630.416 |

O inventário passou de 30.280.280 para 31.193.440 bytes (29,75 MiB). O cone tem resolução de 0,75, compensada pelo registro. Os demais PNG e JSON permaneceram intactos.

Na integração com `main`, que já incluía a aura da Melisandre e o Flame Slash de Fandral, o inventário global passou de 33.720.556 para 34.633.716 bytes (33,03 MiB). O aumento de 913.160 bytes corresponde apenas aos dois atlas de Ragnaros. O orçamento de 30 MiB é específico dos atlas de fogo, conforme o [contrato do FX Rig](../../fx-rig.md#ki-clone-gri-126).

## Reprodução

Servir a base com `pnpm dev-nolog --port 18130 --strictPort` e a revisão com `pnpm dev-nolog --port 18131 --strictPort`. Executar da raiz da revisão:

```sh
out=$(mktemp -d)
pnpm --dir "$out" add playwright@1.65.1
for version in before after; do
    docker run --rm -i --network host --shm-size=1g -v "$out:/out" -w /out \
        mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - "$version" canvas webgl \
        < docs/evidence/gri-131/combat-check.mjs || exit 1
done
pnpm exec node docs/evidence/gri-131/preview-check.mjs "$out" canvas webgl
```

WebGL via SwiftShader repetiu os mesmos 23 eventos e as mesmas contagens de sprites. O cenário muda de Normal para Alto antes das diagonais. Para avaliar a arte manualmente, adicionar Ragnaros à frente pelo debug, arrastar entre fileiras e provocar ataques dos dois lados. Conferir o peito no disparo, a leitura das barras no pico e a ausência de jatos residuais ao encerrar a rodada.

## Revisão 1

O contorno mantém o vértice, as laterais e o arco. A opacidade média na faixa central dos alvos chegou a 32% no quadro mais denso. As capturas atualizadas mostram os esqueletos sob o jato; o clarão de contato de `FireHit` ainda aparece no instante do acerto. Os 23 eventos permaneceram idênticos em Canvas e WebGL.

Os testes de integração criam Ragnaros pelo `CharacterRegistry`, verificam o único sprite corporal após movimento e reset e encerram o cone via `Game.disposeRoundResources()` em `fighting`. A lava acompanha a unidade após o descarte e termina com ela. Três mutações temporárias fizeram falhar os respectivos testes: restaurar a opacidade anterior dos jatos, omitir o loop na criação e retirar o cone de `perRoundFx`.

`pnpm atlas:fx --check` passou. As suítes `fx-rig`, `game-fx`, `RagnarosRigAtlas`, `RagnarosLavaRetaliation`, `Ionicspark`, `CombatSpeedParity` e `BattleEndCleanup` passaram (593 testes em 69 arquivos). Na implementação inicial, `pnpm exec tsc --noEmit` retornou os mesmos 36 diagnósticos da base, comparados após normalizar caminhos.
