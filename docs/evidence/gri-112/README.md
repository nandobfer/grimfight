# GRI-112 — gelo da Jadis

Comparação na arena, em pixels de jogo: **legado à esquerda, atlas à direita**. Os WebP são amostras em câmera lenta, não medições de FPS.

| Captura | O que conferir |
| --- | --- |
| [Combate](combat.webp) | Disparo, impacto e duas conjurações sobrepostas |
| [Voo](flight.webp) | Oito orientações e a ampliação do Reno |
| [Quinto ataque do Reno](contact.webp) | Exceção: primeira revisão do atlas à esquerda e ponta corrigida à direita |
| [Área](bounds.webp) | Contorno verde = retângulo Arcade da tempestade |
| [Loop](loop.webp) | Cinco quadros da tempestade e a passagem para o ciclo seguinte |
| [Congelamento](freeze.webp) | Formação, deslocamento sem evento `move` e soltura com dano ainda ativo |
| [Simultâneos](simultaneous.webp) | Segunda tempestade, IceSpike legado, FireHit e prisões compartilhadas |

## Método e resultados

Referência `b4d8e2d2`, Phaser 3.90, Chromium headless (Playwright 1.65.1), Canvas sem luzes. `combat-check.mjs` abre Nova Masmorra, fixa os passos de simulação e do Arcade em 60 Hz e substitui a IA por atualização de status, profundidade e HUD. Atores, disparos, overlaps, condições e dano são os do jogo. A semente é 112. A primeira rodada de medição mostrou variação de valores até entre execuções do legado: `Math.random` também atende a cena iniciada em tempo real. O roteiro final usa uma sequência própria apenas durante `mage.calculateDamage`, guarda cada sorteio e compara também o estado final do `Phaser.Math.RND` compartilhado. Não é uma prova de equivalência de todas as chamadas globais de `Math.random` fora do cálculo de dano.

`before.json` e `after.json` coincidem em limites, 31 amostras da trajetória, ângulos, transições de congelamento, 146 sorteios da Jadis e 74 chamadas a `takeDamage` (passo, unidade, valor e tipo). São 73 impactos da Jadis e um contato de valor zero na demonstração auxiliar do tiro grande, com Reno fora do time; a perfuração com Reno no time é testada em `IceShardCombat.test.ts`. Os índices são Jadis, alvo central, borda, entrada tardia, externo e invocação. A invocação entra no passo 133, a unidade tardia no 183. O alvo central muda de lugar e a segunda área alcança o externo no passo 209.

`bounds` mede largura, altura e deslocamento de `body.center`. O estilhaço comum mede 1,44 × 1,44 com início a −7,2 nos dois eixos. O centro geométrico é −6,48, mas o Arcade arredonda a meia extensão para baixo no cálculo de `center`. Tiro grande e nevasca medem respectivamente 36 × 36 e 384 × 384, centralizados. O pico de sprites ativos acompanhados passou de 23 para 21. Antes do disparo e após as tempestades, `resources` registra os mesmos quatro colliders, cinco listeners de update, um de postupdate e zero luzes usadas. O roteiro alterna Econômico, Normal, Alto e Econômico. Os limites do Canvas se aplicam em todos os presets.

Inventário com tocha: **9.623.340 bytes RGBA**. A família adiciona 3.738.296 bytes RGBA, 467.455 bytes PNG e 10.080 bytes JSON. O maior atlas é Blizzard (396 × 1972). As páginas do piloto não mudaram.

O replay WebGL via SwiftShader (`before-webgl.json` / `after-webgl.json`) passou nas mesmas comparações. No atlas, entre Canvas e WebGL, só mudaram o identificador do renderizador e o pico de luzes, de zero para dezesseis. As imagens lado a lado são do Canvas. A simulação manual em passos fixos e a contenção da máquina compartilhada não permitem estimar FPS de hardware.

## Revisão do contato do Reno

`reno-before.json` (d6164df3) e `reno-after.json` usam Reno no time contra o mesmo esqueleto. O cenário descarta os quatro tiros comuns após o lançamento e deixa o Arcade resolver o quinto. Cada linha de `path` registra passo, x do disparo, frente do corpo, borda esquerda do alvo e ponta calculada com a origem e a escala exibidas. O aumento passou de cinco para duas vezes, com o pivô deslocado em direção à ponta. A ponta deixou de adiantar 57 px e coincide com a frente nos 23 passos medidos. A caixa continua centralizada, com 36 × 36 px. O disparo a 800 px/s acertou uma vez no passo 18, com o mesmo dano e trajetória nas duas revisões.

## Reprodução

1. Sirva a revisão anterior na porta 7513 e a nova na 7512, em diretórios separados, com `pnpm dev-nolog --host 127.0.0.1 --port PORTA`. Use servidores recém-iniciados, sem HMR durante a captura.
2. Em um diretório temporário independente (`$PW`), instale `playwright@1.65.1` com pnpm. Na raiz do jogo, execute o comando abaixo para `LABEL=before` e `LABEL=after`. O volume `/pw` guarda os intermediários e `/out` recebe os JSONs. Para WebGL, acrescente `webgl` após `"$LABEL"`.

```sh
docker run --rm -i --network host --shm-size=1g -v "$PW:/pw" -v "$PWD/docs/evidence/gri-112:/out" -w /pw mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - "$LABEL" < docs/evidence/gri-112/combat-check.mjs
```

3. Para o contato, use o mesmo roteiro atual com `LABEL=reno-before` servindo `d6164df3` na porta 7512 e `LABEL=reno-after` servindo a correção nessa porta, ambos em Canvas.
4. `pnpm exec node docs/evidence/gri-112/preview-check.mjs` confere os JSONs versionados. Passe `"$PW"` para regenerar também os WebP a partir dos PNGs. `--webgl` inclui a comparação de `before-webgl.json` com `after-webgl.json`.

As capturas não substituem a aprovação artística da prévia jogável. Desempenho com GPU física e reprodução manual das sequências de Rukia e SkeletonCryomancer ficam para a prévia; os respectivos fluxos têm cobertura Vitest.
