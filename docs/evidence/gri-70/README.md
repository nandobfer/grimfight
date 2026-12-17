# GRI-70: Rokmora migrado para o atlas do rig 2D, com portrait novo

Branch `feat/gri-70-migrar-rokmora-para-o-atlas-do-rig-2d-co`. O processo está em `docs/creature-rig.md` e os critérios de migração em `docs/evidence/gri-36/README.md`.

Os dados brutos vêm de duas fontes:

- `rokmora-check.json`, escrito por `rokmora-check.mjs` (`run-in-docker.sh`), adaptado do script da GRI-61;
- a linha `rokmora` de `docs/evidence/gri-36/inventory.json`, escrita por `pnpm atlas:creatures`.

| Criatura | Substitui | O que testa |
| --- | --- | --- |
| Rokmora | `characters/rokmora.svg` (SVG padrão, 576x1280, 9 quadros por linha) | Primeiro golias pesado de legado SVG depois dos pilotos; cajado como arma (`weapon` na mão `R`); passiva Círculo das Estrelas, sem mana |

## Solução

- **Rig:** `armedRig(proportionedHumanoidRig("humanoid-rokmora", { shoulder: 2, hip: 1, arm: 1.5 }), "handR")`. Os ombros e o quadril mais largos reproduzem o tronco largo do SVG, e os braços longos levam os punhos à altura do legado. O pivô dos pés continua em (32, 56).
- **Cajado na mão `R` (decisão D1):** fica do lado direito da tela na frente e nas costas, como no SVG. No perfil, essa é a mão de trás, então o braço do cajado é desenhado por cima do corpo (o perfil do SVG também desenha os dois braços por cima do tronco), e em repouso o cajado fica inclinado para trás, sobre o ombro, sem cobrir o rosto.
- **Kit completo (memória do projeto):** cajado, barba e calça aparecem em todos os clipes. No SVG, todos os clipes já tinham o cajado, então nenhuma parte precisou ser completada de outro clipe.
- **Efeitos de pose:** o anel violeta de estrelas da conjuração (`fxAura`), o brilho do cristal (no cajado), a poeira do golpe (no chão, onde a cabeça do cajado bate em cada vista) e o lampejo da estocada (na cabeça do cajado). Os FX de jogo (constelações, estrelas do Arqueiro, aura da Taça) continuam na classe, sem mudança.
- **Escolha do ataque:** Rokmora mantém a escolha padrão do jogo entre `attacking1` e `attacking2`. O SVG e o atlas têm as mesmas duas variantes, então a escolha consome os mesmos sorteios com qualquer visual: trocar o visual nunca desloca loot nem outro sorteio da run. O resto do elenco não muda.
- **Reversão de vez (decisão D2):** Rokmora é registrado com `rigAtlasVisualOrSvg("rokmora")`. Sem a entrada em `RIG_ATLAS_MIGRATIONS`, o helper registra o SVG de novo, sem lançar erro e sem quebrar o `CharacterRegistry`.

### Tempo (clipe a clipe)

| Clipe | Quadros no SVG | Impacto no SVG | Quadros no atlas | Impacto no atlas |
| --- | ---: | ---: | ---: | ---: |
| `idle` | 2 | — | 4 ticks a 6 fps (2 poses) | — |
| `walking` | 9 | — | 9 | — |
| `attacking1` | 8 | 5 | 8 | 5 |
| `attacking2` | 6 | 4 | 6 | 4 |
| `casting` | 7 | — | 7 | — |

- `attacking1` (golpe de cima para baixo): pronto (1), cajado puxado para trás e para cima com o peso atrás (2), cajado no alto com o cristal aceso (1), **batida** (2, poeira no chão), acompanhamento (1), recuperação (1). São 4 ticks de antecipação. De costas, o golpe vai para longe da câmera: o cajado desce do alto até bater no chão logo à frente, ao lado do quadril, onde fica a poeira.
- `attacking2` (estocada): pronto (1), recolhe o cajado (1), arma o golpe (1), **estocada** (2, lampejo na cabeça do cajado), recuperação (1). São 3 ticks de antecipação.

**Diferença esperada (D3):** no SVG, o cajado erguido na conjuração passa da borda de cima do quadro e é cortado. No atlas, ele cabe inteiro (o exportador recusa pixels na borda).

## 1. Prévia (cinco ações x quatro direções, pausa, quadro a quadro)

- `/preview/creature-rokmora` mostra o SVG ao lado do atlas nas cinco ações e quatro direções: 20 animações do legado e 20 do atlas.
  - "Pausar" e "Próximo quadro" avançam juntos os dois lados (`stepped` em `rokmora-check.json`).
  - "Alinhar no início" e "Ir ao impacto" deixam os 16 sprites de ataque no quadro de impacto (16/16).
- `/preview/creature-pilotos` mostra os 23 atlas da base no momento da medição, Rokmora incluído: 460 animações, com 184/184 sprites de ataque no impacto. A Helyna e suas formas entraram na base depois dessa rodada.

Capturas:

