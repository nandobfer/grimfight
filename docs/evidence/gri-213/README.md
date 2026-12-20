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

Os roteiros usam Playwright e multitoque via CDP, com marcadores de contato exclusivos da gravação. A preparação posiciona herói, inimigo e objetos, congela inimigos ou encerra o combate com o chefe para alcançar cada situação. Os comandos passam pelo canvas. No cooperativo, dois clientes usam sinalização local. A coleta junto à porta mantém o comando de movimento mesmo quando o herói encosta na porta fechada.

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
