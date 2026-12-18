# GRI-115 — Laherce no tabuleiro

## Correção de iluminação (v2)

À esquerda, `8644cad4` (atlas com `resetPipeline()`); à direita, o mesmo atlas com o `Light2D` herdado. O comparativo do WebP legado permanece abaixo. Recortes a 1×, um quadro a cada dois passos de 60 Hz:

- [Tiro individual](lighting-single.webp) · [saraivada](lighting-volley.webp) · [aproximação da tocha e repouso](lighting-torch.webp)
- [Duas saraivadas e efeitos da Megumin](lighting-mixed.webp) · [Canvas](lighting-canvas.webp) · [medições](lighting-measurements.json)

### Reprodução da v2

Use o ambiente descrito abaixo e o roteiro **desta revisão** para os dois lados. Inicie `pnpm dev-nolog --host 127.0.0.1 --port 17416 --strictPort` primeiro em `8644cad4`, depois na correção. Reinicie o servidor entre revisões: módulos com sufixo de HMR podem ter identidades diferentes das importações diretas do roteiro. Em uma pasta externa com Playwright, defina `E` como o caminho absoluto desta pasta de evidências e `L` como `lighting-before` ou `lighting-after`, respectivamente:

```sh
pnpm exec node --input-type=module - "$L" webgl < "$E/combat-check.mjs"
pnpm exec node --input-type=module - "$L" canvas < "$E/combat-check.mjs"
```

Na correção, repita com `L=lighting-mutation` somente em WebGL. Na raiz do worktree, rode `pnpm exec node docs/evidence/gri-115/preview-check.mjs /caminho/das/capturas --mutation` (deve falhar por ausência de resposta nos pixels), depois substitua `--mutation` por `--lighting` para validar as capturas normais e montar os pares. `--lighting --metrics-only` pula a codificação das animações.

### O que é medido

O roteiro renderiza o mesmo passo várias vezes, sem avançar a animação nem a física. A diferença entre fundos branco e preto fornece o alfa efetivo após o recorte, escala e rotação. O comparador separa ponta, haste e penas pela projeção no eixo de cada flecha, usa o mesmo limiar de alfa do teste de contato e lê a luminância média sobre preto (RGB ponderado, escala 0–255). Isso exclui a variação do piso e o rastro translúcido. As posições incluem centro de rotação na tela, ângulo, quadro, alfa e posição do corpo Arcade.

Compare `ambient` (cena), `dark` (ambiente reduzido), `local` (luz quente de teste na primeira flecha) e `restored` (após retirá-la). Exige-se variação acima de 5 níveis sob luz incidente e tolerância de 1 nível no retorno, na extremidade distante e nos controles sem iluminação. A fonte de teste só existe na medição isolada. Nas animações, as luzes são as do jogo. Os passos de física são pareados; o fade e a oscilação das tochas podem variar com o relógio dos tweens.

### Resultado

| Região | Antes (qualquer luz) | Ambiente reduzido | Ambiente | Luz local | Após retirar |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ponta | 119,52 | 39,85 | 79,65 | 158,94 | 79,65 |
| Haste | 93,98 | 31,51 | 62,71 | 145,75 | 62,71 |
| Penas | 113,95 | 37,98 | 75,98 | 150,62 | 75,98 |

Em WebGL, a contribuição na ponta das dez flechas foi de 80,9 / 79 / 49,9 / 27,2 / 3,5 / 0 / 0 / 0 / 0 / 0 níveis, da mais próxima para a mais distante. Antes era zero em todas. Canvas manteve as médias da referência. Na cena mista, a luz da Fireball destaca as flechas próximas; a separação das demais permanece visível. O atlas foi mantido.

O tiro e a saraivada mantiveram as quatro luzes da arena. A troca Econômico → Normal → Alto → Econômico preservou o clipe em voo; a flecha cravada conservou `Light2D` com alfa parcial. Entre os tiros de Nala, Helyna e Vania, só o Silver Bolt emitiu luz. Nos dois renderizadores foram preservados 9 acertos e 22 contatos com paredes; nenhuma flecha restou após limpar a rodada. Reintroduzir `resetPipeline()` fez falhar tanto o Arcade nas duas escalas quanto o comparador (`ambient head 0: 0`).

## Migração original (v1)

Referência: `b4d8e2d2` (arquivo limpo de `git archive`). Chromium do Playwright 1.65.1, Linux, viewport 1152 × 768, DPR 1, canvas de 768 × 768. O roteiro confere o renderer e a presença/ausência da textura para impedir comparações entre duas cópias da mesma versão.

## Comparações a 1×

Esquerda: WebP legado. Direita: atlas. Recortes do canvas sem reescala. Cada par mostra o mesmo passo de simulação; danos sorteados e animações de cenário podem variar entre as cargas.

