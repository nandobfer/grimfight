# GRI-133 · Serpent Volley

À esquerda, `origin/main` em `fe632ded`. À direita, a GRI-133 sobre a mesma revisão. Cada lado é um recorte de 480 × 360 do canvas, sem redimensionamento. Os círculos magenta são uma sobreposição de diagnóstico aplicada só na captura, com o centro e o raio do Arcade.

![Canvas, Econômico](canvas.webp)

![WebGL, Normal e Alto](webgl.webp)

![Contato em câmera lenta](impact.webp)

O primeiro ataque é uma flecha. A primeira salva segue um esqueleto em movimento e muda de direção quando ele morre. Na segunda parte duas Nalas disparam junto com a Fireball e a Explosion da Megumin. A velocidade passa para 2× durante o voo. A concentração das cabeças na aproximação do alvo reflete a convergência das trajetórias; os corpos podem se sobrepor nesse trecho. O respingo usa o centro do corpo Arcade capturado no callback de contato. `PoisonHit` permanece centrado no alvo.

## Fontes e folhas

| Peça | Tamanho real | Ampliação | RGBA da página (bytes) |
|---|---|---|---:|
| Cabeça | [1×](nala-serpent-head-1.png) | [4×](nala-serpent-head-4.png) | 106.392 |
| Corpo | [1×](nala-serpent-body-1.png) | [4×](nala-serpent-body-4.png) | 58.368 |
| Cauda | [1×](nala-serpent-tail-1.png) | [4×](nala-serpent-tail-4.png) | 64.240 |
| Respingo | [1×](nala-serpent-splash-1.png) | [4×](nala-serpent-splash-4.png) | 139.620 |

`parts/nala-serpent.ts` e os quatro módulos `assets-src/fx/nala-serpent-*` usam a paleta e os materiais de `parts/poison.ts`. O atlas fornece silhueta e brilho. A Zone existente fornece posição e direção; o histórico circular do voo fornece a curva do corpo. Cada serpente tem seis sprites sem física em lugar de um Graphics; a salva dupla chegou a 60 sprites. Há um acompanhamento adicional de `postupdate` por Zone. Nenhum timer, collider ou luz adicional para o voo. O respingo substitui o Graphics e tween anteriores por uma reprodução única com corpo desabilitado.

## Comparação de combate

| Execução | Amostras de voo | Chamadas de dano | Serpent Volley | Vida perdida pela habilidade |
|---|---:|---:|---:|---:|
| [Canvas](canvas.json) | 610 | 78 | 75 | 497,279817 |
| [WebGL](webgl.json) | 612 | 78 | 75 | 505,968456 |

Cada linha compara a mesma configuração antes e depois. Os dois renderizadores têm sequências próprias. `compare.mjs` exige igualdade exata entre revisões para cada `flight` (passo, índice, x, y, vx, vy, raio) e `events` (passo, vítima, origem, elemento, entrada, retorno de `takeDamage`, perda de vida). Os JSON guardam a série comum a cada par. Cada execução acompanhou 15 Zones de raio 7. A cabeça deve coincidir com o centro após cada passo com tolerância inferior a 0,001 px. A simulação dura 315 passos; o vídeo mostra os primeiros 180, com uma amostra a cada três passos. Os eventos contabilizam a janela simulada. O teste de combate avança os venenos até a expiração e confere texto frontal e de fundo, posição, visibilidade e perda de vida em cada pulso.

Regras preservadas: `Nala.landAttack` e `castAbility`, `NalaHomingSerpent.update`, `getHomingTarget`, `addOverlap` e `onHit`, `calculateNalaSerpentImpactDamage`, `calculateNalaSerpentDotTickDamage`, `CreatureCombat.takeDamage`, `Dot.advance` e `tick`, `Game.onHitFx`. O primeiro inimigo elegível, inclusive minion, pode interceptar o voo. A interceptação por minion é exercitada em `NalaCombatFlow.test.ts` por callback de overlap, fora do vídeo. Os testes de ciclo de vida cobrem interrupção, expiração, descarte repetido, dono, estado e cena.

### Correções da revisão 1

