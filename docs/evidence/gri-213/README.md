# GRI-213 · Controles móveis da Aventura

## Roteiro para celular

Abra **Jogar → Aventura**, escolha **Laherce**, tamanho médio, seed **42**. Em espaço livre, encoste à esquerda e arraste para andar. Repita à direita para mirar. Cruze o centro e solte um dedo de cada vez. Experimente iniciar a mira mais acima e perto da borda. A base deve ficar sob o ponto inicial, inclusive quando parte do círculo sair da tela.

Perto de uma porta, use **Abrir** sem levantar o polegar esquerdo. Ao encontrar ouro, passe por ele antes de tocar em **Coletar**. Verifique o alcance do botão com a mão direita, o espaço até a mira e se consegue retomar o controle depois de abrir a mochila, pausar e girar o aparelho. Na sala cooperativa, seed **182**, pressione a ação e peça ao outro jogador que pegue o objeto antes da soltura.

## Registros do Chromium

Referência antes da mudança (`50d2f421`): [retrato](base-390.png) · [paisagem](base-844.png).

| Gravação | O que conferir |
|---|---|
| [Retrato](touch-portrait.webm) | Multitoque em alturas diferentes, cruzamento, reposicionamento, toque direto, coleta, mapa e painéis. |
| [Paisagem](touch-landscape.webm) | Bordas, coleta mantendo a direção, abertura de porta e ataque automático. |
| [Interações](touch-context.webm) | Baú, coleta, loja, recrutamento, portão, confirmações, escadaria e rotação. |
| [Convidado](touch-dispute-j2.webm) · [anfitrião](touch-dispute.webm) | A primeira pilha desaparece durante o toque. A segunda só sai com novo toque. Reanimação, votação e descida. |

Comparação da posição de **Coletar** antes e depois de iniciar outra mira: [retrato 1](gold-390-false.png) · [retrato 2](gold-390-true.png) · [paisagem 1](gold-844-false.png) · [paisagem 2](gold-844-true.png). [Após a rotação](rotation.png).

Os roteiros usam Playwright e multitoque via CDP, com marcadores de contato exclusivos da gravação. A preparação posiciona herói, inimigo e objetos, congela inimigos ou encerra o combate com o chefe para alcançar cada situação. Os comandos passam pelo canvas. No cooperativo, dois clientes usam sinalização local.

### Revisão 1

Os vídeos de retrato e paisagem começam com o herói em x=310, duas pilhas já no chão em x=500 e x=730 e nenhum botão de interação. O jogador mantém o mesmo contato esquerdo nos dois percursos. Na primeira coleta ainda não houve mira. Na segunda, ele arrasta e solta a mira antes de tocar em **Coletar**. Em cada caso a pilha permanece até a soltura e a carteira recebe o valor uma vez.

| Tela e coleta | x antes de pressionar | x durante o toque | x após coletar | x ainda andando |
|---|---:|---:|---:|---:|
| Retrato, primeira | 403 | 427 | 448 | 454 |
| Retrato, segunda | 670 | 733 | 769 | 784 |
| Paisagem, primeira | 394 | 418 | 427 | 433 |
| Paisagem, segunda | 658 | 793 | 838 | 864 |

Em 390×844, as origens de movimento (150, 515) e mira (200, 600) reproduzem o conflito central. O teste verifica a ordem de desenho e a separação dos retângulos do botão e da base esquerda. A gravação do convidado mostra **Reanimar** sumir durante o progresso, reaparecer após interrupção por movimento e permitir a conclusão em uma nova tentativa.

### Revisão 2

[Coletar antes de iniciar o movimento](touch-action-first.webm) · Chromium 390×844, seed 42. Com a mira solta em (200, 600), o segundo contato começa em (150, 550). Antes da correção, o centro de **Coletar** saltava de y=515,35 para y=472,35. Agora o botão permanece sob o primeiro dedo. Arrastar para fora libera o reposicionamento e preserva o ouro; na segunda tentativa, soltar no ponto original recolhe a pilha uma vez e mantém o contato esquerdo ativo.

## Reprodução automatizada

Com `pnpm dev-nolog` aberto, defina `PREVIEW_URL` para o endereço exibido e, se necessário, `CHROME_PATH` para o Chromium. Para gravar, defina `ADVENTURE_SHOTS=docs/evidence/gri-213`.

```sh
LOCAL_SIGNAL=1 CHROMIUM_GUEST=1 WIDTH=960 HEIGHT=844 pnpm exec node --test --test-concurrency=1 __tests__/game-adventure/AdventureTouch{Interaction,Route,Coop}.browser.test.cjs
pnpm test __tests__/game-adventure __tests__/game-arena __tests__/ui-rig
pnpm build-nolog
pnpm exec node --test __tests__/pwa/Offline.browser.test.cjs
```

Telas úteis: 320×568, 390×568, 390×844, 568×320, 844×390 e 960×540. Os testes simulam recortes nas quatro bordas. A suíte de chefe cobre também larguras de 320 com cinco aliados. Em oito execuções isoladas do Vitest, uma alteração temporária por vez no código carregado fez falhar a verificação correspondente: propriedade do ponteiro, troca de metade, limpeza, clique sintético, distância máxima, identidade, âncora e exclusividade do botão.

## Resultado de 20/12/2026

- Vitest: 631 testes em 62 arquivos. Build de produção aprovado. A instalação e o uso offline passaram com movimento, abertura da porta e dano automático no inimigo após a abertura.
- Chromium: 18 casos aprovados em execuções por grupo, incluindo os quatro novos percursos, mapa, ficha, chefe, vida e mana, inventário, economia, terceiro toque, transição Torre → Aventura → Torre e PWA. Os testes de reinício passaram a confirmar a exclusão do checkpoint e o roteiro da Torre seleciona **Nova aventura** quando há save.
- `pnpm exec tsc --noEmit`: os mesmos 24 diagnósticos TS6133 em `50d2f421` e no worktree. A comparação das linhas de erro foi idêntica.

**Aceite físico pendente.** As gravações mostram o navegador emulado. Faltam avaliar conforto, alcance dos polegares, gestos do sistema operacional e retorno de outro aplicativo em um aparelho real. A disputa foi exercitada com sinalização local; a reconexão durante um gesto não foi simulada em uma rede móvel.
