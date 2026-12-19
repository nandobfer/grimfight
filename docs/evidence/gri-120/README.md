# Freezing Nova — GRI-120

[Comparação animada em Canvas](combat.webp): à esquerda, o círculo da base `2f1deb82`; à direita, o atlas. Os recortes têm 576 × 576 pixels do tabuleiro, sem redimensionamento. A captura inclui duas ondas, um impacto de fogo e a transição de velocidade. A borda branca marca o raio de congelamento; as pontas externas são decorativas. A névoa e as facetas perdem intensidade no fim, deixando a prisão de gelo e o escudo violeta legíveis.

## Cenário e leitura dos registros

Chromium headless no Linux, Playwright 1.65.1, janela de 1152 × 768, Canvas sem WebGL e WebGL via SwiftShader. O vídeo usa Canvas; os dois renderizadores têm registros JSON. O roteiro abre Nova Masmorra, substitui as equipes, desliga a movimentação e a atualização autônoma das unidades e chama `castAbility` diretamente. A sobreposição de condições é intencional: o roteiro não simula a expiração natural pelo update de cada criatura. O passo de cena é de 1/60 s; a captura guarda um quadro a cada dois passos.

- Passo 0: Normal, 1×. Ymir em (384,400), dois alvos internos, um exatamente no limite e outro um pixel além. Contatos nos passos 4, 9 e 26. O último coincide com a resolução e o ganho de 112,5 de escudo. O inimigo externo permanece livre.
- Passo 40: Econômico, 2×, duas conjurações e `FireHit`. No passo 45, Alto com orçamento de luz zerado e retorno a 1×. Ambas resolvem no passo 62. A prisão é compartilhada nos alvos sobrepostos.
- Passos 75 e 93: parada explícita antes e depois de um contato, com ganhos de 0 e 37,5. No passo 124, conclusão natural sem alvo. Mantido o bloqueio de mana mesmo com ganho zero. Sem escudo para quebrar, ele pode persistir até o reset.
- Por fim, nova conjuração, `resetFloor()` e início da rodada seguinte. Nenhum dos quatro visuais monitorados permanece.

`events` registra as mudanças de estado das seis unidades na ordem do roteiro (quantidade de status, escudo, conjuração, trava de movimento e trava de mana) e os eventos de ganho. `radii` guarda passo e raio por atualização, arredondado a cinco casas. `samples` lista os sprites monitorados a cada passo. `compare.mjs` exige que eventos e raios sejam iguais ao registro anterior para cada renderizador e verifica os sprites nos passos críticos.

`compare.mjs` passou em Canvas e WebGL, com os mesmos 106 registros de raio por renderizador em cada versão. Os números de memória e as capturas referem-se à base `2f1deb82`, anterior à integração da GRI-119.

## Reprodução

Na raiz da versão em teste, instale as dependências com `pnpm install --frozen-lockfile` e sirva com `pnpm dev-nolog --host 127.0.0.1 --port 7620 --strictPort`. Use a pasta de evidências desta entrega nos dois ensaios. Execute primeiro com a base servida e `label=before`, depois com a implementação e `label=after`.

```sh
out="$PWD/docs/evidence/gri-120"
pw=$(mktemp -d /tmp/opencode/nova.XXXXXX)
pnpm --dir "$pw" init
pnpm --dir "$pw" add playwright@1.65.1
capture() {
    docker run --rm --network host -i -v "$pw:/pw" -w /pw -v "$out:/out" \
        mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - "$1" "$2" < "$out/combat.mjs"
}
capture before canvas
capture before webgl
# Trocar o servidor para a implementação, mantendo a mesma pasta temporária.
capture after canvas
capture after webgl
pnpm exec node "$out/compare.mjs" "$pw"
```

## Exportação e regressões

Uma página de 1467 × 590, 734.109 bytes PNG e 4.409 bytes JSON. Custo RGBA adicional de 3.462.120 bytes; total com a tocha de 17.953.556 bytes (17,12 MiB). `pnpm atlas:fx --check` confere os pixels e o inventário. Nenhum outro atlas mudou. Para rever os quadros em 1× e 4×, use `pnpm atlas:fx --only freezing-nova --sheet /tmp/opencode/grimfight-fx-gri-120`.

O contador de Ymir continua responsável por tempo, raio, consulta de inimigos, deduplicação e resolução. `tryFreezeAttacker`, `Freeze`, `CreatureCombat.gainShield`, `loseShield` e o caminho de dano mantêm as regras originais. `Game.onRoundDispose` permite liberar o contador e a inscrição de quebra de escudo mesmo no descarte direto da rodada. Destruir o sprite ou emitir `died` não antecipa a resolução.

Os testes de caracterização foram executados também antes da troca. Como contraprova, duplicar a escala, retirar a deduplicação e suprimir a resolução pelo contador causou cinco falhas, incluindo doze congelamentos em vez de quatro. Após restaurar o código, os 233 testes dos 33 arquivos passaram:

```sh
pnpm test __tests__/fx-rig __tests__/game-fx __tests__/game-creatures/YmirRigAtlas.test.ts __tests__/game-scene/BattleEndCleanup.test.ts --maxWorkers=2 --testTimeout=30000
```

### Integração com a GRI-119

O merge com `origin/main` (`0ad6639f`) manteve `froststrike`, `froststrike-wide`, `icespike` e `froststrike-rim` nas posições da base; `freezing-nova` foi acrescentado ao fim. O inventário regenerado soma 24.519.500 bytes RGBA com a tocha (23,38 MiB). Em relação à `main`, apenas os arquivos PNG e JSON da Freezing Nova foram adicionados à pasta de atlas.

Na base integrada, `pnpm atlas:fx --check` passou, assim como os 263 testes em 37 arquivos do comando acima, incluindo os contratos de carregamento e os testes de limpeza da rodada.
