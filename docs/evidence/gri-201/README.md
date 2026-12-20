# GRI-201 · Instalação, toque e distribuição

Ambiente: Chromium headless 161.0.8219.4 com Playwright em Linux, emulação de toque e rede desligada por contexto. O teste de produção usa uma origem isolada em loopback. A validação da cena com instrumentação usa o Vite local.

## Preparação e reabertura

As capturas abaixo registram as rodadas de desenvolvimento. Após ajustar a margem do [ícone adaptativo](installation/maskable-safe.png) e as instruções de toque, o roteiro `Offline.browser.test.cjs` passou novamente na distribuição final `mxvdb8jr`: 548 URLs, 547 conteúdos, 47.117.355 bytes únicos e 3.440.760 bytes na atualização simulada com interrupção. A suíte específica de PWA, pré-carga, FX, preparação e Aventura passou nos 11 arquivos.

- [Estandarte do rig](../../../public/pwa/icon-192.png) · [versão adaptativa](../../../public/pwa/icon-maskable-512.png). `pnpm pwa:icons --check` e a comparação binária do pátio passaram.
- [Progresso e interrupção](installation/progress.jpg) · [Menu offline](offline/menu.jpg). A preparação da distribuição `mxvc9513` reuniu 548 URLs, 547 conteúdos distintos e 47.117.594 bytes únicos (44,9 MiB). [Volume por grupo](inventory.json). As medições indicam bytes de conteúdo sem compressão HTTP, excluídos cabeçalhos, worker e transferências do navegador fora da preparação.
- [Torre sem rede](offline/tower.jpg). O teste abriu a Masmorra e recarregou o jogo para continuar, depois iniciou Aventura solo no mesmo contexto sem rede. A criação de sala ficou desabilitada.
- [Movimento e mira](touch/dual.jpg) · [Retrato após cancelamento](touch/portrait.jpg) · [Ação de porta](touch/door.jpg). No cenário de três dedos, o teste posicionou Laherce ao lado de uma porta real e congelou os inimigos. O terceiro ponteiro abriu a porta enquanto o comando manteve os dois vetores. A versão que dependia de `click` falhou nesse teste. O acionamento no início do toque passou.
- O cenário de produção também simulou a recusa do prompt, `appinstalled`, identificação do iPhone e execução instalada. O teste da distribuição `mxvcxdbx` corrompeu o CSS no cache, confirmou a página mínima de recuperação offline e recuperou o jogo após reconectar.

## Atualização

- [Comparação entre duas compilações Vite](updates/builds.json): 545 conteúdos iguais; somente HTML e bundle de entrada mudaram (1.719.894 bytes novos). Mudanças de query nos atlas não alteraram suas identidades de conteúdo.
- [Tráfego do cenário controlado](update-comparison.json): a partir do build A, o servidor de teste mudou o identificador da publicação, as queries, o JS e o CSS e simulou erro ao servir o CSS. A transferência da atualização, incluindo tentativa interrompida e repetição do JS, somou 3.438.856 bytes. Nenhum atlas precisou ser baixado na atualização.
- [Atualização em espera](updates/waiting.jpg). A Aventura permaneceu aberta em outra aba. Após fechar ambas, a reabertura offline confirmou o CSS novo e a opção Continuar habilitada.
- `nginx -t` passou. Com a distribuição `mxvcxdbx` montada na imagem nginx, `/sw.js` retornou JavaScript byte a byte igual à saída do build e `no-cache, no-store, must-revalidate`. Manifesto com `application/manifest+json`, inventário com `application/json`, ícone ausente com 404 e assinador sem configuração com 503 e `no-store`.

## Regressões e limites

O Vitest com `RIG_PORTRAIT_SAMPLE=dranho pnpm test --testTimeout=60000 --maxWorkers=3` concluiu com 6.267 testes aprovados e 58 ignorados. A execução anterior com todos os retratos teve seis falhas: cinco por tempo e uma de URL do inventário durante a mudança do helper de versão. Os seis passaram na repetição. `pnpm exec tsc --noEmit` ainda aponta 29 diagnósticos TS6133 em arquivos preexistentes. Desabilitando somente as duas verificações de símbolos sem uso, a checagem de tipos passou.

No navegador, passaram a seleção responsiva de arenas (incluindo 360×800, 390×844, 640×360, 844×390, 915×412, tablet nas duas orientações, 1280×720 e 1920×1080), loja e venda por toque, troca e escolha de melhorias, bigorna, continuação, derrota e progressão de chefe. A execução ampla de arenas foi interrompida por duração; a seleção acima foi executada separadamente.

Mutações temporárias no carregamento do Vitest removeram a comparação de integridade, a validação de ponteiro em movimento, o cancelamento no resize e a subtração do deslocamento horizontal. Cada mutação derrubou seu teste correspondente. As fontes distribuídas não receberam essas mutações.

Pendências de aceite: instalação nativa real no desktop, Android e iOS, prévia HTTPS externa, modo avião no aparelho, áreas seguras físicas e armazenamento separado do Safari, rodada completa de todas as combinações de arena e reconexão com infraestrutura cooperativa real. A emulação não confirma esses cenários. [Roteiro de verificação](../../pwa.md).
