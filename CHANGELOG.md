# Novidades

Mudanças de cada versão do Sherlock Notes. O app mostra este arquivo em **Novidades**, e cada release no GitHub leva a seção da sua versão.

As versões seguem `major.minor.patch`: **major** quando algo deixa de ser compatível, **minor** para funcionalidades novas e **patch** para correções.

## 1.7.0 - 2026-12-27

### Novo
- Copie um texto em qualquer programa e dê Ctrl+V no quadro: ele vira um texto onde o mouse está.
- Novos atalhos no quadro: Ctrl+A seleciona tudo, Ctrl+X recorta, Ctrl+D duplica a seleção e as setas a movem (com Shift, de 10 em 10).
- Botão direito em um objeto, **Trazer para frente** ou **Enviar para trás** (Ctrl+] e Ctrl+[).

### Correções
- Abrir o app com ele já aberto agora traz a janela para a frente, em vez de abrir uma segunda, que podia perder o tema e o idioma.

## 1.5.2 - 2026-12-27

### Correções
- Imagens novas agora entram no quadro já com a fonte escolhida para os textos.

## 1.5.1 - 2026-12-27

### Correções
- Copiar uma imagem do próprio quadro e dar Ctrl+V com outra imagem selecionada agora troca a foto dela, mantendo a moldura e a legenda.

## 1.5.0 - 2026-12-27

### Melhorias
- Ao redimensionar uma moldura, o que está dentro dela é redimensionado junto. Ctrl+Z desfaz tudo de uma vez.

### Correções
- Depois de copiar um objeto do quadro, o Ctrl+V continuava colando esse objeto mesmo que você copiasse um print ou outra imagem. Agora vale sempre a última cópia.
- Agora dá para trocar a fonte do texto de uma linha: selecione a linha e escolha a fonte na barra.

## 1.4.0 - 2026-12-27

### Novo
- Dá para escrever em uma linha entre alfinetes (dois cliques nela), acima ou abaixo. O texto acompanha a linha quando as coisas se movem.
- A fonte da legenda das imagens agora pode ser trocada: selecione a imagem e escolha a fonte na barra.
- Para trocar a foto de uma imagem, selecione-a e cole outra com Ctrl+V: a moldura e a legenda ficam.
- A cor da letra mostra as 5 últimas cores usadas, para repetir com um clique.

### Melhorias
- A fonte escolhida continua valendo para os próximos textos e legendas, mesmo depois de fechar o app.

## 1.3.0 - 2026-12-26

### Novo
- Botão direito em uma imagem do quadro, **Alterar rótulo**: dá para mudar o nome que os links para ela mostram sem ir até a aba Imagens.

## 1.2.1 - 2026-12-26

### Correções
- Depois de atualizar, o app podia continuar mostrando as telas da versão anterior.

## 1.2.0 - 2026-12-26

### Novo
- O app em português ou inglês. Ele segue o idioma do computador, e dá para trocar na lista de casos ou na engrenagem do caso. Os seus textos não mudam.
- Mais fontes para os textos do quadro: Inter, Lora e Caveat.

### Melhorias
- Topo da lista de casos mais limpo: Feedback, GitHub e Apoiar passaram para o rodapé.

## 1.1.0 - 2026-12-26

### Novo
- Botão Novidades na lista de casos, com o que mudou em cada versão.
- Botão Apoiar na lista de casos, para ajudar o projeto com um Pix.

## 1.0.0 - 2026-12-26

Primeira versão estável.

### Novo
- Modo escuro também na lista de casos.
- Cor, estilo de linha e espessura no desenho livre.
- O menu de um objeto lista o que os alfinetes e linhas ligam a ele.
- Ao abrir um caso, o quadro já mostra tudo o que há nele.
- A lista de casos mostra a versão do app e se há uma versão nova.
- Feedback e link para o projeto no GitHub.

### Melhorias
- O quadro acompanha quando se arrasta qualquer item até a borda.
- Branco mais suave no quadro do modo claro.
- Fica mais claro que o duplo clique está editando um texto.
- Sem a barra de menu padrão do Electron.
- O modo de mesa (mestre e jogadores) saiu do app, que agora é só para uso no seu computador.

### Segurança
- Proteções do app reforçadas e Electron atualizado para a versão 45.
