# Aplicativo desktop

Na Aventura, No Way Back e King of the Dead usam o inventário comum de músicas. Os blocos privados da Dark Dungeon ficam fora do instalador e das atualizações.

O pacote inclui os MP3 do grupo `music` desde a primeira abertura. O protocolo local resolve cada trecho versionado, sem worker. O atualizador aplica os mesmos hashes, reaproveitamento e retorno de versão do restante do inventário.

Grim Fight para Windows e Linux (x64), feito com Electron. O aplicativo abre o mesmo `dist/` do site, a partir de arquivos locais. Torre Infinita e Aventura solo funcionam sem internet desde a primeira abertura. Contratos internos: [aicontext/desktop-app.md](../aicontext/desktop-app.md).

## Jogar

O instalador inclui os efeitos do grupo `audio` de `offline.json`, inclusive `navegacao-01`. O protocolo local serve os MP3 como `audio/mpeg`. As preferências de **Áudio** são salvas no dispositivo, separadas das partidas. A troca de tela cheia pelo menu sinaliza a confirmação da janela.

- A primeira abertura é em tela cheia. **F11**, **Alt+Enter** ou **Tela cheia** no menu alternam para janela. Tamanho e posição ficam guardados.
- **Ctrl+Q** ou **Sair do jogo** fecham. **Esc** continua sendo do jogo.
- Em telas maiores que 1920×1080 o jogo é ampliado para manter a proporção.
- Abrir o jogo de novo traz a janela que já está aberta.

## Onde ficam os dados

| Sistema | Pasta |
| --- | --- |
| Windows | `%APPDATA%\grimfight` |
| Linux | `~/.config/grimfight` (ou `$XDG_CONFIG_HOME/grimfight`) |

| Item | Conteúdo |
| --- | --- |
| `saves/` | Torre, histórico, expedição e credenciais de retorno. É a pasta indicada para o Steam Cloud. |
| `settings/` | Qualidade gráfica e posição da janela, próprias da máquina. |
| `backups/` | Cópias de `saves/` feitas antes das três últimas trocas de versão. |
| `content/` | Atualizações baixadas. Pode ser apagada: o jogo volta à versão do pacote. |
| `grimfight.log` | Falhas de gravação, atualização e abertura. |

Cada `.save` tem um `.bak` com a gravação anterior, usado se o arquivo principal estiver danificado. Se o arquivo existir mas não puder ser lido (bloqueado por outro programa ou sem permissão), o jogo também abre pelo `.bak` e registra a falha em `grimfight.log`. Na gravação seguinte, o original é guardado ao lado como `.unread`, sem ser sobrescrito. Se acontecer de novo, os próximos viram `.unread-2`, `.unread-3` e assim por diante. Para voltar a um deles, feche o jogo e troque o final do nome para `.save`.

Para restaurar um backup, feche o jogo e copie os arquivos da pasta escolhida para `saves/`.

O progresso do navegador não é transferido: o aplicativo não tem acesso aos dados de outro programa.

## Atualização automática

Com internet, o jogo consulta `https://grimfight.com.br/offline.json` depois de mostrar o menu e a cada 30 minutos. Baixa somente os arquivos diferentes e confere o SHA-256 de cada um. Quando tudo está pronto, o menu oferece **Reiniciar e atualizar**. Quem não clicar recebe a versão nova na próxima abertura.

Se a versão nova não chegar ao menu, o aplicativo volta sozinho para a anterior e não tenta aquela publicação de novo. Isso cobre falhas de abertura; um defeito que só apareça durante a partida exige outra publicação do site.

A atualização troca apenas o jogo. Mudanças na casca (`desktop/src`), no Electron ou no ícone exigem um pacote novo.

`desktop/channels.json` define os canais. Para desligar a atualização em um deles, mude `updates` para `false` e gere outro pacote.

## Desenvolver e empacotar

Requer Node 24 ou mais novo.

```bash
pnpm install --frozen-lockfile
pnpm desktop:install
pnpm build-nolog
pnpm desktop:dev                       # abre o dist/ atual
pnpm desktop:package                   # Windows e Linux em desktop/out/
pnpm desktop:package --platform linux --channel steam
```

`desktop/` tem lockfile próprio, então instalar o site não baixa o Electron. O mesmo `dist/` e o mesmo commit geram arquivos idênticos.

A versão do conteúdo vem do horário do build. Para repetir também o `dist/`, fixe esse horário na data do commit, como o CI faz:

```bash
export SOURCE_DATE_EPOCH=$(git log -1 --format=%ct)
pnpm build-nolog && pnpm desktop:package
```

O workflow constrói e empacota duas vezes e falha se os SHA-256 forem diferentes. O site não define essa variável e continua com uma versão nova a cada build. Por isso um pacote do CI vê o site publicado depois do commit como mais novo e se atualiza, inclusive quando o pacote é de outra branch: para testar o conteúdo dela, abra o jogo sem rede.

No GitHub, **Actions → Desktop** gera os pacotes a cada push na `main`, em PRs que tocam a casca e por disparo manual. O artefato `grimfight-desktop` fica disponível por 7 dias. Nada é publicado em loja.

O pacote não é assinado: o Windows pode avisar que o editor é desconhecido.

No Linux, algumas distribuições bloqueiam o isolamento do Chromium para programas extraídos manualmente. Se o jogo não abrir e o terminal citar `chrome-sandbox`:

```bash
sudo chown root:root chrome-sandbox && sudo chmod 4755 chrome-sandbox
```

Nesse caso, extraia o jogo num caminho sem espaços: o Chromium não encontra o `chrome-sandbox` se houver algum.

Não use `--no-sandbox`: a atualização baixa conteúdo da internet e conta com esse isolamento.

## Testes

```bash
pnpm test __tests__/desktop
pnpm exec node --test __tests__/desktop/App.package.test.cjs      # pacote extraído em desktop/build
pnpm exec node --test __tests__/desktop/Window.package.test.cjs   # Linux com gerenciador de janelas e xdotool
```

`DESKTOP_APP` aponta para outra pasta extraída e `DESKTOP_SHOTS` guarda capturas. Acima de 1920×1080, essas capturas saem cortadas porque a ferramenta ignora a ampliação da página; capture a tela do sistema. Os testes usam uma pasta de dados temporária.

O cooperativo usa sinalização real. Suba a imagem do site do mesmo commit com `.env.adventure` ([configuração](adventure-multiplayer.md)) e rode:

```bash
DESKTOP_SITE=http://127.0.0.1:18219 CHROME_PATH=/caminho/do/chrome pnpm exec node --test __tests__/desktop/Coop.package.test.cjs
```

O `--env-file` do `docker run` mantém aspas nos valores, ao contrário do Compose. Com aspas, o Soketi recusa a chave.
