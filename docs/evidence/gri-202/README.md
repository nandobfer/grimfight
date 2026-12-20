# GRI-202 · Saque e comércio na Aventura

## Reprodução

Na raiz, rode `pnpm dev-nolog --port 18202 --host 127.0.0.1 --strictPort`. Em outro terminal com os navegadores do Playwright e bibliotecas instaladas:

```sh
PREVIEW_URL=http://127.0.0.1:18202 COOP=1 LOCAL_SIGNAL=1 pnpm exec node --test --test-concurrency=1 __tests__/game-adventure/AdventureEconomy*.browser.test.cjs
PREVIEW_URL=http://127.0.0.1:18202 WEBGL=1 pnpm exec node --test __tests__/game-adventure/AdventureEconomyVisual.browser.test.cjs
```

Para salvar capturas e gravações, defina `ADVENTURE_SHOTS` com o diretório de saída. Os ensaios usam a cena real com preparação controlada: posicionamento próximo ao baú e à loja no solo, componentes de teste para comparar dano e lotar a mochila, e uma pilha de valor conhecido no cooperativo. A sinalização local liga Chromium e Firefox via WebRTC. Neste ambiente os navegadores rodaram no contêiner Playwright v1.65.1-noble, com a prévia Vite no host.

## Inspeção visual

- [Saque em Canvas](loot-canvas.png) e [WebGL](loot-webgl.png): a mesma sala com moedas, Rod e Deathblade. O teste compara quadros, esconde o grupo sob a névoa e reconstrói a cena econômica após conferir a destruição dos objetos anteriores e a retirada das interações.
- [Loja](loja.png) e [expedição solo](expedicao.mp4): o baú da sala 8 da seed 42 deixa ouro e um componente. O saldo só sobe após a coleta. A ficha de compra fica à esquerda, separada da mochila.
- [Prévia no celular](touch-preview.png) e [gestos](touch.mp4): o Chromium emula toque por `Input.dispatchTouchEvent` em retrato, paisagem e tela ampla. O teste compara os IDs da mochila depois de arrastar até a última casa, cancela a prévia, solta um item no cenário, compra, confirma a receita e vende.
- [Disputa cooperativa](disputa.mp4): na seed 182, duas carteiras dividem 21 moedas e recebem 10 cada. Após outra pilha de 7, cada uma fica com 13, suficiente para comprar um componente. A loja aceita uma única compra da mesma oferta.

## Contratos

Passaram os 188 arquivos da seleção Vitest (`game-adventure game-items game-fx fx-rig preview`), o TypeScript com `--noEmit --noUnusedLocals false --noUnusedParameters false`, os seis cenários de navegador e a repetição visual em WebGL. A reconexão cobriu interrupção antes e após a compra, crédito na carteira reservada e sincronização das recompensas deixadas no chão. O toque foi emulado e a sinalização foi local.

`adventure-gold-pile`, `adventure-loot-beam-silver` e `adventure-loot-beam-gold` entram uma vez cada pela pré-carga do registro. O inventário passou de 73.309.128 para 75.301.464 bytes RGBA (+1.992.336 bytes, cerca de 1,90 MiB). Todos os demais atlas permanecem iguais. `pnpm atlas:fx --check`, `pnpm check:assets` e o teste `FxContracts` passaram.

Em uma página isolada, a interceptação das respostas de módulos do Vite permitiu testar cinco mutações sem gravá-las nas fontes. Ao omitir a remoção da pilha, o segundo pedido voltou a pagar. Sem o reconhecimento do Comerciante, a venda falhou. Sem a ação de fim do arraste, a ordem ficou inalterada. Sem limpar a prévia, o tooltip persistiu. Sem localizar o ID comprado, o botão de combinação não apareceu. A página de controle completou os gestos com as regras originais.
