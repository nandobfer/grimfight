# Aplicativo desktop

A casca Electron fica em `desktop/`, com lockfile próprio, e distribui o mesmo build do site. Uso, pastas e testes: [docs/desktop.md](../docs/desktop.md).

## Fronteira com o jogo

- `src/platform/desktop.ts` define `DesktopShell`, o único contrato entre os dois lados. `desktop()` é indefinido no site e na PWA, que mantêm o comportamento de navegador.
- `src/platform/gameStorage.ts` é a única porta para dados salvos: arquivos no desktop, `localStorage` no navegador. Um teste impede uso de `localStorage` em outro arquivo de `src/`.
- O contrato é síncrono, pois `RunPersistence` e `AdventurePersistence` confirmam a gravação na hora. Falha de disco vira exceção, como a cota do navegador.
- Ao exigir algo novo da casca, aumente juntos `REQUIRED_SHELL` e `SHELL_VERSION` (`desktop/src/channel.ts`). Pacotes antigos deixam de baixar esse conteúdo e avisam o jogador.

## Conteúdo

- `offline.json` (`vite/pwaInventory.mjs`) é a lista do pacote, da atualização e da PWA. A casca responde 404 a todo endereço fora dela, mesmo com internet. Use `versionRuntimeAsset` e os catálogos para novos recursos.
- `ContentStore` escolhe a versão mais nova entre a do pacote e as baixadas. O pacote nunca é alterado. `ContentUpdater` só libera uma versão com todos os arquivos conferidos.
- `vite/buildVersion.mjs` define a versão, crescente no tempo. O CI do desktop a fixa na data do commit por `SOURCE_DATE_EPOCH`; o site usa o relógio.
- Uma versão baixada fica em prova até `DesktopMenu` chamar `ready()`. Se não chegar lá, é descartada. Mover ou atrasar essa chamada quebra a reversão.
- O conteúdo baixado roda sem Node, com isolamento de contexto, sandbox e CSP. Um novo destino de rede precisa entrar na política de `desktop/src/protocol.ts`.

## Saves

- `FileStorage` grava uma chave por arquivo, com troca atômica, soma de verificação e `.bak`. Remover uma chave apaga também o `.bak`, para que uma partida encerrada não volte.
- Um arquivo principal ilegível nunca é sobrescrito nem apagado: vira `.unread` (ou `.unread-2`, `-3`…, sem substituir os anteriores) quando a chave muda. O `.bak` assume e o jogo abre.
- `migrateLocalStorage` só considera concluída a cópia do `localStorage` do próprio aplicativo depois de gravar `MIGRATED_KEY`. Até lá os originais valem e a cópia recomeça. Se ela falhar, a sessão joga nos originais. As chaves em migração ficam registradas em `MOVING_KEY` antes da primeira cópia, para que a próxima tentativa apague dos arquivos o que o jogador apagou nesse meio-tempo. Esse registro também é um arquivo: com o `localStorage` cheio, a migração precisa funcionar. Os saves do site não são migrados (decisão D2 da GRI-219).
- O formato dos valores é o mesmo do navegador. Mudanças de DTO continuam obrigadas a ler saves antigos: a atualização faz backup, mas não converte dados.
- Chaves próprias da máquina entram em `SETTINGS`; as demais vão para `saves/`, a pasta destinada ao Steam Cloud.
- Não mude o nome da pasta de dados nem a origem `app://grimfight`.

## Janela e rede

- A casca trata F11, Alt+Enter e Ctrl+Q antes da página. Acima do maior layout do jogo, amplia a página inteira; o jogo não precisa saber.
- Service worker, instalação e avisos da PWA ficam desligados. O ponteiro por toque não força o Canvas no desktop.
- `/adventure/signal` é encaminhado ao site com a origem dele. As partidas seguem direto entre os jogadores. Convites usam `publicAddress()`.
