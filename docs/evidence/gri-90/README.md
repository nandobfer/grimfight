# GRI-90 — Arthas com a Frostmourne

A espada azul pequena do rig da GRI-57 (punho de ~4 px e lâmina de ~15 × 2,2 px, numa mão só) foi trocada pela **Frostmourne**, uma espada grande de duas mãos. Decisões do dono:

- **D1:** as duas mãos ficam no punho em todas as ações e direções.
- **D2:** o `casting` ganha a margem de desenho de 64 px.
- **D3:** a espada tem cerca de 38 px.

A identidade nova vale só para o visual do atlas. A folha LPC legada (`arthas.png` e `arthas_attacking.png`) não foi alterada: é ela que a reversão usa.

## Arte

- **Frostmourne** (`#ar-sword` em `assets-src/creatures/arthas/parts/defs.svg`):
  - lâmina larga de aço gelado (~28 × ~6 px), com ponta, sulco escuro e runas azuladas;
  - guarda escura com garras e caveira de prata (olhos azuis);
  - punho longo enrolado (~9 px) e pomo de prata com gema de gelo;
  - ao todo, ~43 px do pomo à ponta. A lâmina sozinha é mais longa que o braço inteiro (ombro até a mão).
- **Runas:** a peça `*-runes` (camada fx, osso `weapon`) acende as runas no golpe e pulsa na conjuração.
- **Brilho:** o glint passou para perto da ponta.
- **Antes × depois** ([idle e caminhada](before-after-idle.webp), [impacto dos ataques](before-after-attacks.webp), [conjuração](before-after-casting.webp)): na linha de cima o rig da GRI-57, na de baixo o novo. A ordem das direções é baixo, esquerda, cima e direita.
- **Pegada de duas mãos:** `frostmourne` (em `arthas.skin.ts`) monta cada pose em três passos:
  1. a mão principal (`handL`, junto da guarda) vai até o ponto de pegada;
  2. a lâmina gira até o ângulo de tela;
  3. a segunda mão (`handR`) vai até o punho, do lado do pomo.

  Ponto e ângulo são dados no referencial do tronco, então a pegada acompanha a respiração, a caminhada e a inclinação do corpo. O IK de dois ossos é o módulo compartilhado `assets-src/creatures/rig/bowHold.ts` (`reachArm` e `aimWeapon`), o mesmo dos arqueiros (ver "Verificações").
- **Poses:**
  - em guarda (idle e walking), a espada fica baixa, atravessada à frente do corpo na vista de frente, e erguida à frente nas vistas de lado e de costas;
  - nos ataques, ela é erguida (`lift`) e armada atrás da cabeça (`coil`) antes do corte baixo (`attacking1`) ou do golpe nivelado (`attacking2`);
  - na conjuração, fica erguida com as runas pulsando.
- **Vista de frente:** a lâmina é desenhada atrás da cabeça. Erguida, ela sobe por trás, sem cobrir o rosto, e as mãos ficam por cima.
- **Rastros de gelo** (`*-sweep` e `*-cleave`): passaram a seguir o caminho da ponta. Cada rastro começa onde a ponta estava no quadro anterior ao impacto (`coil` em `attacking1`, `lift` em `attacking2`), gira em volta da mão principal do impacto, com o raio fechando até o alcance da lâmina, e termina logo depois do impacto, acima da linha dos pés. Os rastros da GRI-57 eram arcos fixos mais largos que o alcance da espada. Revisão 1 (F1): o rastro de `attacking2` partia de `coil`, a pose de duas batidas antes, e começava cerca de 24 px longe da ponta no perfil; agora parte de `lift`, e o teste confere o início de cada rastro.

## Quadro, impacto e alcance

- **Margens:**
  - `idle` e `walking` cabem no quadro 64×64, sem margem;
  - os dois ataques mantêm a margem de 64 px da GRI-57;
  - o `casting` passou a ter a mesma margem (D2): no jogo, o recorte da conjuração sobe 5 px acima do quadro lógico olhando para cima e 8 px de lado (`casting` em [arthas-check.json](arthas-check.json)), com origem, pivô dos pés e corpo Arcade inalterados.
