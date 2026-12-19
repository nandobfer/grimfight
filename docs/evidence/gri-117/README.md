# GRI-117 · Luz sagrada de Melo

## Combate misto final (v4)

Legado à esquerda, v4 à direita: [Canvas](mixed-v4-canvas.webp) · [WebGL](mixed-v4-webgl.webp). Cada comparação cobre 184 passos: Normal a 1× (0–107), Econômico a 2× (108–135) e Alto a 1× sem vagas de luz (136–183). Em Canvas não há luz dinâmica. No WebGL, seis impactos receberam luz no Normal; nos dois trechos seguintes o uso ficou em zero. O passo 120 mostra juntos os disparos, as bênçãos e os impactos sem luz dinâmica.

Nos dois renderizadores, `mixed-v4-*.json` registra 31 curas e 53 criações de FX idênticas às do legado, 10 acertos, 112 amostras de trajetória e 27 contatos sagrados (9 em criaturas e 18 em superfícies), cada um com um HolyHit. O último par de diagonais alcança as paredes no passo 180, antes do reset no 184. Não restaram sprites da família nem luzes.

O comparador reconstrói a trajetória a partir das origens e ângulos legados, da velocidade de voo e do primeiro contato medido por direção na v4. O centro físico coincide com o sprite em todas as amostras. No primeiro grupo, o tiro para a direita chega no passo 16 e o vertical no 19 (antes, 20 e 15). A ordem das rolagens brutas permanece igual, mas os dois inimigos recebem essas rolagens em ordem inversa. A verificação aplica a mitigação observada no legado para cada vítima e acompanha a vida restante a cada golpe. O ataque direcionado do passo 60 chega no 76. Megumin e Lalatina mantêm seus passos, alvos e danos.

### Revisões das evidências

- `before-*`: legado `f8762c38f3a5988846241ff884c1e20ed08f09b1`.
- `after-*`: histórico da v3, sem commit próprio. Blobs Git dos JSONs Canvas e WebGL: `ee8643235ec27c8de70e8e644de81f76b9cc8894` e `d35caee231e6bcc95a9b9eb9f69f0b1ba62c86c8`. A igualdade integral com o legado vale para essa comparação histórica.
- `mixed-v4-*`: worktree sobre `a9139cc7555b28f9866cc15f25afd5e61877078c`, incluindo mudanças locais. Para identificar a revisão exata, seguem os blobs Git dos arquivos do jogo alterados ou adicionados em relação a essa base e do roteiro (`git hash-object <arquivo>` na raiz):

```text
c1811722b48a2ae384bbfddaa25f571bc0208b30  src/game/fx/HolyCombatGeometry.ts
1e7175ab55b977baec04d23b9a0304efc5d16048  src/game/objects/Projectile/Holybolt.ts
d0fecf68855b655528ac20038d236cae07fe76f1  src/game/fx/HolyHit.ts
f46dd820279c8f50909dd9d7fee3c476e32a41fa  src/game/scenes/Game.ts
96e54e0eba5dd22b358a598f8fb82e37173e068a  src/game/fx/EdnoSpectralShield.ts
f044c84f4da428a6c1ed80ca90fbc2fb3c46a0e9  src/game/fx/FxSprite.ts
4355f26f064450e05cdf26387fe5fb075240203f  src/game/fx/visual/EffectVisualRegistry.ts
f0b75f1999c64871fd170e63c96ff2f555cce5b2  src/game/objects/Projectile/Projectile.ts
81abf774e807e7e6863215430269946d2ae7c070  public/assets/particles/rig/holy-hit.json
38a432431c37d2e0968bb4802550d345f439040a  public/assets/particles/rig/holy-hit.png
97adbea344de6dc1729febcc1f0149b95b0ef57f  docs/evidence/gri-117/combat.mjs
```

## Tamanho e alvo do Holybolt (v4)

Comparação v3 à esquerda e v4 à direita: [Canvas](holybolt-targeting-canvas.webp) · [WebGL](holybolt-targeting-webgl.webp). Nos quadros técnicos de [Canvas](holybolt-targeting-canvas.png) e [WebGL](holybolt-targeting-webgl.png), a linha ciano indica a trajetória e o círculo vermelho marca o centro físico após o passo do Arcade.

