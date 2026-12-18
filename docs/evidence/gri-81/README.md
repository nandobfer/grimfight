# GRI-81 — Antonio, Enxame Devorador

## Arte e prévia

Na [comparação a 1x](preview-antonio-1x.webp) e [a 2x](preview-antonio-2x.webp), o SVG está à esquerda de cada par. A página `/preview/creature-antonio` carregou 20 clipes de cada visual. Alinhar, avançar e voltar com a animação pausada funcionaram; [Ir ao impacto](preview-antonio-impact.webp) acertou as oito combinações de ataque/direção de cada visual. Em `/preview/creature-pilotos`, Antonio ocupou 20 dos 800 sprites da [grade coletiva](preview-pilotos-1x.webp) ([impactos](preview-pilotos-impact.webp)).

O modelo é uma formiga bípede de linha de frente. O kit vem do repouso, da marcha e dos golpes do SVG: quitina escura segmentada, antenas, olhos e garras verdes, mandíbulas e abdômen. Sem arma externa. O rig proporcional alarga os ombros, alonga os braços e projeta a cabeça no perfil. As duas mandíbulas articulam na cabeça e ficam ocultas de costas. A revisão [em 4x](preview-antonio-4x.webp) e [nos dois quadros de repouso](idle.png) mostra os olhos inclinados e a postura predatória. A caminhada alterna apoio e balanço dos braços sem perder peças.

O golpe de garras arma os braços e fecha o arco no 5º quadro de 8. A mordida abre as mandíbulas antes de avançar no 4º de 6. Ambos têm pelo menos dois ticks de preparação e recuperação. O rastro acompanha `fxHand`; veneno e faíscas acompanham `head`. Os efeitos cabem em 64×64, sem margens. O teste de pixels usa `OPAQUE_ALPHA` do exportador, recompõe as coordenadas após o recorte e exige folga nas bordas e corpo até a linha y=56. A sombra translúcida não entra nessa medida.

## Medições

| Métrica | SVG | Rig |
| --- | ---: | ---: |
| Página | 576×1280 | 417×497 |
| Memória RGBA da página | 2.880 KiB | 809,6 KiB |
| Download sem portrait | 43.070 B | 251.925 B (204.554 PNG + 47.371 JSON) |
| Quadros reproduzidos | 128 | 128 |
| Imagens distintas | 107 | 84 |
| Mediana de carga, 7 amostras | 1.617 ms | 915 ms |
| Portrait | 1.642 B | 3.142 B |

O download aumentou, mas ficou abaixo de 300 KB. A página RGBA encolheu 71,9%. Para o legado, contagem por hash RGBA das células reproduzidas após rasterizar com Sharp; no atlas, 116 nomes apontam para 84 recortes distintos. [Inventário](../gri-36/inventory.json) e [amostras e hashes dos arquivos servidos](antonio-check.json). O loader real do Phaser foi medido até `complete`, com URLs distintas e verificação das texturas e dos dados de animação. Chromium 160 headless, WebGL por software (SwiftShader), servidor Vite local. A carga do host influencia esses tempos. **Pendente:** custo de batalha em GPU física desktop, critério 7 da GRI-36.

## Combate e tempo

Dois Antonios, Iago e Edno contra Zombie, Skeleton e Slime. A segunda unidade reutilizou a textura e as 20 animações. Após `requestStartRound`, a coleta exige `fighting`, mantém o Zombie ao alcance e bloqueia deslocamentos e ataques concorrentes. Só a escolha da variante é forçada no golpe. O evento `dealt-damage` de Antonio confirma a identidade da vítima, a perda de vida e o novo texto visível (valor arredondado, x ±2 e y −18). Cada golpe também acrescentou ovos no alvo.

**Sangue no impacto:** a coleta compara por identidade as partículas vivas do emissor `blood` antes e depois de `burst`. Registra em `fx[].births` a `worldPosition` de cada partícula nova antes do deslocamento e exige pelo menos uma no ponto atingido no quadro correto. Em `timing.json`, nasceram seis na posição do Zombie por golpe em cada visual. Para o controle negativo, o Playwright interceptou `ParticleBurstPool.ts` e substituiu somente `emitter.explode(count, x, y)` por `void 0` na resposta do Vite, preservando `return count`. Com `GF_TIMING=1`, a coleta falhou no quadro 5 de `atlas/attacking1` (`no new blood particle at zombie`). Sem a interceptação, os quatro impactos passaram.

