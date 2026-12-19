# GRI-139 · Spectral Aegis

Referência: `c5e35c37` (GRI-138). Resultado: fontes e atlas deste diretório de trabalho, branch `feat/gri-139-fx-rig-2d-28-41-edno-barreiras-espectrai`. Captura em Chromium Linux, Playwright 1.65.1, Phaser 3.90, viewport 1152×768. Canvas com WebGL desligado e WebGL com SwiftShader. Os recortes do tabuleiro têm 400×320 pixels, sem ampliação. À esquerda fica a referência; à direita, o rig.

| Cena | Canvas | WebGL |
|---|---|---|
| Direita, baixo, esquerda e cima | [PNG](directions-canvas.png) | [PNG](directions-webgl.png) |
| Combate a 1×, com Megumin e troca de qualidade | [WebP](combat-canvas.webp) | [WebP](combat-webgl.webp) |
| Último bloqueio, expiração e novo disparo em câmera lenta | [WebP](last-canvas.webp) | [WebP](last-webgl.webp) |
| Zona amarela, posições dos disparos em vermelho, clarões em verde | [PNG](zone-canvas.png) | [PNG](zone-webgl.png) |
| Rajada após a morte de Edno | [PNG](death-canvas-34.png) | [PNG](death-webgl-34.png) |

Folhas: [barreira 1×](edno-spectral-shield-1.png) · [4×](edno-spectral-shield-4.png) · [impacto 1×](edno-spectral-impact-1.png) · [4×](edno-spectral-impact-4.png).

## Leitura das medições

`combat.mjs` usa a cena Game em fighting com dois aliados e dois inimigos, fixa a formação e a sequência de sorteios, desliga a escolha autônoma de alvos e controla o avanço em passos de 1/60 s. Para cobrir os extremos, registra cada sorteio do d4 e substitui apenas seu resultado pela face do cenário. `EdnoCombatFlow` exercita separadamente a mana, Destiny com tentativas adicionais, desgaste e quebra do escudo pessoal. A sequência troca Econômico → Normal → Alto durante a proteção. A calibração de direção usa conjurações curtas, encerradas explicitamente antes da próxima.

Os arquivos `before-*` e `after-*` guardam `events` (passo, evento e dados), `samples` (passo, quadro local, posição de Edno, escudo, trava de mana, zona ativa), `impacts` (passo, posição projetada e quadro), `peak` (sprites espectrais simultâneos) e `loads` (URLs). O comparador exige igualdade integral de eventos e amostras, além de um clarão por bloqueio no mesmo passo e uma única requisição por PNG/JSON. Passagens são registradas a cada passo dentro da zona. O diagnóstico reúne os contatos de toda a sequência sobre o quadro inicial; as posições vermelhas são as coordenadas do sprite no callback, antes de `postUpdate`.

Nos dois renderizadores, os bloqueios ocorreram nos passos 28, 60, 84, 118, 152 e 190. O aliado atravessou. O disparo seguinte acertou Edno no passo 214. O pico foi de quatro membranas e um clarão. A barra de vida permanece acima da arte e cobre parte dos ornamentos centrais na orientação para cima. As pontas continuam separadas. `death-*` é uma execução adicional do rig com dano parcial, esgotamento, morte com Megumin ainda viva e disparos simultâneos.

Na execução adicional, o escudo pessoal chegou a zero no passo 50. Edno morreu no passo 90. A rajada atingiu a pilha nos passos 124–126, com pico de nove sprites espectrais (quatro barreiras e cinco impactos). Em ambas as execuções a zona foi removida no passo 192, enquanto o último clarão ainda estava em dissipação.

## Recursos

O inventário passou de 38.482.820 para 39.009.844 bytes RGBA (36,70 → 37,20 MiB, acima da referência histórica de 30 MiB). Incremento: 448.944 bytes da barreira e 78.080 do impacto. Um preload por textura, zero recargas residentes. A regeneração preservou os arquivos dos demais atlas. A apresentação não adiciona física, luz, emissor em tempo real nem timer; permanece um overlap para a pilha inteira. Os testes com Arcade medem recursos antes da conjuração, no passo da interceptação e após descarte. O clarão mantém um listener de estado e um membro em `perRoundFx` até terminar.

Nenhum arquivo removido. A égide antiga usava Graphics. A busca por chaves e caminhos em `Preloader` e nos consumidores confirmou uso das quatro cargas restantes em `particles/`: `blood` em Creature/ParticleBurstPool, `death_particles` em DeathSkullFx/SoulParticles, `deathbolt` em SkeletonDrainer/SkeletonNecromancer e `explosive_pumpkin` em SkeletonPyromancer via ExplosivePumpkinFx.

## Reprodução

Resultado final: 913 testes aprovados em 103 arquivos e `atlas:fx --check` aprovado. O limite de 30 s na linha de comando cobre a rasterização de `saulo-poison-gas`, que excedeu o tempo padrão na primeira execução concorrente. O aviso de listeners do Node foi rastreado até `LucioPoisonCombatFlow` durante a criação das bolhas. `pnpm exec tsc --noEmit` falhou com os mesmos 36 diagnósticos na base e na entrega (logs idênticos, incluindo `@mui/types` ausente).

Na raiz, `pnpm exec node docs/evidence/gri-139/compare.mjs` confere os JSON versionados. Para refazer as imagens, mantenha o script da entrega acessível, sirva a revisão de referência com `pnpm dev-nolog --port 18139 --strictPort` e rode a captura com `label=before`. Em seguida sirva a entrega na mesma porta e repita com `label=after` e `label=death`.

```sh
out=/tmp/opencode/ed139
mkdir -p "$out"
pnpm --dir "$out" add playwright@1.65.1
docker run --rm -i --network host --ipc=host -v "$out:/out" -w /out mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - "$label" < docs/evidence/gri-139/combat.mjs
```

Após as três execuções, na entrega:

```sh
pnpm atlas:fx --sheet "$out/sheets"
cp "$out"/sheets/edno-spectral-*.png "$out"/{before,after,death}-{webgl,canvas}.json "$out"/death-*-34.png docs/evidence/gri-139/
pnpm exec node docs/evidence/gri-139/compare.mjs "$out"
pnpm atlas:fx --check
pnpm test __tests__/fx-rig __tests__/game-fx EdnoAegis EdnoRigAtlas EdnoCombatFlow ProjectileFlight PoisonCombatFlow GameSceneContracts CombatClock BattleEndCleanup GraphicsQuality --maxWorkers=3 --testTimeout=30000
pnpm exec node docs/evidence/gri-139/mutations.mjs
```

Os nove controles negativos aplicaram transformações isoladas do Vite. Os testes detectaram ordem fixa de argumentos, remoção do filtro de aliados, descarte adiado, término por animação, alteração da zona, seleção fixa do arco frontal, consumo por disparo, encerramento na morte e sorteio visual. As três suítes passaram novamente com as fontes originais. Nenhum mutante é gravado no código do jogo.
