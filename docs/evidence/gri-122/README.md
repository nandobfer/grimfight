# GRI-122 · Besta da Vania e Silver Bolt

À esquerda, a base `31d60d73beed1ea099aed4fd79bd079d1af9ab14`; à direita, o código desta entrega. Cada metade é um recorte de 440 × 360 pixels do canvas, sem redimensionamento. O quadro ampliado usa vizinho mais próximo.

- [Canvas, com efeitos da Megumin](canvas.webp): as duas Vanias atiram em sentidos opostos. No terceiro disparo, o clarão forma uma estrela azulada e a seta ganha lâmina clara, aletas e rastro duplo. A cor fria e a forma se distinguem do fogo mesmo na sobreposição. A última sequência desvia o alvo após a soltura para provocar três colisões com a parede; a animação mostra a terceira.
- [WebGL, Econômico e Alto](webgl.webp): o primeiro ciclo roda em Econômico. O segundo começa em Alto e volta a Econômico durante o voo especial. A luz realça a ponta, mas clareia bastante o centro da seta no instante do lançamento. O desenho e a cauda permanecem ao desligar a luz.
- [Solturas em 4×](poses.png): leia as duas primeiras colunas de cima para baixo (antes/depois), depois as duas últimas, na mesma ordem. Os quatro disparos finais usam velocidade 2× e alvos próximos. A abertura da besta marca o ponto do clarão. A flecha nasce na linha de colisão da personagem, inclusive quando isso a separa do clarão.

## Medições

[Dados coletados](measurements.json) por renderer e revisão, em Chromium headless, Playwright 1.65.1 no Linux, WebGL via SwiftShader. A cena `Game` inicia a rodada; fixamos a posição, a vida e a variação de dano dos combatentes, desabilitamos críticos e controlamos a escolha dos ataques e alvos. Usamos `startAttack`, a animação real e os callbacks de contato do Arcade. O roteiro aciona diretamente os efeitos de combate da Megumin como interferência visual. Passos de 1/60 s e captura a cada dois passos. A reprodução dos WebP usa 33 ms por imagem.

- `unit` 0 e 1 são as Vanias, 2 é Megumin, 3 a 5 são os esqueletos. `frame` é o quadro de soltura (base 1), `step` o passo da simulação e `ms` o tempo do relógio de combate. `first` registra passo, x/y, largura/altura do corpo e offset local x/y. O deslocamento local varia com a âncora do atlas. `compare.mjs` exige igualdade das coordenadas de mundo, dimensões e demais medições de combate. `wall` registra passo, quadro, corpo habilitado, atividade e luz.
- `contact` é lido dentro de `onHit`, antes do descarte e da sincronização final entre sprite e corpo. `hp`, `raw`, `loss`, `type`, `crit`, `text` (frente e fundo do mesmo número), `onHit` e `disposed` registram a resolução individual. Os contatos mantêm vítima, instante e resultado nos dois renderizadores, incluindo o Silver Bolt próximo. Os testes também exercitam interceptação por outra criatura, invocação e escudo da Edno.
- `resources` registra a cena inteira antes dos tiros, antes de `clearFloor` e um passo depois. Inclui tweens de interface e números de dano que podem estar ativos nesse passo. A limpeza isolada de timers, luzes, listeners, colliders e tweens dos disparos é testada com relógio controlado em `ProjectileFlight`, `CrossbowMuzzleFlash` e `BattleEndCleanup`.
- Em cópia descartável, os testes rejeitaram separadamente: seta comum no disparo especial, clarão no centro, lançamento físico pela arma, soltura um quadro antes, seta invisível, `onHit` duplicado, luz retida após revogação e limpeza do clarão desativada.

Na captura Canvas, um tween global ainda estava ativo um passo após a limpeza em ambas as revisões. No WebGL, as contagens voltaram ao estado inicial. Em ambos, ficaram zero projéteis, FX de rodada, luzes e timers. Em contato imediato no mesmo passo de física, o callback recebe a seta visível e a destrói antes do próximo desenho. Nesse caso o clarão é o sinal visual do disparo especial.

## Reprodução

Sirva a base em `127.0.0.1:17423` e esta revisão em `127.0.0.1:17422` com `pnpm dev-nolog --host 127.0.0.1 --port PORTA --strictPort` em diretórios separados. Use uma pasta temporária para Playwright e as capturas intermediárias. A partir da raiz desta revisão, com Docker Linux:

```sh
out=$(mktemp -d)
echo '{}' > "$out/package.json"
pnpm --dir "$out" add playwright@1.65.1
for label in before after; do
  for mode in canvas webgl; do
    docker run --rm -i --network host -v "$out/node_modules:/node_modules:ro" -v "$out:/out" \
      mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - "$label" "$mode" \
      < docs/evidence/gri-122/combat-check.mjs
  done
done
pnpm exec node docs/evidence/gri-122/compare.mjs "$out"
```

O último comando verifica os pares e regrava as evidências com Sharp. As posições de números flutuantes, a decoração e as quantidades globais de tweens podem variar entre execuções. Para as folhas isoladas, use `pnpm atlas:fx --sheet DIRETORIO`.