Melo mira o esqueleto de armadura (índice 5) e troca de alvo logo após lançar o projétil. O esqueleto vizinho (6) ocupa três posições, nos perfis Normal a 1×, Alto a 2× e Econômico a 1×. Na v3 o vizinho recebe os três golpes. Na v4 o esqueleto de armadura recebe os três, com um HolyHit por contato. As rolagens brutas são iguais; a armadura da nova vítima reduz o dano final. O quadro exibido passa de 80 × 40 para 40 × 20 px. O corpo mantém o diâmetro de 1,4 px e perde o deslocamento nos dois eixos.

### Reconstruir a v3 para o ensaio de mira

O commit `a9139cc7` sozinho ainda não despacha `holy` para `HolyHit`. O [patch de reprodução](target-v3.patch) acrescenta o runtime do impacto, seu atlas PNG/JSON e as correções de iluminação e contato presentes na captura de mira. Preserva o tamanho, o deslocamento e a seleção por primeiro contato da v3. A referência é específica de `target-v3`; os registros históricos `after-*` foram capturados antes das correções de contato.

Na raiz da entrega v4, crie uma cópia temporária. Use o `combat.mjs` da **entrega v4** nos dois ensaios. O patch só deve ser aplicado na cópia:

```sh
OUT="$PWD/docs/evidence/gri-117"
TMP_V3=$(mktemp -d)
git clone --shared --no-checkout . "$TMP_V3/game"
git -C "$TMP_V3/game" checkout --detach a9139cc7555b28f9866cc15f25afd5e61877078c
git -C "$TMP_V3/game" apply --check "$OUT/target-v3.patch"
git -C "$TMP_V3/game" apply --index "$OUT/target-v3.patch"
git -C "$TMP_V3/game" write-tree
# Árvore esperada: 25d1be544514205f7edb9acad3002c6481118270
pnpm --dir "$TMP_V3/game" install --frozen-lockfile
pnpm --dir "$TMP_V3/game" dev-nolog --host 127.0.0.1 --port 7717 --strictPort
```