- **Linha dos pés:** nenhum ponto da espada (contorno incluído) e nenhum rastro passa dela.
- **Impacto e duração:** iguais aos de antes.
  - No atlas, `attacking1` e `attacking2` acertam no **tick 7 de 10** (60% do clipe). O "quadro 4" citado na tarefa é o da folha legada (quadro 4 de 5), que continua igual.
  - No combate pelo fluxo normal, cada ataque concluído acertou uma vez, no quadro 7, em 1.317 ms (esperado: 1.333 ms, tolerância de dois quadros).
  - Os loops mantêm as durações: os clipes só trocaram as poses.
- **Alcance e hitbox: sem mudança de gameplay, por decisão.** A arma não tem hitbox própria:
  - o ataque básico do Arthas é corpo a corpo, com o alcance padrão da classe, e o dano entra no quadro de impacto;
  - o Frost Strike nasce sobre o alvo, com raio próprio (`FrostStrike`), e os pilares de gelo (`IceSpike`) nascem sobre os inimigos.

  Por isso a lâmina maior não muda nem o alcance nem a hitbox. A coerência visual fica nos rastros, que agora seguem a ponta da lâmina, e `ArthasRig.test.ts` garante isso.
- **Área de acerto do Frost Strike** (revisão 1, F2; `frostStrikeArea` em [arthas-check.json](arthas-check.json)): a segunda conjuração (o golpe largo) foi disparada no alvo com um inimigo parado logo dentro da borda do efeito e outro logo fora, e o jogo avançou no relógio fixo até o efeito acabar.
  - A área de acerto é o corpo Arcade do `ice_slash`: um quadrado alinhado aos eixos, do tamanho do quadro do efeito na escala do golpe (268,8 px de lado, centrado no alvo).
  - Foram atingidos exatamente os inimigos cujo corpo encosta nessa área: o alvo e o inimigo de dentro, uma vez cada. O de fora não foi atingido.
  - **Onde o golpe aparece** (revisão 2, F2; `visibleSlash` no JSON e [captura do cenário de borda](frost-strike-area.webp)): o script lê o alfa dos 15 quadros da animação do `ice_slash` na textura e posiciona os pixels visíveis (alfa ≥ 32) com a origem, a escala e a rotação do efeito. Mede esses pixels contra a área de acerto e o corpo dos inimigos, na rotação sorteada nesta execução e em duas rotações fixas (0° e 45°).
    - A parte visível é bem menor que o quadro: fica a até 164,5 px do centro, enquanto o quadro girado chega a 190 px. É um leque de gelo que nasce no alvo e se abre para um lado.
    - A 0°, 100% dos pixels visíveis caem dentro da área de acerto. A 45°, 97,9% caem dentro e as pontas do leque saem pelos lados.
    - O efeito aparece sobre o alvo em qualquer rotação; o script exige isso.
    - Na rotação fixa de 45°, o leque alcança visualmente o inimigo da borda de dentro, e o script também exige isso (revisão 3). Ele confere só a presença de pixels visíveis, sem fixar a contagem nem exigir que arte e área coincidam nas outras rotações. Se a arte do `ice_slash` encolher dentro dos mesmos quadros e deixar de chegar a essa borda, a verificação falha. Prova por mutação: com os pixels visíveis encolhidos para 85% do tamanho, ela falhou com "at 45 degrees the slash no longer reaches the enemy on the inner edge of the hit area"; com o script restaurado, passou.
    - **Diferença observada nas bordas:** o inimigo encostado na borda de dentro leva o dano, mas o gelo só aparece sobre ele quando o leque aponta para o seu lado. Na rotação desta execução (−30°) e a 0°, não aparece; a 45°, aparece um pouco. Já o inimigo de fora não leva dano, embora a 45° a ponta do leque passe sobre ele. Na [captura](frost-strike-area.webp): área de acerto em amarelo, corpos atingidos em verde e o não atingido em vermelho, sobre o quadro mais largo do efeito.
    - Essa folga vem de dois motivos: a área é o quadrado do quadro inteiro, transparência incluída, e o desenho gira ao acaso a cada golpe enquanto o corpo Arcade não gira.
  - **Decisão:** manter o alcance e a hitbox atuais. A diferença acima já existia antes da GRI-90. A área não depende da espada, do comprimento da lâmina nem do visual do Arthas (atlas ou legado), e mudá-la seria uma alteração de balanceamento fora do escopo desta tarefa. Se a arte do `ice_slash` mudar, `visibleSlash` mostra a nova relação entre o que aparece e o que acerta.

