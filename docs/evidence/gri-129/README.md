# Fire Ray da Yue — GRI-129

À esquerda, `b9073ad5`; à direita, a composição de três atlas. Recortes de 440 × 400 por lado, sem redimensionar o tabuleiro. Os WebP mostram cada quadro por 50 ms para facilitar a inspeção. A simulação avança a 60 Hz.

| Cenário | WebGL (SwiftShader) | Canvas |
| --- | --- | --- |
| Ignição e alcance curto | [perto](near.webp) | [perto](near-canvas.webp) |
| Alcance longo | [longe](far.webp) | [sem luzes](no-lights.webp) |
| Aproximação lateral e cruzamento | [movimento](moving.webp) | [movimento](moving-canvas.webp) |
| Duas Yues, ataque e habilidade da Megumin | [simultâneos](simultaneous.webp) | [simultâneos](simultaneous-canvas.webp) |
| Morte da conjuradora de um raio e do alvo do outro | [interrupções](interruptions.webp) | [interrupções](interruptions-canvas.webp) |
| Último inimigo, velocidade dobrada | [descarga](discharge.webp) | [descarga](discharge-canvas.webp) |

![Detalhe ampliado do núcleo, das chamas e da frente no Canvas](detail.png)

No tamanho de jogo, o núcleo permanece contínuo nos trechos diagonais e as brasas acompanham o sentido do disparo. Na descarga letal o número de dano cobre o centro do clarão; as pontas brancas continuam visíveis. Para conferir em velocidade real, use Yue na arena, coloque uma segunda Yue e Megumin na mesma fileira e alterne os presets e a velocidade pelo debug. Observe a frente na aproximação do alvo, inclusive com uma unidade no meio do caminho.

## Medições

- [Antes](combat-before.json) e [depois](combat-after.json): mesmos eventos de dano, unidades, valores, crítico e passos em ambos os renderizadores. Os seis acertos de Fire Ray ocorreram nos passos 22, 91, 160, 229 (dois) e 359. As duas interrupções não produziram acertos. Cada descarga usou `fire-ray-tip-15` no passo de dano, inclusive a letal. A formação já havia liberado `casting` na renderização do golpe.
- [Amostras por quadro](performance.json): cenário, passo, `casting` de A e B, luzes dinâmicas em uso na cena, total de sprites visíveis dos três atlas e pontas `[x,y,quadro]`. O desenho antigo por Graphics não tem sprites de atlas. O pico foi de 16 sprites para os dois raios juntos. `remaining` mede `perRoundFx` após descarte. O teste de velocidade cobre também mudança durante a formação. As capturas controladas não medem FPS de hardware.
- O fluxo preservado percorre `Yue.pickFireRayTarget`, `Yue.castAbility`, `calculateYueFireRayDamage`, `Creature.calculateDamage`, `Creature.takeDamage`, `CreatureCombat.takeDamage` e `Game.onHitFx`. `Yue.landAttack` continua disparando Fireball. A cena usa semente 129 e isola um alvo elegível por disparo; os testes cobrem o sorteio com múltiplos alvos e invocações.
- Cada nova textura tem uma chamada de pré-carga pelo registro. Nenhum arquivo removido: o desenho anterior usava Graphics. Na base das capturas, o inventário passou de 30.280.280 para 31.343.280 bytes RGBA. Acréscimo de 243.519 bytes PNG e 17.808 bytes JSON. Os atlas anteriores permaneceram idênticos.
- Após integrar `2929bd1e`, o catálogo combinado inclui `melisandre-fire-aura`, `flame-slash` e os três atlas da Yue. O inventário passou de 33.720.556 para 34.783.556 bytes RGBA (33,17 MiB) nas 50 páginas. A soma global já superava 30 MiB na base; o [contrato do exportador](../../fx-rig.md) distingue esse total do orçamento da família de fogo.
- Nove mutações isoladas via transformação em memória do Vitest foram detectadas: distância fixa, deslocamento vertical errado, escala constante, progresso invertido, sorteio visual, dano duplicado, luz sem liberação, descarte antes do render e trechos abandonados. Nenhuma mutação foi gravada nas fontes.

## Reprodução

Use duas árvores, uma na revisão de referência e outra com esta entrega. Execute os comandos de captura na árvore nova, servindo primeiro a base e depois a nova versão com `pnpm dev-nolog --host 127.0.0.1 --port 17429 --strictPort` na árvore correspondente. Reinicie o Vite entre as revisões. O roteiro usa o Chromium do Playwright em Linux, sem dependências adicionais no jogo.

```sh
dir=/tmp/opencode/gri129
mkdir -p "$dir"
pnpm --dir "$dir" add playwright@1.65.1 --config.node-linker=hoisted
label=before # repetir com after após trocar a árvore servida
for mode in canvas webgl; do
  docker run --rm -i --network host -v "$dir:/out" -w /out mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - "$label" "$mode" < docs/evidence/gri-129/combat-check.mjs
done
# Após as quatro capturas:
pnpm exec node docs/evidence/gri-129/preview-check.mjs "$dir"
pnpm atlas:fx --check
pnpm test __tests__/fx-rig __tests__/game-fx
```

O roteiro suspende o loop automático, fixa o passo do gerenciador de tweens para excluir o custo da codificação do PNG e avança a cena real com `game.step`. A comparação rejeita divergência nos eventos ou no quadro terminal. As folhas 1× e 4× podem ser reproduzidas com `pnpm atlas:fx --sheet /tmp/opencode/gri129/sheets`.
