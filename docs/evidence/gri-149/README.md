# GRI-149 · Divisão do Slime

![Canvas em escala real: original à esquerda e atlas à direita](comparison.webp)

[Sequência do atlas a 1×](slime-split-splash-1.png) · [4×](slime-split-splash-4.png)

À esquerda de cada arena, o dano faz o Slime comum se dividir. À direita, o chefe usa Ooze Bloom. O volume crescido ainda cobre o original enquanto derrete. As gotas laterais deixam o centro aberto; nas gerações pequenas, o contraste da borda e o contato no piso são os sinais mais visíveis.

| Passo a 60 Hz | WebGL | Respingos novos |
| --- | --- | ---: |
| 1 | [Alto: dano e habilidade, 1×](high.png) | 4 |
| 72 | [Normal: duas linhagens e Megumin](normal.png), aceleração para 2× no passo 90 | 4 |
| 143 | [Econômico: geração menor a 2×](low.png) | 2 |
| 187 | [Cura no limite da geração](heal.png) | 0 |
| 230 | [Outra divisão do chefe](split.png) | 2 |
| 242 | [Reinício durante a reprodução](reset.png) | 0 |

## Comparação

Chromium via Playwright 1.65.1 (Linux, Canvas sem GPU e WebGL SwiftShader). Referência: módulo `Slime.ts` de `30f11994`, servido pelo Vite antes da troca. A comparação injeta somente esse módulo na versão `before`, com o restante da aplicação igual. A IA e o movimento autônomo ficam suspensos; o roteiro fixa posições e sorteios, avança o Phaser e chama os métodos reais de dano, habilidade, velocidade e reinício. O WebP coloca dois recortes de 440 × 260 lado a lado sem redimensionamento, amostrados a cada três passos. O WebGL renderiza apenas os quadros de inspeção. Esses registros medem tempo de simulação, sem avaliar FPS do dispositivo.

`compare.mjs` confirmou igualdade dos eventos em [Canvas antes](before-canvas.json) e [depois](after-canvas.json), e em [WebGL antes](before-webgl.json) e [depois](after-webgl.json). Cada linha de `units` contém x, y, escala, vida, geração, alvo igual à Megumin e invulnerabilidade. O estado do RNG do Phaser também coincidiu. Os intervalos de reprodução conferem com o clipe dentro de um passo, inclusive ao acelerar. Os dois sprites restantes foram destruídos no reinício.

`takeDamage`, `landAttack`, `castAbility`, `grow`, `playBloom`, `evaluateSplit`, `split`, `applySplitStats`, política de divisão, spawn, remoção de alvos e timer de bloqueio permanecem intactos. Um sprite por metade substitui um Graphics e seu tween. O máximo simultâneo no cenário foi de quatro respingos. Sem luzes, emissores, colliders ou timers adicionais.

## Custo e testes

O inventário da base passou de 61.116.660 para 62.128.500 bytes RGBA, acima de 30 MiB no agregado. A família de fogo permanece igual. A nova página 372 × 680 custa 1.011.840 bytes RGBA, PNG de 158.042 bytes e JSON de 9.855 bytes. O registro solicita o atlas uma vez e pula a carga se residente. O efeito procedural anterior não tinha textura para retirar. Nenhum arquivo removido ou outro atlas alterado.

- `pnpm atlas:fx` e `pnpm atlas:fx --check`: pixels, metadados e inventário conferidos.
- `pnpm test __tests__/fx-rig __tests__/game-fx --maxWorkers=2`: 122 arquivos passaram na primeira execução. Após corrigir o sprite de teste, `SlimeSplitSplashLifecycle` passou com o gerenciador real. Dois casos de nuvens ultrapassaram 5 s; `pnpm test FirePilotVisuals --testTimeout=30000 --maxWorkers=1` passou nos 119 casos.
- `pnpm test SlimeSplitFlow SlimeSplitPolicy SlimeRigCombatFlow SlimeRig MovementSplitRestartFlows DranhoCombatFlow LudensTempest BattleEndCleanup SlimeVisuals SlimeSplitSplashLifecycle --maxWorkers=2`: 99 casos passaram, incluindo parede, espaço insuficiente, quatro direções, interrupção e nova emissão. O cenário de movimento sem clipe de casting emite o aviso de fallback.

## Reprodução

Usar `pnpm dev-nolog --host 127.0.0.1 --port 19149` e um diretório externo `$PW_DIR` com Playwright 1.65.1. Com o Vite na revisão de referência, salvar o módulo via `curl -fsS http://127.0.0.1:19149/src/game/creature/monsters/Slime.ts -o "$PW_DIR/base.js"`. Voltar à versão nova e executar a partir da raiz:

```sh
for label in before after; do
  for mode in canvas webgl; do
    docker run --rm --network host -v "$PW_DIR:/pw" -w /pw -i mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - "$label" "$mode" < docs/evidence/gri-149/capture.mjs
  done
done
pnpm exec node docs/evidence/gri-149/compare.mjs "$PW_DIR"
```