## Prévia e jogo

Capturas do [script de verificação](arthas-check.mjs.txt), no Chromium (WebGL por software), pelo loader e pelo menu de debug do jogo:

- **Prévia:**
  - [`/preview/creature-arthas` a 1×](preview-arthas-1x.webp) e [a 2×, alinhada no impacto](preview-arthas-impact-2x.webp): 16 células do legado e 20 do atlas, impacto no quadro 4 do legado e no 7 do atlas;
  - [`/preview/creature-pilotos` no impacto](preview-pilotos-impact.webp) (640 células, 20 por atlas, Arthas entre elas);
  - [a grade a 2×, rolada até o canto](preview-pilotos-2x-scrolled.webp).
- **Impacto no jogo:**
  - [as duas variantes nas quatro direções](impacts-in-game.webp): linha de cima `attacking1`, de baixo `attacking2`; da esquerda para a direita, cima, esquerda, baixo e direita;
  - [o golpe pausado no impacto](swing.webp) e [o mesmo com o brilho de aura](swing-glow.webp);
  - [a conjuração pausada olhando para cima](cast-up.webp).
- **Geometria:** em cada passo dos dois ataques e da conjuração nas quatro direções, origem, tamanho, profundidade e corpo Arcade ficaram iguais.
- **Combate misto** ([captura](battle-arthas.webp)): dois Arthas, Iago, Fandral, Zombie, Skeleton e Slime. O segundo Arthas reutiliza a textura e as 20 animações.
  - A rodada começa por `requestStartRound` e roda em passos fixos de 60 FPS, com a IA escolhendo alvos, ataques e conjurações.
  - Arthas concluiu um `attacking1` e um `attacking2`, sem interrupção, e conjurou uma vez.
  - O corpo Arcade ficou 64×64 e na mesma posição em relação ao sprite em todos os passos.
- **Frost Strike:**
  - os dois golpes de gelo da primeira conjuração nasceram no alvo, o segundo 500 ms depois no relógio da cena;
  - o golpe da segunda conjuração nasceu no alvo;
  - os três pilares da terceira nasceram sobre inimigos.
- **Reversão:** depois de [aplicar o visual anterior](reversal-legacy.webp) pelo menu de debug, as duas folhas LPC voltam ao carregamento. Time, andar, ouro, vidas, banco e loja continuam iguais. O histórico mostra o avatar [do rig](atlas-history.webp) antes da troca e [o legado](legacy-history.webp) depois. A reversão definitiva por `RIG_ATLAS_MIGRATIONS` não mudou: nada no registro, na migração ou na classe foi alterado.

## Portrait

O recorte do portrait (cabeça, ombros e peito) agora inclui a espada, por isso `public/assets/portraits/arthas-rig.webp` foi reexportado do mesmo rig.

A guarda baixa da pose de idle pintaria o canto inferior esquerdo, que o avatar redondo corta, e o exportador recusa isso. Por isso o portrait usa uma pose própria (`portrait`, `skin.portrait.pose`): a Frostmourne nivelada à frente do peito, saindo pela lateral do recorte e não por um canto, com as runas acesas. [Portrait antigo × novo](arthas-portrait-sizes.png) a 64, 48, 35, 30 e 20 px e no avatar redondo.

## Inventário

Valores do [inventário gerado](../gri-36/inventory.json), sem contar os portraits.

| Atlas do Arthas | Dimensões | RGBA | Download (PNG + JSON) | Quadros tocados (únicos) |
| --- | --- | ---: | ---: | ---: |
| GRI-57 (espada pequena) | 692×372 | 1.005,6 KiB | 247.410 B | 152 (92) |
| GRI-90 (Frostmourne) | 794×300 | 930,5 KiB | 271.298 B | 152 (92) |

