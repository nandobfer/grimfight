# GRI-130 · Flame Slash

Comparação no tabuleiro com `b9073ad5` à esquerda e o atlas à direita. Abra os WebP em tamanho original para ver cada metade a 1×.

| Captura | O que observar |
| --- | --- |
| [Canvas](canvas.webp) · [dados](canvas.json) | Salto, corte horizontal, salto interrompido, direita, baixo, esquerda, dois Fandrals com Megumin e golpe acelerado. |
| [WebGL](webgl.webp) · [dados](webgl.json) | Mesma sequência com SwiftShader; Normal, Econômico e Alto. Os cortes continuam luminosos quando a cena fica sem luz dinâmica. |
| [Borda](edge.webp) · [dados](edge.json) | Primeira coluna, orçamento de luzes zerado. Interrupção durante a formação, faixa reduzida, último abate e retorno à preparação. |
| [Folha 4×](flame-slash-4.png) | Leia da esquerda para a direita, de cima para baixo. A segunda linha começa com o cruzamento no contato. |

## Comparação

O roteiro congela as decisões automáticas das unidades e controla a posição inicial, o destino do salto e as sementes. Usa as classes do jogo, corpos Arcade, tweens, dano, feedback e renderização Phaser. Cada passo simula 1/60 s. A captura amostra a cada dois passos em Canvas e quatro em WebGL. `preview-check.mjs` exige igualdade exata entre as duas revisões para todos os campos de combate antes de gravar uma cópia comum dos dados. `seen` contém os quadros encontrados na versão nova.

- Os contatos do Fandral principal ocorreram nos passos 20, 73, 105, 137, 169 e 201. `contacts` contém passo, direção, limites e distâncias dos dois corpos até o limite direito. No primeiro impacto o alvo 3 e o corpo 4 junto ao limite recebem dano; o corpo 5 a meio pixel de distância escapa. Na borda a largura do envelope cai de 319,77 para 231,67 px.
- Em cada execução principal houve 12 danos diretos de Flame Slash, 63 pulsos, uma Explosion e um ataque de Megumin. `events` registra passo, índice do alvo, fonte, dano de entrada e perda de vida. Os 77 eventos de `onHitFx`, posições do salto e contagens de luzes coincidiram. Pico de 15 luzes em WebGL e zero em Canvas. Os números flutuantes aparecem nos vídeos; a comparação automatizada usa o dano, sem OCR.
- `edge` isola o dano direto sem avançar os pulsos. Os contatos ocorreram nos passos 31 e 81. A interrupção anterior ficou sem dano. O alcance de borda inclui a margem de acerto além da ponta visível; `FireHit` identifica cada corpo atingido.
- **V13 / F1:** a partir da última conjuração, `edge` captura os passos ímpares para incluir o abate do esqueleto com 1 PV. Antes da correção, faltava o sprite na lista da câmera no passo 81. Agora `lethalContact` registra `flame-slash-6` nessa renderização, já em `idle` com `casting=false`. O sprite é destruído ao fim da renderização. O roteiro rejeita resíduos a partir desse mesmo passo e verifica `perRoundFx` vazio no encerramento. Os cinco testes de regressão cobrem renderização, shutdown, nova mudança de estado, descarte de rodada e destruição externa.
- Contratos preservados: `castAbility`, `getValidFlameSlashTarget`, `failFlameSlashCast`, trajetória e duração de `jumpToFlameSlashTarget`, `executeFlameSlash`, `getFlameSlashBounds`, `getTargetsInFlameSlashBounds`, `getCreatureHitBounds`, `hitFlameSlashBounds`, cálculos de `FandralFlameSlash`, `calculateDamage`, `takeDamage`, `Dot`, `StatusEffect`, `Game.onHitFx` e `FollowingLight`. O contador do corte conserva easing, limiar interpolado e fallback único. Salto e golpe descartam callbacks tardios.

## Reprodução

Sirva duas cópias com `pnpm dev-nolog --host 127.0.0.1 --port 17130 --strictPort` para a referência e porta `17131` para esta revisão. Para reproduzir manualmente, use Fandral contra esqueletos alinhados: primeiro fora de alcance, depois adjacente em cada lado e na primeira coluna. Compare o núcleo no primeiro número de dano, a dissipação e a ausência de garras durante o salto. Repita com Megumin, outro Fandral e velocidade 2×.

Para a captura automatizada, use Chromium com Playwright 1.65.1 em ambiente isolado, com `/out` gravável. Execute as duas linhas em cada modo (`canvas`, `webgl`, `edge`), salvando os arquivos na mesma pasta. WebGL por software pode demorar vários minutos.

```sh
node combat-check.mjs before canvas
node combat-check.mjs after canvas
```

Na raiz do projeto, passe ao comparador a pasta montada em `/out`:

```sh
pnpm exec node docs/evidence/gri-130/preview-check.mjs /out canvas
pnpm exec node docs/evidence/gri-130/preview-check.mjs /out webgl
pnpm exec node docs/evidence/gri-130/preview-check.mjs /out edge
pnpm atlas:fx --only flame-slash --sheet /tmp/opencode/gri-130
```

## Verificações

- `pnpm atlas:fx` e `pnpm atlas:fx --check`: inventário e pixels conferidos. Única adição: `flame-slash`, 227 × 847 px, 769.076 bytes RGBA. Total de 30.280.280 para 31.049.356 bytes (29,61 MiB). Uma solicitação de atlas `fx-flame-slash` pelo registro. Nenhuma página anterior alterada ou removida. Os cinco métodos de desenho tinham referências apenas em `Fandral.ts`.
- `pnpm exec vitest run __tests__/fx-rig __tests__/game-fx --maxWorkers=2`: 533 testes em 64 arquivos. O teste de velocidade usa o construtor de contador do Phaser e `Game.setGameSpeed`, com pausa e mudança em curso; tolerância de um passo de 5 ms.
- `FandralFlameSlash`, `FandralRigAtlas`, `PlayableCharacterContracts`, `FandralFlameSlashTiming`, `Dot` e `GraphicsQualityController`: 181 testes aprovados.
- Controles negativos via transformações temporárias do Vite em memória: inverter a varredura, usar largura recortada, consumir `RND.pick`, antecipar contato, repetir dano na conclusão, permitir atualização após cancelamento e duplicar a pré-carga. Respectivamente 4, 4, 4, 4, 4, 7 e 1 testes falharam. Nenhuma transformação faz parte do projeto.
- `pnpm exec tsc --noEmit --pretty false` falhou nas duas revisões. `cmp` confirmou diagnósticos idênticos, sem erro novo.