- `preview-rokmora-1x.webp` (escala real), `preview-rokmora-2x.webp`, `preview-rokmora-4x.webp`, `preview-rokmora-stepped.webp` e `preview-rokmora-impact.webp`;
- `preview-pilotos-1x.webp`, `preview-pilotos-2x.webp` e `preview-pilotos-impact.webp`;
- `contact-<ação>.webp`: o SVG (em cima) e as poses distintas do atlas (embaixo), nas quatro direções, a 2x.

**Leitura artística no tamanho do jogo (1x e 2x):**

| | Rokmora |
| --- | --- |
| Identidade | Corpo de pedra cinza com rachaduras escuras, cabeça grande e redonda, barba longa cor de ferrugem, calça marrom-acinzentada, cajado retorcido com topo bifurcado e cristal violeta, anel violeta de estrelas na conjuração. Paleta amostrada de `rokmora.svg` |
| Peso | Golias: passo curto e plantado, quique alto, pouco balanço de braços, o cajado como bengala |
| Antecipação | 4 ticks antes da batida e 3 antes da estocada |
| Impacto | Poeira de pedra no chão na batida e lampejo violeta na estocada, que continuam no acompanhamento |
| Pés | Nada abaixo da linha dos pés em nenhum quadro (`PilotAtlases.test.ts`) |

**Limites conhecidos da arte:**

- Na vista de frente e de costas, a batida e a estocada seguem a linha da câmera, então o cajado aparece encurtado. De costas, a batida desce do alto até o chão ao lado do quadril, onde fica a poeira (revisão 1).
- No perfil, o corpo do atlas é mais estreito que o do SVG, que desenha os braços de frente também no perfil.
- Na linha `up` do SVG, a barba aparece por baixo da cabeça. No atlas, de costas, só as pontas da barba aparecem dos lados do pescoço.

## 2. Combate

Feito no jogo real, pelo fluxo normal da rodada, em passos fixos de 60 FPS (`battle` em `rokmora-check.json`). Rokmora x2 lutou ao lado de Dranho e Iago (atlas), Arthas (LPC) e Fandral (SVG), contra Skeleton x2 e Zombie (atlas), Armored Skeleton (LPC) e Slime (procedural). Captura: `battle-rokmora.webp`.

- Rokmora: 1 textura (533x491) e 20 animações. Mais cópias de Rokmora, Iago e Dranho não criaram textura nem animação nova.
- Criado no quadro `idle_down_0`, com sprite 64x64, origem 0,5/0,75 e corpo Arcade 64x64 sem offset em todos os passos. Ficou na profundidade da linha da grade nas 56 amostras.
- **Círculo das Estrelas:** em um round real contra um esqueleto, sem nada substituído em Rokmora:
  - os 8 ataques caíram no quadro de impacto do atlas (5 em `attacking1`, 4 em `attacking2`), com a escolha padrão do jogo entre os dois golpes;
  - sob a Constelação do Arqueiro, cada ataque acrescentou uma estrela à constelação, no quadro de impacto. Sob o Dragão e a Taça, nenhuma estrela foi acrescentada;
  - as 3 estrelas lançadas saíram da constelação em volta de Rokmora (cerca de 34 a 36 px ao lado e 16 a 17 px acima dele) contra o alvo do ataque, e o dano radiante (`holy`, "Círculo das Estrelas") chegou ao alvo.

## 3. Reversão

- **Menu de debug:** "rokmora (SVG)" em "visual anterior" aplica a troca, recarrega e "Continuar" retoma a mesma run, com o mesmo time, andar, ouro, vidas e itens. As chaves salvas da run não mudam.
  - Com o visual anterior, a textura de Rokmora volta a ser a folha SVG de 576x1280 e o avatar mostra `portraits/rokmora.webp`. Dranho, Iago, Zombie e Skeleton continuam no atlas.
  - Ao desfazer, voltam o atlas (533x491) e `portraits/rokmora-rig.webp`, e a escolha salva é apagada.
  - Capturas: `reversal-legacy.webp` e `reversal-atlas.webp`.
- **De vez:** basta remover a entrada de `RIG_ATLAS_MIGRATIONS`. `rigAtlasVisualOrSvg` registra o SVG de novo e o registro carrega normalmente (`RokmoraRigAtlasReverted.test.ts`). `rokmora.svg` e `portraits/rokmora.webp` continuam em `public/`.

## 4. Tamanho, memória e carga

| | Página | Memória RGBA | Download | Quadros tocados |
| --- | --- | ---: | ---: | ---: |
| Legado: SVG | 576×1280 | 2.880 KiB | 45.072 B | 128 |
| Rig: PNG + JSON | 533×491 | 1.022,3 KiB | 317.522 B (269.876 + 47.646) | 136 (108 únicos) |