- A memória de textura caiu um pouco, porque os rastros acompanham a lâmina e deixam os recortes mais estreitos. O download cresceu 24 KB, com a espada nos quadros de idle e caminhada, e continua abaixo do orçamento de ~300 KB da GRI-36.
- O legado (LPC mais a folha de ataque) segue com 832×3456 + 1152×768, ou 14.688 KiB.
- **Carga:** a mediana de cinco cargas pelo loader do jogo foi de 337 ms no atlas e 612 ms no legado (servidor de desenvolvimento do Vite, URLs distintas). As medianas variam bastante entre execuções no WebGL por software (em rodadas anteriores: 221/297 ms, 230/210 ms e 620/1.040 ms).

## Verificações automatizadas

- **Extração do IK:** antes de tocar no Arthas, `reach`, `setRotation` e a mira da arma saíram de `reno.skin.ts` para um módulo compartilhado, e o Reno passou a usá-las. `pnpm atlas:creatures --check` confirmou que nenhum atlas nem portrait mudou em nenhum pixel. Ao integrar a `origin/main`, a base já trazia a mesma extração (`rig/bowHold.ts`, GRI-54 e GRI-75); o módulo próprio da GRI-90 foi descartado e o Arthas passou a usar o da base. Depois da integração, `pnpm atlas:creatures --check` voltou a confirmar que nada mudou nas outras criaturas.
- **Atlas regenerado:** depois, `pnpm atlas:creatures` regenerou só `arthas-rig.{png,json}`, `arthas-rig.webp` e o inventário. Nenhuma outra criatura mudou, e `pnpm atlas:creatures --check` termina com "committed creature atlases and portraits match the generator".
- **`__tests__/creature-rig/ArthasRig.test.ts`:**
  - a lâmina é mais longa que o dobro do braço e o punho comporta as duas mãos;
  - as duas mãos ficam no punho, a segunda do lado do pomo, em toda pose jogada e na do portrait, nas três vistas;
  - contato dos pés no pivô e espada acima da linha dos pés;
  - espada dentro do quadro em idle e caminhada;
  - margem nos ataques e na conjuração, e a lâmina sai do quadro ao conjurar;
  - cada rastro começa onde a ponta estava no quadro anterior ao impacto, alcança a ponta no impacto e não passa do alcance do golpe (prova por mutação: com o rastro de `attacking2` partindo de `coil`, o teste fica vermelho);
  - de frente, a lâmina é desenhada atrás da cabeça e as mãos por cima.
- **`__tests__/creature-rig/RigArmReach.test.ts`:**
  - o `reachArm` leva a mão ao alvo com o corpo inclinado e estica sem quebrar fora do alcance;
  - `aimWeapon` crava o ângulo de tela;
  - Reno, Robilton e Arthas usam o módulo compartilhado, sem outra cópia da conta.
- **Testes ajustados:**
  - `LegacyAttackSheets.test.ts` aceita a margem de conjuração só para o Arthas (Lalatina e Freud continuam com 0);
  - `RigOverflow.test.ts` confere o espelhamento da conjuração do Arthas.
- **Mutação:**
  - sem a segunda mão (`reach` da `handR`), o teste de duas mãos fica vermelho;
  - sem a margem do `casting`, `ArthasRig` e `LegacyAttackSheets` ficam vermelhos;
  - restaurado o código, tudo volta ao verde.
- **Suíte:** `pnpm test --maxWorkers=4` passou com 3.372 testes (34 pulados).

## Reprodução

Com as dependências do checkout instaladas:

- rode `pnpm atlas:creatures --sheet /tmp/opencode/arthas`, `pnpm atlas:creatures --check` e `pnpm test`;
- para as capturas, monte Playwright 1.65.1 em `<diretório-playwright>` e rode:

```sh
docker run --rm --ipc=host \
  -v "$PWD":/work -v <diretório-playwright>:/pw -v <saída>:/out \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-90/run-in-docker.sh
```
