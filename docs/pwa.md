# Grim Fight no celular

`covil-16` acrescenta 156 MP3 (3.536.478 bytes) via `AudioCatalog.audioPaths`. Após **Disponível offline**, desconecte e compare A/B/C em **Debug → Sons**. Os avisos do encontro são aquecidos no cache compartilhado de áudio decodificado. Bancos e matrizes ficam fora da distribuição.

O pacote `inferno-necropole-14` acrescenta 210 MP3 (5.424.354 bytes) ao inventário offline derivado de `AudioCatalog.audioPaths`. O cache de áudio decodificado é separado: o jogo aquece avisos do encontro e carrega os demais efeitos conforme o uso. Os WAV e bancos de amostras ficam fora da distribuição.

O pacote musical inclui as duas composições de combate da Aventura. A escuta privada de Passos na Escuridão usa arquivos locais em memória, sem passar pelo service worker.

O grupo `music` de `offline.json` é opcional. **Baixar músicas** grava os trechos em `grimfight-music-v1`, com verificação por SHA-256. O progresso conta bytes verificados. Interrompa e retome para aproveitar trechos completos; ao reabrir, o worker reconstrói o estado pelo cache. Para liberar espaço, escolha **Remover músicas offline**. A substituição da trilha conserva a versão anterior até verificar a nova. Se faltar espaço para atualizar o jogo base, o worker pode remover o pacote musical e repetir a gravação. Os saves ficam intactos e a música continua disponível online. Depois, use **Baixar músicas** para restaurar a cópia offline.

Os efeitos de comércio entram no pacote offline por `audioPaths`, com a mesma versão de build do catálogo. Para verificar, aguarde **Disponível offline**, desconecte e compare as variantes de `comercio-18` em Debug → Sons.

O checkpoint da Aventura fica no armazenamento local da origem do anfitrião. Limpar os dados do site também apaga o progresso e as credenciais de retorno. A prévia `?preview=expedition` usa um checkpoint próprio.

Em HTTPS, escolha **Instalar jogo** se o navegador oferecer instalação. No Safari do iPhone ou iPad, toque em Compartilhar → Adicionar à Tela de Início → Adicionar. Abra o jogo pelo ícone ainda com internet. O navegador pode separar o armazenamento do site e o do aplicativo, inclusive as partidas salvas.

O menu mostra a preparação automática, o tamanho em MiB e o progresso. **Interromper** conserva os arquivos já verificados; use **Retomar** para concluir. Em caso de falta de espaço, libere armazenamento antes de retomar. Só desconecte após **Disponível offline**. Se o sistema remover arquivos, volte à rede para recuperá-los. Evite apagar os dados do site: isso também pode apagar o histórico e a Torre.

## Como jogar

O pacote offline inclui os MP3 do piloto, do combate universal, de `navegacao-01` e as 21 variantes de progressão da S20. `audioPaths` fornece as URLs ao inventário com versão e MIME `audio/mpeg`. Se o navegador suspender o áudio, toque no jogo para reativá-lo. Em **Áudio**, confira o volume e a opção de silenciar ao perder foco. Convites cooperativos exigem conexão.

- Na Torre, toque no mercador e na taverna. Consulte a placa de detalhes, toque para comprar ou arraste o recruta até uma casa. Abra o baú para equipar itens. Toque no estandarte para lutar. **Continuar** usa o progresso local da Torre.
- Na Aventura, toque em qualquer espaço livre à esquerda para mover e à direita para mirar. Arraste a partir do ponto tocado. Cada direcional desaparece ao soltar o respectivo dedo. O ataque é automático. Para interagir, dê um toque curto no objeto ou use o botão perto de onde iniciou a última mira. O botão aparece apenas com um alvo ao alcance. Você pode manter o outro dedo em movimento. Pausar ou girar o aparelho encerra os gestos.
- Sem rede é possível jogar solo. Ao reconectar, use **Convidar amigos** ou **Entrar com código**. Um convite aberto offline preenche o código enquanto o lobby permanecer aberto.

## Atualizações

Uma nova publicação reaproveita os arquivos com conteúdo idêntico. Termine a partida e feche todas as abas e janelas do jogo para que a atualização pronta assuma o controle. Se a atualização falhar, a versão preparada continua instalada.

## Validação local

Use `pnpm pwa:icons --check`, `pnpm build-nolog` e `pnpm exec node --test __tests__/pwa/Offline.browser.test.cjs` com Chromium do Playwright disponível. O teste sobe uma origem de loopback efêmera e usa os arquivos de `dist/`. A variável `PWA_SHOTS` indica a pasta opcional de evidências. Para os testes da interface que importam os módulos do jogo, use `pnpm dev-nolog` e `PREVIEW_URL`.

O servidor de desenvolvimento e o acesso por IP remoto em HTTP não instalam o worker. Para o aceite em aparelho, use HTTPS isolado, instale, abra pelo ícone, aguarde o download, feche todas as janelas e reabra em modo avião. Confira histórico, continuação, arena inédita e Aventura solo. Retorne de outro aplicativo e verifique a pausa e os direcionais. Reconecte para testar o convite. Repita no navegador e na aplicação instalada.