- [Flecha individual](single.webp) · [saraivada](volley.webp) · [duas saraivadas com a Megumin](mixed.webp)
- [Emenda em câmera lenta](seam.webp): a velocidade do projétil foi zerada só para inspecionar o ciclo.
- [Canvas sem luz dinâmica](canvas.webp) · [trajetórias e corpo Arcade](paths.webp) · [parede e diagonais](wall.webp) · [alvo próximo](near.webp)
- [Nala, Helyna humana e terceiro tiro da Vania](consumers.webp). Canvas não aplica o tint do WebGL; o roteiro lê a cor configurada no sprite.
- WebGL com SwiftShader: [leque](webgl.webp), [efeitos simultâneos](webgl-mixed.webp), [consumidores](webgl-consumers.webp). A simulação percorre todos os passos; no WebGL por software, o desenho é amostrado em cinco passos para reduzir o custo. Não é um benchmark de GPU.

No início do disparo as caudas se sobrepõem. Quando o leque abre, as dez pontas claras e as hastes de madeira ficam separadas, inclusive nas diagonais. A Fireball pode encobrir momentaneamente uma trajetória ao cruzá-la. A parede mantém a flecha no quadro sem rastro durante o fade.

## Reprodução

1. Extraia a revisão de referência separadamente. Em cada diretório rode `pnpm install --frozen-lockfile`. Sirva a base com `pnpm dev-nolog --host 127.0.0.1 --port 17415 --strictPort` e esta revisão com `pnpm dev-nolog --host ::1 --port 7415 --strictPort`.
2. Em um diretório externo com `playwright@1.65.1` e Chromium instalados via pnpm, execute o roteiro desta revisão por stdin. Por exemplo, com `E` apontando para o caminho absoluto desta pasta:

```sh
pnpm exec node --input-type=module - before < "$E/combat-check.mjs"
pnpm exec node --input-type=module - after < "$E/combat-check.mjs"
pnpm exec node --input-type=module - before webgl < "$E/combat-check.mjs"
pnpm exec node --input-type=module - after webgl < "$E/combat-check.mjs"
```

3. Na raiz desta revisão, `pnpm exec node docs/evidence/gri-115/preview-check.mjs /caminho/das/capturas --webgl` compara as duas execuções e gera as imagens. Omita `--webgl` para comparar apenas Canvas. Para provar a sensibilidade, repita a execução `after` com o segundo argumento `offset` ou `hidden`: deve falhar por deslocamento ou invisibilidade no contato. As mutações só existem na página de teste.

## Como ler as medições

**Resultado:** os 31 disparos da Laherce na sequência principal produziram 9 acertos e 22 contatos com parede, nos mesmos passos da base. O pico foi de 26 projéteis no grupo. As nove lacunas do leque aberto foram verificadas geometricamente com os vetores medidos. O teste de borda usa `physics.overlap` real. Na janela dos acertos medidos, a distância entre a máscara nova e o corpo no callback ficou entre 7,997 e 8,087 px (menos de um passo, mas não zero). Após a limpeza, nenhum sprite de flecha restou. As mutações `offset` e `hidden` dispararam os erros esperados.

O roteiro inicia uma masmorra, fixa os combatentes e avança o Phaser em passos de 1/60 s. Exercita os presets Normal, Alto e Econômico, aceleração, escudo da Edno, tiro próximo, dois alvos alinhados, alvos laterais, dois leques simultâneos, parede e limpeza do andar. Os dados em [measurements.json](measurements.json) usam pixels de mundo e radianos:

- `angles`, `variants`, `paths`: partida x/y, sprite x/y, corpo x/y, largura/altura, meia largura inteira, circular, rotação e velocidade x/y. As linhas azuis mostram a trajetória lógica; os marcadores vermelhos ampliam o corpo para torná-lo visível. Não representam o raio real.
- `edges`: overlaps com uma zona de 1 px em cinco distâncias da linha de colisão. O Arcade arredonda a meia largura para zero em ambas as escalas. Diâmetro e deslocamento vertical: 0,2 e −8 px na básica, 0,6 e −24 px na ampliada. O deslocamento é vertical no mundo, mesmo ao girar a arte.
- `shots`: passo, partida, ângulo e relógio de combate em ms. `hits`: passo, índice do tiro, índice da vítima, corpo x/y, sprite x/y e relógio. Compare tempos relativos ao primeiro tiro, pois a preparação em tempo real varia. `wall`: passo, posição, corpo habilitado e atividade. `close`: passo, vítima e posição do corpo no teste próximo.
- `contacts`: tiro, quadro e distância mínima do corpo à máscara sólida (alfa ≥ 180) no callback, antes do descarte. O Arcade avança antes de sincronizar o sprite em `postUpdate`; o comparador admite um passo de avanço na cena de teste. A máscara mede a arte e não seleciona alvos.
- `resources`: projéteis ativos no grupo, sprites de flecha incluindo os cravados, colliders globais, luzes e listeners de update da cena. Última linha após `clearFloor`. `peak` conta todos os projéteis do grupo, inclusive a Fireball.

Atlas: 359 × 94, 134.984 bytes RGBA, PNG de 9.949 bytes e JSON de 6.154 bytes. Catálogo com a tocha: 6.020.028 bytes RGBA, abaixo de 30 MiB. Fora desse orçamento, o WebP ainda necessário à SoulKnife representa 819.200 bytes RGBA decodificados.