[Medição comparativa](timing.json): nos dois visuais houve um impacto por variante, nos quadros 5 e 4 respectivamente, ambos no tick 30 de seu golpe a 60 Hz. Corpo 64×64, deslocamento zero, origem (0,5; 0,75) e profundidade estável.

**Conjuração em combate (`fight.timing`):** após os dois golpes, a coleta reduz a vida de Antonio e completa a mana por `gainMana` no `postupdate` do tick 0, antes da renderização. Nesse mesmo tick ocorreram a cura, o consumo dos ovos e o nascimento das formigas voltadas para o Zombie. Avançando a cena inteira a 60 Hz, SVG e atlas exibiram apenas o quadro 1; no tick 1, a IA iniciou `antonio-attacking1-up` e interrompeu a conjuração. [Ovos](battle-atlas-eggs.webp) · [conjuração](battle-atlas-cast-0.webp) · [formigas](battle-atlas-ants.webp).

**Referência isolada (`uninterrupted`):** sem a IA, os sete quadros a 14 FPS, sem repetição, duraram 30 ticks de 60 Hz (500 ms) nos dois visuais. [Pico SVG](bite-legacy.webp) e [pico atlas](bite-atlas.webp).

## Portrait e reversão

`idle_0`, frontal, recorte x=15, y=3, lado 34. [Portrait 4x](antonio-portrait-4x.png) e [legado acima, rig abaixo](antonio-portrait-sizes.png), em 64, 48, 35, 30 e 20 px e máscara circular. O WebP sem perdas tem fundo transparente, cantos livres e contorno de 1 px. No histórico ([atlas](history-atlas.webp), [SVG](history-legacy.webp)), o `<img>` decodificado passou de `antonio-rig.webp` para `antonio.webp` e voltou ao primeiro hash, sempre 64×64 naturais e 48×48 renderizados.

O menu de debug recarregou a run no ciclo [atlas](reversal-atlas.webp) → [anterior](reversal-legacy.webp) → atlas. Mesmos DTOs do time, andar, ouro, vidas, banco e loja. A preferência separada voltou a `null`. O fixture `AntonioMigrationRemoval` remove a entrada no módulo isolado e verifica o preload do SVG, o portrait legado e os outros registros. A mutação temporária de `weightedPick([1, 2])` para um valor fixo falhou como esperado (zero das dez chamadas); a suíte sem mutação passou no teste de sorteios intercalados.

## Resultado das verificações

`pnpm atlas:creatures --check` passou. `pnpm test --maxWorkers=3`: 3.748 passaram, 42 ignorados e um timeout em `RigPortraitExporter` (658 s para um limite de 600 s). `pnpm test RigPortraitExporter` passou isoladamente em 379 s com o limite original. Os 15 casos novos passaram. `pnpm exec tsc --noEmit --pretty false` falhou com saída idêntica byte a byte à base `fffc2c39` nas mesmas dependências.

## Reprodução

1. `pnpm atlas:creatures --only antonio --sheet /tmp/opencode/antonio` para as folhas de inspeção. Depois `pnpm atlas:creatures` para o inventário completo e `pnpm atlas:creatures --check` para conferir os arquivos. Execute `pnpm test`.
2. Sirva esta revisão com `pnpm dev-nolog --port 7181 --strictPort`. Copie `antonio-check.mjs` para uma pasta temporária com Playwright e Chromium. A partir dela, execute `GF_URL=http://[::1]:7181/ GF_OUT=out pnpm exec node antonio-check.mjs` e repita com `GF_TIMING=1` para `timing.json`. `CHROME_BIN` aceita um executável local. O script usa um contexto descartável e o modo de tempo limpa o armazenamento desse contexto.
3. As capturas do navegador são PNG na coleta, convertidas aqui para WebP (sem perdas na prévia e na interface). A tabela `../gri-36/load-times.json` referencia `antonio-check.json#loadRows`; ao atualizar as medições, regenere o inventário completo.
