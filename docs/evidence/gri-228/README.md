# GRI-228 · NPCs no lobby da Aventura

Os lugares livres do lobby podem ser preenchidos por companheiros controlados pela IA. No solo e como anfitrião, use **Adicionar NPC**, **Trocar personagem** e **Remover**. Os convidados acompanham as mudanças, mas não as editam. Ao iniciar, cada NPC entra na formação pelo mesmo caminho dos recrutas, perto da entrada e com o anfitrião como dono. Com os quatro lugares ocupados, a entrada é recusada com “Grupo cheio”.

| Captura | O que mostra |
|---|---|
| [solo-1366.png](solo-1366.png) | Solo com três NPCs (Grupo 4/4), controles de troca e remoção |
| [solo-1366-entrada.png](solo-1366-entrada.png) | Partida iniciada com Laherce, Megumin e Vania ao redor do herói na entrada |
| [solo-390.png](solo-390.png), [solo-390-entrada.png](solo-390-entrada.png) | O mesmo fluxo no layout compacto (abas) |
| [coop-anfitriao.png](coop-anfitriao.png), [coop-convidado.png](coop-convidado.png) | Formação mista: J2 convidado, J3 e J4 NPCs; o convidado vê os NPCs sem controles |
| [coop-grupo-cheio.png](coop-grupo-cheio.png) | Terceiro navegador recusado com “Grupo cheio” |
| [retomada.png](retomada.png) | Card do checkpoint listando o companheiro salvo |

## Verificação

- `pnpm exec tsc --noEmit`, `pnpm test` (538 arquivos e 7955 testes passaram; 64 foram pulados) e `pnpm build-nolog` concluíram sem erro.
- `__tests__/game-adventure/AdventureLobbyNpc.test.ts` cobre ocupação, troca, remoção, reservas entre humanos e NPCs, prontidão, protocolo, permissões, transporte da formação, retomada, catálogo e ordem do recrutamento.
- `__tests__/game-adventure/AdventureLobbyNpc.browser.test.cjs` testa o solo em 1366×768 e 390×844, o cooperativo com “Grupo cheio” e a mesma formação no anfitrião e no convidado, e também o autosave com retomada. No caso de autosave, o teste pede a gravação, remove um NPC com o pedido ainda pendente, conclui a escrita, relê pelo `AdventurePersistence.read()` e continua a expedição. Só o companheiro restante volta, com o mesmo serial.
- Prova de mutação: quando a gravação usa a lista de companheiros do checkpoint anterior em vez da formação viva, o caso de autosave falha, porque a gravação é recusada por inconsistência. Ao restaurar o código, o teste volta a passar.
- Regressão no navegador: `AdventureLobbyUx` e `AdventureLobby` passaram (16 de 17; 1 foi pulado por variável de ambiente). `AdventureCoop` ficou pulado neste ambiente. A mensagem esperada ali foi atualizada para “Grupo cheio”.

Pendência: o caso de quatro jogadores de `AdventureCoop.browser.test.cjs` não rodou aqui, porque depende do ambiente cooperativo completo.

### Revisão — rodada 1

- F1: o convidado vê os companheiros salvos no lobby de retomada (`retomada-convidado.png`), pelo resumo `companions` publicado pelo anfitrião. Prova de mutação: sem ler o resumo replicado na visão do lobby, o caso cooperativo de retomada falha; restaurado, passa.
- F2: na prévia com trait comum, o NPC não pode usar o herói efetivo de um lugar humano, e os NPCs que passam a coincidir são retirados ao ligar a prévia ou quando um convidado entra (Vitest).
- F3: o teste de navegador confere o nível dos NPCs do lobby no primeiro andar e, após a descida com o herói acima do nível mínimo, confirma que eles ficam um nível abaixo do herói, com os mesmos seriais.
- Os 6 casos de `AdventureLobbyNpc.browser.test.cjs` passaram, e a regressão de `AdventureLobbyUx`/`AdventureLobby` passou de novo (16 de 17, 1 pulado).

### Revisão — rodada 2

- F4: sozinho, ligar a prévia com trait comum mantém os NPCs escolhidos e o lançamento solo usa o herói do jogador; a reserva dos heróis fixos só vale com mais de um humano (`sharedPreview`). Coberto em Vitest e no navegador (`?preview=party`, Laherce em J3, prévia ligada, início com Maximus e Laherce). Prova de mutação: aplicando a prévia também sozinho, o caso de navegador falha; restaurado, passa. Os 7 casos de `AdventureLobbyNpc.browser.test.cjs` passaram.

### Revisão — rodada 3

- F5: a cena voltou a seguir o `shared` da sessão cooperativa; `sharedPreview` ficou só nas reservas antes do início. Caso de navegador novo: `?preview=party&shared`, início com um convidado, o anfitrião luta com o herói fixo da prévia, o convidado sai de vez e a descida para o andar 2 mantém esse herói. Prova de mutação: exigindo mais de um humano também na cena, o caso falha; restaurado, passa. Os 8 casos de `AdventureLobbyNpc.browser.test.cjs` passaram.

## Reprodução

```sh
pnpm dev-nolog --host 127.0.0.1 --port 18228 --strictPort
W=$PWD; docker run --rm --name gri228-npc-$$ --network host --ipc=host -v "$W:$W" -w "$W" \
  -e PREVIEW_URL=http://127.0.0.1:18228 -e CHROME_PATH=/ms-playwright/chromium-1255/chrome-linux64/chrome \
  -e NPC_SHOTS=docs/evidence/gri-228 -e LOCAL_SIGNAL=1 \
  mcr.microsoft.com/playwright:v1.65.1-noble node --test __tests__/game-adventure/AdventureLobbyNpc.browser.test.cjs
```

Ambiente: Linux, Chromium 1255 da imagem `mcr.microsoft.com/playwright:v1.65.1-noble`, Canvas (`--disable-webgl`) e qualidade Econômica.
