# GRI-117 · Luz sagrada de Melo

## Correção da iluminação do disparo

Compare o atlas da primeira prévia (`6f4c8b24`, à esquerda) com a luz dourada ativada (à direita): [Masmorra a 1×](lighting-1x.webp) · [Trono Infernal a 2×](lighting-2x.webp). As duas animações mostram cada passo da simulação com metade da velocidade de reprodução para facilitar a inspeção do piso.

O ensaio isola um disparo no perfil Alto e muda para Econômico antes de destruí-lo. A troca deve remover a luz sem interromper o voo. `focus1-webgl.json` e `focus2-webgl.json` guardam velocidade, posição do sprite no início do passo, posição da luz após o `update`, raio e intensidade. O Arcade aplica o deslocamento no `postUpdate`, portanto o sprite renderizado já avançou um passo em relação à amostra da luz. No combate misto, `illumination` registra o passo e as duas posições a cada seis passos. O roteiro verifica o orçamento compartilhado durante a execução.

O primeiro ensaio de iluminação atingiu intensidade 3,5 e perdeu detalhes do rosto de Melo. Mantivemos o raio de 70 a 100 px e reduzimos a oscilação para 1,4 a 2. A cor é a do `HolyShield`. A textura permanece a da primeira prévia. Os testes falharam com emissão ausente, luz parada na origem e descarte omitido (sobraram uma luz, um tween e um listener).

## Comparação com as folhas legadas

Legado `f8762c38` à esquerda, atlas à direita. Os recortes têm 384 × 352 px por lado, sem zoom. Abra os WebP para ver as animações.

| Masmorra (Canvas) | Trono Infernal (WebGL, SwiftShader) |
| --- | --- |
| [Combate em Canvas](canvas.webp) | [Combate em WebGL](webgl.webp) |
| Holybolt [1×](holybolt-1.png) · [4×](holybolt-4.png) | HolyHeal [1×](holy-heal-1.png) · [4×](holy-heal-4.png) |

## Leitura da captura

- No passo 0, Melo dispara em oito direções e recebe mana para conjurar Healing Prayer. Da esquerda para a direita, as bênçãos aparecem sobre Lalatina, Dranho e Iago. A ordem de cura por proporção de vida é Dranho, Iago, Lalatina. Megumin fica de fora.
- No passo 52 a oração alcança os mesmos três aliados. Holy cura Lalatina e o voto traseiro de Lalatina cura Dranho. Cada cura tem sua própria instância. O escudo de Iago, o projétil de Lalatina e o fogo de Megumin aparecem juntos. No passo 60 Melo dispara um ataque básico contra o esqueleto à direita.
- Cada gravação de combate misto passa por Normal a 1×, Econômico a 2× e Alto a 1× com orçamento de luz zerado. Os halos permanecem separados em Canvas. Com cinco luzes próximas no WebGL, há saturação momentânea sobre as criaturas nos dois visuais. Mantivemos os parâmetros das curas. `lights` conta as luzes da família, `used` mede o pico compartilhado antes dos passos e `capacity` indica o limite do cenário. Não há reserva de vagas para o Holybolt: alguns dos oito disparos simultâneos ficam apenas com o halo da textura. SwiftShader não mede desempenho de GPU física; `stepMs` mede apenas a chamada de simulação e varia com a carga do host.

## Comparação automática

`pnpm exec node docs/evidence/gri-117/compare.mjs` verifica os registros de combate e de iluminação. Em **cada** renderizador coincidiram os 94 eventos (31 curas, 10 acertos e 53 criações de FX) e as 116 amostras de trajetória. `path` guarda passo, x/y do sprite, x/y do centro Arcade, largura e meia largura, com cinco casas decimais. No primeiro passo horizontal o sprite está em (390,66667; 420) e o centro em (368,26667; 397,6). O diâmetro é 1,4 e o Arcade arredonda a meia largura para zero.

`events` registra passo, beneficiário, cura, autor, fonte, valor solicitado, recuperação efetiva e posição; para dano, passo, índice do alvo, acerto, atacante, tipo, valor de entrada, dano, vida, escudo e bloqueio de mana. Os inimigos são 5 (esqueleto de armadura) e 6 (esqueleto). Para FX, o último campo é a largura lógica da cura ou rotação inicial do disparo.

Picos de sprites por preset: 11/15/15. Luzes próprias: 0/0/0 no Canvas e 5/0/0 no WebGL. `resetFloor` durante voo e cura deixou zero sprites ativos da família. `HolyLifecycle` mede separadamente luzes, tweens, timers, colliders, grupos e listeners contra a contagem inicial. A retomada com gerenciador compartilhado, curas com menos aliados, desvios, paredes e interceptações são exercitados em testes, fora das gravações.

O fluxo preservado passa por `Melo.landAttack/castAbility`, `Lalatina.castAbility`, `HolyTrait.applyModifier`, `CreatureGroup.getChildren/getLowestHealth`, `Projectile.fire/fireAtAngle/handleOverlap/onHit/onHitWall`, `Creature.onAttackLand` e `CreatureCombat.landAttack/takeDamage/onHit/heal`. As três mutações temporárias (centro deslocado em 1 px, oração duplicada e raio horizontal de halo ignorado) falharam nos testes correspondentes e foram revertidas.

Inventário RGBA incluindo tocha: 12.648.076 → 14.414.660 bytes. Holybolt adiciona 280.120 e HolyHeal 1.486.464. Nenhum outro atlas mudou.

## Reproduzir

Use o mesmo `combat.mjs` desta entrega nas duas revisões. Sirva uma revisão por vez com `pnpm dev-nolog --host 127.0.0.1 --port 7717 --strictPort`. O roteiro abre Nova Masmorra, permite cinco unidades no primeiro andar somente na página de teste, inicia `RoundFlow`, imobiliza as unidades e avança o Phaser em passos de 1/60 s. Mantém uma sequência determinística separada para os cálculos de combate. Um quadro é salvo a cada dois passos.

Com `OUT` apontando para esta pasta na revisão nova e `PW` para uma pasta temporária gravável com Playwright 1.65.1 instalado localmente via pnpm, execute para `LABEL=before` na base e `LABEL=after` na revisão nova:

```sh
for MODE in canvas webgl; do
  docker run --rm -i --network host -v "$PW:/pw" -v "$OUT:/out" -w /pw \
    mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - "$LABEL" "$MODE" < "$OUT/combat.mjs"
done
```

Para os voos isolados, execute o mesmo comando Docker com `MODE=webgl` e `LABEL=unlit1` e `unlit2` na primeira prévia (`6f4c8b24`, monte `$PW` também em `/out` para os JSONs temporários). Use `focus1` e `focus2` na revisão corrigida, com a montagem original. Se o pnpm instalou o Playwright no `node_modules` da pasta pai de `$PW`, monte também `-v "$(dirname "$PW")/node_modules:/node_modules:ro"`.

Na revisão nova, `pnpm exec node docs/evidence/gri-117/compare.mjs "$PW"` verifica os registros e monta os quatro WebP. Para as folhas, use `pnpm atlas:fx --only holybolt --sheet "$OUT"` e repita com `holy-heal`.