Em outro terminal, siga [Reproduzir](#reproduzir) com `LABEL=target-v3` nos modos `canvas` e `webgl`. Para conferir sem sobrescrever os JSONs históricos, monte uma pasta vazia em `/out`, mantendo `"$OUT/combat.mjs"` como entrada. Compare os dois `target-v3-*.json` gerados com os desta pasta. O vizinho (6) deve receber os três golpes e os três impactos.

Encerre o servidor da cópia e sirva a entrega v4 na mesma porta. Repita com `LABEL=target-v4` e o mesmo diretório `PW` para os PNGs. Execute `pnpm exec node docs/evidence/gri-117/compare.mjs "$PW" targeting` na entrega para montar as comparações. Sem argumentos, o comparador verifica os JSONs das duas versões e as referências históricas.

## Impacto sagrado (v3)

Voo iluminado da v2 à esquerda e contato da v3 à direita: [WebGL](holy-hit-webgl.webp) · [Canvas](holy-hit-canvas.webp). Folhas da estrela: [1×](holy-hit-1.png) · [4×](holy-hit-4.png). No passo 20, observe o esqueleto à direita com o orçamento ocupado; no 80, o mesmo alvo recebe o pulso de luz. O fogo de Megumin atinge o outro alvo no passo 84.

Em cada renderizador houve 26 contatos e 26 impactos (9 em criaturas e 17 em superfícies), até cinco simultâneos. `contacts` guarda passo, posição e índice da vítima ou `surface`; `impacts` registra independentemente a criação do sprite, primeiro quadro, luz e passo de destruição. Seis impactos receberam luz em WebGL. O último grupo foi interrompido pelo reset no passo 184, sem sprites nem luzes restantes. Os eventos e trajetórias da comparação com o legado abaixo continuam idênticos.

`timing-webgl.json` isola o pulso no Alto após revogar as luzes iniciais. O Phaser real concluiu uma vez, em 15 passos a 1×, 8 a 2× e 10 mudando de 1× para 2× após cinco passos, liberando a vaga em todos os casos. O comparador deriva a duração do clipe exportado. A interceptação de Edno, Smite, o ataque de Rokmora, absorção, morte e descarte são cobertos nos testes de integração. Permanecem intactos `HolyShield.onHit`, `SmiteAura.applyModifier`, a estrela de Rokmora, `resolveIncomingDamage` e a interceptação de Edno, além dos caminhos relacionados abaixo.

As oito mutações temporárias no carregamento dos módulos pelo Vitest foram detectadas: contato ausente, duplicado ou deslocado; dano adicional; loop infinito; luz retida; sorteio de gameplay; raio das centelhas ignorado. A execução normal não usa essas transformações.

Única página adicionada: `holy-hit` (162 × 155, 100.440 bytes RGBA). Total de FX com tocha: 14.515.100 bytes (13,84 MiB de 30 MiB). Pré-carga única verificada nos dois renderizadores e em `FxContracts`; `pnpm atlas:fx --check` passou sem mudança nos atlas anteriores.

## Correção da iluminação do disparo

Compare o atlas da primeira prévia (`6f4c8b24`, à esquerda) com a luz dourada ativada (à direita): [Masmorra a 1×](lighting-1x.webp) · [Trono Infernal a 2×](lighting-2x.webp). As duas animações mostram cada passo da simulação com metade da velocidade de reprodução para facilitar a inspeção do piso.

O ensaio isola um disparo no perfil Alto e muda para Econômico antes de destruí-lo. A troca deve remover a luz sem interromper o voo. `focus1-webgl.json` e `focus2-webgl.json` guardam velocidade, posições do sprite e da luz, raio e intensidade após cada passo completo, no mesmo quadro da captura. A primeira amostra já inclui o deslocamento a partir de x=242. No combate misto, `illumination` registra o passo e as duas posições a cada seis passos. O comparador também confere essas coordenadas com a trajetória `path` do mesmo quadro. O roteiro verifica o orçamento compartilhado durante a execução.

O primeiro ensaio de iluminação atingiu intensidade 3,5 e perdeu detalhes do rosto de Melo. Mantivemos o raio de 70 a 100 px e reduzimos a oscilação para 1,4 a 2. A cor é a do `HolyShield`. A textura permanece a da primeira prévia. Os testes falharam com emissão ausente, luz parada na origem e descarte omitido (sobraram uma luz, um tween e um listener).

## Histórico: comparação da v3 com as folhas legadas

Legado `f8762c38` à esquerda, atlas à direita. Os recortes têm 384 × 352 px por lado, sem zoom. Abra os WebP para ver as animações.

| Masmorra (Canvas) | Trono Infernal (WebGL, SwiftShader) |
| --- | --- |
| [Combate em Canvas](canvas.webp) | [Combate em WebGL](webgl.webp) |
| Holybolt [1×](holybolt-1.png) · [4×](holybolt-4.png) | HolyHeal [1×](holy-heal-1.png) · [4×](holy-heal-4.png) |

## Leitura da captura

- No passo 0, Melo dispara em oito direções e recebe mana para conjurar Healing Prayer. Da esquerda para a direita, as bênçãos aparecem sobre Lalatina, Dranho e Iago. A ordem de cura por proporção de vida é Dranho, Iago, Lalatina. Megumin fica de fora.
- No passo 52 a oração alcança os mesmos três aliados. Holy cura Lalatina e o voto traseiro de Lalatina cura Dranho. Cada cura tem sua própria instância. O escudo de Iago, o projétil de Lalatina e o fogo de Megumin aparecem juntos. No passo 60 Melo dispara um ataque básico contra o esqueleto à direita.
- Cada gravação de combate misto passa por Normal a 1×, Econômico a 2× e Alto a 1× com orçamento de luz zerado. Os halos permanecem separados em Canvas. Com cinco luzes próximas no WebGL, há saturação momentânea sobre as criaturas nos dois visuais. Mantivemos os parâmetros das curas. `lights` conta as luzes da família, `used` mede o pico compartilhado antes dos passos e `capacity` indica o limite do cenário. Não há reserva de vagas para o Holybolt: alguns dos oito disparos simultâneos ficam apenas com o halo da textura. SwiftShader não mede desempenho de GPU física; `stepMs` mede apenas a chamada de simulação e varia com a carga do host.

## Comparação automática do histórico (legado e v3)

`pnpm exec node docs/evidence/gri-117/compare.mjs` verifica os registros de combate e de iluminação. Em **cada** renderizador coincidiram os 94 eventos (31 curas, 10 acertos e 53 criações de FX) e as 116 amostras de trajetória. `path` guarda passo, x/y do sprite, x/y do centro Arcade, largura e meia largura, com cinco casas decimais. No primeiro passo horizontal o sprite está em (390,66667; 420) e o centro em (368,26667; 397,6). O diâmetro é 1,4 e o Arcade arredonda a meia largura para zero.

`events` registra passo, beneficiário, cura, autor, fonte, valor solicitado, recuperação efetiva e posição; para dano, passo, índice do alvo, acerto, atacante, tipo, valor de entrada, dano, vida, escudo e bloqueio de mana. Os inimigos são 5 (esqueleto de armadura) e 6 (esqueleto). Para FX, o último campo é a largura lógica da cura ou rotação inicial do disparo.

Picos de sprites por preset: 11/15/15. Luzes próprias: 0/0/0 no Canvas e 5/0/0 no WebGL. `resetFloor` durante voo e cura deixou zero sprites ativos da família. `HolyLifecycle` mede separadamente luzes, tweens, timers, colliders, grupos e listeners contra a contagem inicial. A retomada com gerenciador compartilhado, curas com menos aliados, desvios, paredes e interceptações são exercitados em testes, fora das gravações.

O fluxo preservado passa por `Melo.landAttack/castAbility`, `Lalatina.castAbility`, `HolyTrait.applyModifier`, `CreatureGroup.getChildren/getLowestHealth`, `Projectile.fire/fireAtAngle/handleOverlap/onHit/onHitWall`, `Creature.onAttackLand` e `CreatureCombat.landAttack/takeDamage/onHit/heal`. As três mutações temporárias (centro deslocado em 1 px, oração duplicada e raio horizontal de halo ignorado) falharam nos testes correspondentes e foram revertidas.

Inventário RGBA incluindo tocha: 12.648.076 → 14.414.660 bytes. Holybolt adiciona 280.120 e HolyHeal 1.486.464. Nenhum outro atlas mudou.

## Reproduzir

Use o mesmo `combat.mjs` desta entrega nas duas revisões. Sirva uma revisão por vez com `pnpm dev-nolog --host 127.0.0.1 --port 7717 --strictPort`. O roteiro abre Nova Masmorra, permite cinco unidades no primeiro andar somente na página de teste, inicia `RoundFlow`, imobiliza as unidades e avança o Phaser em passos de 1/60 s. Mantém uma sequência determinística separada para os cálculos de combate. Um quadro é salvo a cada dois passos.

Com `OUT` apontando para esta pasta na revisão nova e `PW` para uma pasta temporária gravável com Playwright 1.65.1 instalado localmente via pnpm, execute para `LABEL=before` no legado e `LABEL=mixed-v4` na revisão final. Reserve `LABEL=after` para o histórico da v3:

```sh
for MODE in canvas webgl; do
  docker run --rm -i --network host -v "$PW:/pw" -v "$OUT:/out" -w /pw \
    mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - "$LABEL" "$MODE" < "$OUT/combat.mjs"
done
```

Execute `pnpm exec node docs/evidence/gri-117/compare.mjs "$PW" mixed-v4` para validar os JSONs e montar os dois WebP finais. Sem argumentos, o comando valida todas as comparações a partir dos JSONs, sem precisar dos PNGs.

Para os voos isolados, execute o mesmo comando Docker com `MODE=webgl` e `LABEL=unlit1` e `unlit2` na primeira prévia (`6f4c8b24`, monte `$PW` também em `/out` para os JSONs temporários). Use `focus1` e `focus2` na revisão corrigida, com a montagem original. Se o pnpm instalou o Playwright no `node_modules` da pasta pai de `$PW`, monte também `-v "$(dirname "$PW")/node_modules:/node_modules:ro"`.

Para a referência sem impacto, capture também `LABEL=v2` nos dois modos antes de incluir o caso `holy` em `Game.onHitFx` (JSONs temporários em `$PW`). Na revisão nova capture `LABEL=timing` em WebGL. `pnpm exec node docs/evidence/gri-117/compare.mjs "$PW"` verifica os registros e monta os seis WebP. Para as folhas, use `pnpm atlas:fx --only holybolt --sheet "$OUT"` e repita com `holy-heal` e `holy-hit`.