- **Memória:** o atlas usa cerca de 65% menos memória de textura.
- **Download:** 317.522 B (310 KiB) passa um pouco do orçamento de ~300 KB e é bem maior que o SVG vetorial. O PNG tem 269.876 B. O restante são os 47.646 B do JSON (nomes, recortes e clipes de 116 quadros). Fica registrado como justificativa: os pilotos SVG, Dranho e Iago, ficaram em 252 e 275 KB, e Rokmora tem mais quadros únicos, porque o golias largo e o cajado longo mudam de silhueta em cada pose.
- **Carga:** no Chromium do teste (WebGL por software, Vite em desenvolvimento, URLs distintas por amostra), a mediana de 7 cargas pelo loader do jogo foi de 1.397,7 ms no atlas e 1.577,1 ms no SVG, que precisa ser rasterizado. A seção `load` vem de uma rodada só de carga (`runs.load`), que também guarda o hash dos bytes servidos, iguais aos commitados. O valor está em `load-times.json` e no inventário.
- **Custo de quadro:** com 6 Rokmoras contra 3 esqueletos, sem disparar as estrelas (as luzes dominam o quadro no SwiftShader do mesmo jeito nos dois visuais), a mediana do passo foi de 23,7 ms no atlas e 21,4 ms no SVG, em 75 e 64 quadros contínuos, ou seja, equivalente.
  - Rodada com `GF_COST_SECONDS=100`, porque com 20 s o SwiftShader deste host renderiza menos de 60 quadros.
  - Durante a revisão 1, até quatro outras execuções de Playwright rodavam no host ao mesmo tempo, então os números absolutos valem só como comparação entre os dois visuais (`note` em `rokmora-check.json`).
- O custo de renderização em desktop com GPU física (critério 7 da GRI-36) continua em aberto.

## 5. Portrait

`portraits/rokmora-rig.webp`, exportado do mesmo rig: primeira pose de `idle`, vista de frente, recorte de 36 px em 14,10 (`portrait.crop`, porque os ombros largos, os punhos e o cajado pintavam os cantos de baixo do recorte padrão). Tem contorno de 1 px, fundo transparente e WebP sem perdas.

- `rokmora-portrait-sizes.png`: portrait antigo em cima e novo embaixo, a 64, 48, 35, 30 e 20 px e no avatar redondo de 48 px. A cabeça de pedra, os olhos e a barba ficam centrados, e nada importante cai nos cantos. O cristal do cajado fica na borda direita.
- `rokmora-portrait-4x.png`: o portrait a 4x sobre xadrez.
- O avatar segue a mesma escolha do sprite (`characterPortraitPath`). Com o visual anterior, ele volta a `portraits/rokmora.webp` (seção 3).

## Verificações automatizadas

- `pnpm atlas:creatures --check`: todos os atlas e portraits conferem com o gerador.
- `pnpm test`: veja o resumo da entrega.
- Testes novos:
  - `RokmoraRigAtlas.test.ts`, sempre com as regras reais de migração e de portrait (sem cópias no teste; só a escolha salva varia). Como fixture, a entrada de Rokmora é posta no catálogo real quando falta, então a suíte continua verde depois da reversão definitiva:
    - registro no atlas ao lado do SVG e volta ao SVG com a escolha do legado;
    - portrait que segue a escolha (`characterPortraitPath` real);
    - número de quadros e impacto iguais aos de `SvgSpritesheetLayout`;
    - kit (cajado, barba e calça) em todo quadro e vista, pelas partes que o exportador desenha (`visibleParts`);
    - unidades repetidas sem textura nem animação nova;
    - escolha do ataque: com o atlas e com o SVG, um sorteio ponderado entre os dois golpes por ataque, e a variante tocada segue cada valor de uma sequência conhecida do gerador de jogo;
    - estrela do Arqueiro: entra na constelação no quadro de impacto, sai do ponto dela em volta de Rokmora depois do atraso, e o acerto tira vida do alvo com dano radiante da habilidade (com o aviso de dano), uma vez só.
  - `RokmoraRigAtlasReverted.test.ts`: só a entrada de Rokmora sai do catálogo real; o registro carrega, Rokmora volta ao SVG e ao portrait antigo, e os demais migrados seguem no atlas.
- `PilotAtlases.test.ts` e `PilotsCombatFlow.test.ts` passam a cobrir Rokmora pela nova entrada.
- **Mutação:**
  - tirar o cajado da ordem de desenho deixa os 5 testes de kit vermelhos;
  - mover o impacto de `attacking1` deixa o teste de tempo vermelho;
  - não lançar a estrela depois do atraso deixa os 2 testes da estrela vermelhos;
  - fazer `characterPortraitPath` ignorar a escolha do legado deixa o teste do avatar vermelho.
  - fazer Rokmora devolver sempre `attacking1` deixa o teste da escolha do ataque vermelho;
  - tirar só a entrada de Rokmora de `RIG_ATLAS_MIGRATIONS` mantém as duas suítes de Rokmora verdes (a de reversão confere o SVG).

  Com o código restaurado, todos voltam ao verde.

## Reprodução

```sh
pnpm atlas:creatures --sheet /tmp/opencode/rokmora
pnpm atlas:creatures --check
pnpm test
docker run --rm --ipc=host \
  -v "$PWD":/work -v <diretório-playwright>:/pw -v <saída>:/out \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-70/run-in-docker.sh
# custo com amostras mais longas: -e GF_ONLY=cost -e GF_COST_SECONDS=100
```