- **Contato:** `combat.mjs` intercepta o callback de overlap do Arcade, captura o centro antes da aplicação de dano e confere o único respingo criado antes de retornar à física. Na revisão `af370a43`, o teste falhou no passo 84 do Canvas, com atraso de 5,67 px. A correção exige igualdade exata nos dois eixos, inclusive em passos acelerados com a Zone até 11,33 px atrás. `contacts` registra passo, índice da serpente, centro x/y e distância até a Zone ainda sem sincronização.
- **Veneno:** a reprodução mantém `CreatureGroup.preUpdate → Creature.update → selfUpdate → status.tick`. O cenário controla as decisões de alvo e inicia as unidades sem mana para evitar conjurações adicionais durante a medição. O observador verifica o delta recebido por cada `Dot` a 60 Hz e a transição para 2× no passo 146. `poisons` registra início, vítima, passos dos pulsos e expiração por aplicação. No Canvas, por exemplo, a aplicação do passo 84 pulsou em 85, 144, 175 e 205 e expirou em 235. `compare.mjs` compara também `contacts` e `poisons` integralmente entre revisões.

## Pré-carga

O inventário atual exclui a tocha histórica. O total dos atlas passou de 34.633.716 para 35.002.336 bytes RGBA (+368.620), acima da referência de 30 MiB já na base. `FxContracts` cruza todas as páginas com o inventário, verifica uma carga de cada atlas da Nala e zero ao repetir com a textura residente. O navegador requisitou um PNG e um JSON por peça. Nenhum atlas anterior mudou.

Busca pelas chaves e caminhos em código, testes, scripts, documentação, inventários e variantes antes da edição: cada linha abaixo tinha só a declaração em `Preloader.ts`. Foram retiradas da pré-carga, sem excluir arquivos. O atlas ativo `magic-circle` usa chave e caminho distintos de `magic_circle`.

| Chave / arquivo em `public/assets/particles/` | Cargas antes → depois | Bytes RGBA retirados |
|---|---:|---:|
| `poison_magic.png` | 1 → 0 | 262.144 |
| `magic_circle.png` | 1 → 0 | 2.949.120 |
| `levelup_fx.png` | 1 → 0 | 2.949.120 |
| `dark_particles.png` | 1 → 0 | 3.686.400 |

Somando os atlas e essas quatro folhas, o custo passou de 44.480.500 para 35.002.336 bytes. Esta conta usa largura × altura × 4, sem mipmaps ou outros recursos da cena.

## Verificações

`pnpm atlas:fx --check` passou. A execução conjunta de `__tests__/fx-rig`, `__tests__/game-fx`, `NalaSerpents`, `NalaRigAtlas`, `NalaCombatFlow`, `PoisonCombatFlow`, `Dot`, `CombatClock` e `BattleEndCleanup` passou com 651 testes em 80 arquivos. Como controle negativo, o cenário de teste avançou temporariamente o `Dot` ao adicionar `NalaSerpentSplashFx` à cena. Os dois casos de interceptação falharam por exibir dois números de dano no lugar de um. A mutação foi retirada.

## Reprodução

1. Em cada revisão, rode `pnpm install --frozen-lockfile` e `pnpm dev-nolog --port 17733 --strictPort`. Use os dois scripts desta pasta para ambas as revisões.
2. Com Docker Linux, prepare uma pasta externa gravável: `mkdir -p /tmp/opencode/nala133` e `pnpm --dir /tmp/opencode/nala133 add playwright@1.65.1`.
3. Execute o comando abaixo para `before canvas` e `before webgl` na base, e `after canvas` e `after webgl` na alteração. O script abre Nova Masmorra e controla o relógio, a formação e os disparos na cena real. A IA de movimentação é substituída por velocidades conhecidas. A simulação usa os overlaps e a física do jogo.

```sh
docker run --rm -i --network host --ipc=host -v /tmp/opencode/nala133:/out -w /out mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - after canvas < docs/evidence/gri-133/combat.mjs
```

4. Na alteração, rode `pnpm exec node docs/evidence/gri-133/compare.mjs /tmp/opencode/nala133`. Para as folhas, rode `pnpm atlas:fx --sheet /tmp/opencode/nala133/sheets` e copie somente `nala-serpent-*.png` dessa pasta. Confira com `pnpm atlas:fx --check`.
5. Para revisão manual, no debug coloque Nala na retaguarda, um inimigo próximo e outro afastado. Elimine o primeiro durante a perseguição. Repita com uma invocação cruzando o caminho, outra Nala e Megumin. Alterne os presets e encerre a rodada durante uma salva.
