# UI Credits

## Features

### Janela de Créditos
O botão **Créditos** fica no passo inicial do menu principal (`MainMenu`), abaixo de **Histórico**, e só existe ali: o menu principal não aparece durante o combate. `CreditsDialog` (`src/ui/MainMenu/Credits/CreditsDialog.tsx`) é um `Dialog` MUI só de interface: não emite eventos no `EventBus` nem toca no estado do jogo. Fecha pelo ✕, pelo clique fora e pelo Esc; o conteúdo rola dentro da altura útil da tela e os textos das licenças ficam em blocos recolhíveis.

### Conteúdo
`creditsContent.ts` guarda os dados puros: autoria, aviso de conteúdo gerado por IA, licença do jogo (AGPL-3.0-only, código e assets, com o link do código-fonte) e `THIRD_PARTY_CREDITS`, um aviso por grupo de pacotes com nome, licença e copyright. `licenseTexts.ts` traz uma vez o texto padrão de cada licença citada. Pacote cuja licença publicada difere do texto padrão (hoje `hoist-non-react-statics`, com a cláusula de Yahoo! e dos contribuidores do YUI) leva o próprio texto, literal, em `text`. `licenseBlocks()` monta os blocos exibidos: um por licença padrão citada e um por texto próprio. Pacotes só são agrupados num aviso quando o copyright publicado é idêntico.

A lista espelha os pacotes que o build de produção realmente inclui no bundle. O build remove os comentários de licença do JavaScript (`comments: false` no terser), então a janela de Créditos é o lugar onde os avisos exigidos por MIT, ISC, BSD-3-Clause e OFL-1.1 são distribuídos. Pacotes só declarados (como `@fontsource/roboto`, nunca importado) ou usados só no build não entram.

### Manutenção
Ao adicionar, remover ou atualizar uma dependência que vai para o bundle, atualize `THIRD_PARTY_CREDITS` (e `licenseTexts.ts` se surgir uma licença nova) e a tabela de bibliotecas de `docs/steam/ip-audit.md`. `__tests__/ui/Credits.test.ts` falha quando uma dependência direta não aparece nos créditos, quando a licença declarada diverge da do pacote instalado, quando o copyright de um aviso não está no arquivo de licença publicado, quando os termos publicados divergem do texto padrão usado (ou do texto próprio) e quando a janela renderizada deixa de mostrar algum aviso ou texto. `__tests__/ui/RenamedNames.browser.test.cjs` abre a janela pelo menu principal em 1280x720 e 360x640, confere autoria, aviso de IA, rolagem interna dentro da tela e o fechamento pelo ✕, pelo clique fora e pelo Esc.
