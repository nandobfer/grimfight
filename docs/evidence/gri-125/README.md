# GRI-125 · Helyna no tabuleiro

Referência à esquerda: `859272c6b8fbbd06a59acb7ef2bacbe9c0d66960`. À direita: FX Rig. Recortes na escala original da arena, com o mesmo roteiro de 150 passos a 60 Hz, velocidade 1× e preset Normal. Chromium headless em Linux, Playwright 1.65.1, janela 1152 × 768. WebGL usa SwiftShader. As capturas amostram um quadro a cada três passos em Canvas e a cada nove em WebGL. A cadência de captura não mede o desempenho do jogo.

| Cena | Comparação animada |
| --- | --- |
| Entrada em gato e urso | [Névoa e salto](transform.webp) |
| Aliado em movimento | [Cura acompanhando o deslocamento](follow.webp) |
| Rake | [Contato imediato das presas e perfurações](bite.webp) |
| Quatro inimigos, incluindo o periférico | [Bear Cleave](cleave.webp) |
| Três formas, flecha e ataques simultâneos | [Conjunto](combined.webp) |
| Taça de Rokmora | [Cinco aliados](chalice.webp) |
| Sem iluminação dinâmica | [Canvas](canvas.webp) |
| Retorno e descarte da rodada | [Encerramento](return.webp) |
| Com iluminação dinâmica | [WebGL](webgl.webp) |

## Como reproduzir

No debug, coloque cópias de Helyna de níveis distintos atrás, no meio e na frente. Inclua Dranho e Rokmora, deixe aliados feridos, agrupe inimigos diante do urso e mantenha um na extremidade. Observe a transição ao encher mana, o ataque do urso, a mordida no corpo a corpo e o deslocamento do aliado durante a cura. Confira a Taça, o retorno humano e o encerramento da luta.

Para comparar os mesmos eventos, o roteiro automatizado usa as classes reais na cena Game e fixa posicionamento, papéis, vida, sorteios, instante dos ataques e retorno. Desliga as decisões autônomas das unidades e avança os status explicitamente. Reposiciona o gato para o contato e chama a Taça diretamente. A captura usa a física, os tweens e a renderização do Phaser. É um cenário controlado, sem navegação pelo menu de debug.

Sirva a referência na porta 17424 e a implementação na 17425, cada uma com `pnpm dev-nolog --host 127.0.0.1 --port PORTA --strictPort`. Na raiz da implementação, em Linux com Docker, use um diretório temporário isolado para Playwright e os quadros brutos:

```bash
out=$(mktemp -d /tmp/opencode/gri125.XXXXXX)
pnpm --dir "$out" add playwright@1.65.1
pw=$(realpath "$out/node_modules/playwright/..")
run_browser() {
    docker run --rm -i --network host -v "$pw:/node_modules:ro" -v "$out:/out" -w /out \
        mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - "$@"
}
for mode in canvas webgl; do
    for label in before after; do
        run_browser "$label" "$mode" < docs/evidence/gri-125/combat-check.mjs
    done
    pnpm exec node docs/evidence/gri-125/preview-check.mjs "$out" "$mode"
    run_browser after "$mode" lethal < docs/evidence/gri-125/combat-check.mjs
done
run_browser < docs/evidence/gri-125/speed-check.mjs
```

## Resultados

- [Canvas](canvas.json) e [WebGL](webgl.json): comparação exata de passo, índice da unidade, operação, valor e habilidade. Cada execução teve 30 eventos: 3 Regrowth, 15 pulsos de Rejuvenation, 2 de Rake, 4 danos de Bear Cleave no passo 25, 1 flecha e 5 curas da Taça. Os índices seguem a ordem humana, gato, urso, Rokmora, Dranho e cinco esqueletos. O cenário cobre uma janela dos efeitos periódicos; o teste de Rake avança a duração completa.
- Pico de 7 sprites da família. Na referência, 5 sprites contabilizados; as duas primitivas `Graphics` antigas ficam fora dessa contagem. O gerenciador da cena chegou a 9 luzes em WebGL e 4 entradas em Canvas, onde não há luz dinâmica renderizada. Em cada passo o roteiro compara as posições de alvo, `Heal` e luz disponível. Nenhum sprite da família permaneceu após o descarte.
- [Velocidade e pausa](timing.json): os três clipes autônomos foram medidos a 1×, 2× e com troca de velocidade durante a reprodução. A pausa congelou o quadro. A duração respeitou o clipe com tolerância de um passo a 2×. As garras usam o contador de `drawBearCleave`, sem relógio paralelo.
- `castRegrowthAndRejuvenation`, `castFrenziedRegeneration`, `emitChaliceAura`, `Hot`, `Dot`, `landBearCleave` e `hitBearCleave` mantêm as regras da referência. `shapeshift` e `castRake` criam só a apresentação no ponto original. A janela de impacto permanece em Helyna e segue `calculateDamage → takeDamage → onHit`.
- Os quatro atlas somam 1.396.644 bytes RGBA. Total com a tocha: 29.341.916 → 30.738.560 bytes, abaixo de 31.457.280. `pnpm atlas:fx --check` passou e o Git não mostrou alteração nos atlas anteriores. Folhas de contato revisadas em 1× e 4× com `pnpm atlas:fx --sheet /tmp/opencode/sheets125`.
- Após integrar a Lalatina (GRI-124), os quatro atlas da Helyna somam 504.288 bytes RGBA. O total com a tocha é 31.455.460 bytes (teto: 31.457.280). As capturas versionadas acima são da prévia aprovada antes desse merge; a nova exportação reduz apenas a resolução raster, mantendo escala no tabuleiro, âncoras e tempos dos clipes. Os atlas da `main` ficaram intactos.
- Rake: o primeiro quadro já traz as presas fechadas e as duas perfurações. O clarão cresce no quadro seguinte. O teste de pixels falhou com a arte anterior. Na arena de teste, `Helyna.update` inicia a mordida antes do primeiro pulso no mesmo passo; o sangramento continua após o retorno humano.
- Primeiro pulso letal em [Canvas](lethal-canvas.png) e [WebGL](lethal-webgl.png): o modo `lethal` mantém um único inimigo com 1 de vida. Executa o `update` de Helyna e o avanço do alvo dentro do passo do Phaser, depois do despacho de timers. Confere `rake-bite-0` na lista de desenho da câmera com a vítima inativa e a cena em `idle`. Ao fim desse mesmo passo, a mordida já saiu da cena. O descarte direto e o shutdown cancelam a espera pela câmera.
- Bear Cleave: o teste observa o sprite registrado por `landAttack()` antes da limpeza coletiva. Omitir `graphic.destroy(true)` fez falhar tanto a conclusão direta do tween quanto a interrupção por `idle` antes do impacto.
- Controles negativos por transformação temporária no Vitest: retirar a guarda de impacto duplicou `onHit`; trocar a área expandida pela original perdeu os alvos de borda; mover o acompanhamento para `update` antecipou a luz; retirar a limpeza de `shutdown` deixou um listener. Os testes detectaram os quatro casos.

Os 603 testes dos 60 arquivos passaram. A execução final ampliou o timeout por teste para 30 s porque a rasterização de `freezing-nova` excedeu 5 s durante a captura concorrente. `pnpm exec tsc --noEmit --pretty false` retornou os mesmos 38 diagnósticos da referência, com saídas idênticas.

```bash
pnpm test __tests__/fx-rig __tests__/game-fx HelynaForms PilotsCombatFlow RokmoraConstellations FandralFlameSlash CombatSpeedParity BattleEndCleanup RoundFlow --maxWorkers=2 --testTimeout=30000
```
