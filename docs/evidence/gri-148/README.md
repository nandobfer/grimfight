# GRI-148 · Explosive Pumpkin

[Combate em movimento, referência à esquerda e rig à direita](comparison.webp) · [Fases 1×](phases-1.png) · [Fases 4×](phases-4.png)

![Abóbora em grupo](group.jpg)

## Cenário

Referência `0b98ff25`. Usar `pnpm dev-nolog --host 127.0.0.1 --port 18149` na revisão original e porta 18148 na nova. A partir da raiz atual, com Playwright 1.65.1 instalado em um diretório de trabalho externo e Chromium disponível, executar para `before` e `after`, em `canvas` e `webgl`:

```sh
docker run --rm --network host -v "$PW_DIR:/pw" -w /pw -i mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - after canvas < docs/evidence/gri-148/capture.mjs
```

O roteiro controla o relógio, os sorteios e as posições, mantendo o Phaser, as classes e o caminho de dano reais. Congela a IA e posiciona Megumin, Helyna e Dranho (índices 0–2), o conjurador e outro esqueleto (3–4). O primeiro impacto inclui Dranho no limite. Em seguida há [duas abóboras com Explosion](simultaneous.jpg), plantio na borda em velocidade dupla, cancelamento e uma última conjuração isolada com pausa da cena e desativação do conjurador com evento `died`. A animação mostra a sequência até o cancelamento, recortada sem redimensionamento.

WebGL por SwiftShader: [Alto](high.jpg), [Normal](normal.jpg), [Econômico](low.jpg) e [após interrupção](cancel.jpg). A iluminação principal é desenhada no atlas. A luz opcional usa o orçamento da cena.

## Leitura das medições

`casts` registra posição e amostras `[passo, quadro da textura, escala, largura, ms de combate]`; `end` é o passo de descarte. `events` registra o índice da vítima, o tipo, o crítico, a fonte e a perda de vida. Comparar `events` entre os JSON `before` e `after` de cada renderizador.

Com passos de 1/60 s, a primeira carga inicia no passo 45, entra no antigo quadro 24 (textura 23) no passo 136 e resolve no 137, aos 1.550 ms. A nova ruptura usa `explosive-pumpkin-32` nessa resolução. A largura exibida muda de 512 para 480 px; o círculo inclusivo permanece com raio 204,8 px. A dissipação se estende além do descarte antigo, sem novo acerto.

O ataque básico continua em `landAttack`. O plantio usa `randomPointAround` uma vez. `castAbility` mantém a consulta `getEnemyTeam().getChildren(true, true)` e o fluxo `calculateDamage` → `rollDamage`, `takeDamage` e `onHitFx`. Os testes separam a atualização do relógio da execução do timer, alteram a largura e o FPS e verificam luz, listeners, interrupções, invocações e travessia da borda.

Após as quatro capturas, `pnpm exec node docs/evidence/gri-148/compare.mjs "$PW_DIR"` compara os eventos e monta o WebP. Uma comparação inicial com cadências de renderização diferentes divergiu em WebGL. Com relógio de parede controlado e a mesma sequência de renderização por par, os 11 eventos foram idênticos em cada renderizador. Pico de luzes da cena: 0 → 0 em Canvas e 6 → 6 em WebGL. Depois de 20 passos em pausa, a última abóbora atingiu a vítima no passo 493 em ambas as versões.

## Verificações

- 816 testes de `game-fx` e `SkeletonPyromancerRigAtlas` aprovados. A suíte `fx-rig` passou nos 255 testes com `--testTimeout=60000 --maxWorkers=2` após três timeouts de 5 s em atlas de gás.
- Oito mutações temporárias via transformação em memória no Vitest produziram falhas: antecipação do marco, despacho duplo, timer sem cancelamento, escala fixa, listener residual, borda exclusiva, dependência da largura e segundo sorteio de posição. Sem mutações, os 137 testes focados passaram.
- `pnpm exec tsc --noEmit` ainda aponta declarações não utilizadas e ausência de `@mui/types` em arquivos externos à mudança. Build completo não executado.

## Inventário e pré-carga

| Medida | Antes | Depois |
|---|---:|---:|
| RGBA de todos os atlas FX | 57.712.308 | 61.116.660 |
| Folha avulsa da abóbora | 3.932.160 | 0 |
| Soma em bytes | 61.644.468 | 61.116.660 |

A economia líquida é de 527.808 bytes. O conjunto continua acima da referência de 30 MiB. Atlas de 1043 × 816 px, 3.404.352 bytes RGBA, PNG de 923.115 bytes e JSON de 19.052 bytes. `pnpm atlas:fx --check` verifica o inventário e as páginas; nenhum outro atlas mudou.

Busca por `explosive_pumpkin`, caminho literal e classe em runtime, debug, testes, scripts e inventário: após a migração só restam as verificações negativas e registros históricos da folha. Removido `public/assets/particles/explosive_pumpkin.png`. A carga manual passou de uma para zero. `FxContracts` verifica uma requisição por atlas registrado, inclusive `fx-explosive-pumpkin`, e zero quando residente. As cargas avulsas restantes têm consumidores: `blood` em `Creature` e `ParticleBurstPool`, `death_particles` em `DeathSkullFx`, `SoulParticles` e `Xfx`, `deathbolt` em `Deathbolt`.
