# Novidades

Mudanças de cada versão do Sherlock Notes. O app mostra este arquivo em **Novidades**, e cada release no GitHub leva a seção da sua versão.

As versões seguem `major.minor.patch`: **major** quando algo deixa de ser compatível, **minor** para funcionalidades novas e **patch** para correções.

## 1.6.0 - 2026-12-27

Pastas de imagens mais fáceis, textos colados direto no quadro e novos atalhos.

### Novo
- Filtros nas imagens: selecione uma imagem do quadro e escolha entre Cinza, Sépia, Avermelhado, Negativo ou Alto contraste. A imagem original continua guardada, e é só voltar para Sem filtro.
- Copie um texto em qualquer programa e aperte Ctrl+V no quadro: ele aparece onde o mouse está.
- Mais atalhos: Ctrl+A seleciona tudo, Ctrl+X recorta para colar onde o mouse está, Ctrl+D duplica e as setas movem a seleção (com Shift, de 10 em 10).
- Escolha o que fica por cima: clique com o botão direito em um objeto e use Trazer para frente ou Enviar para trás (Ctrl+] e Ctrl+[).

### Melhorias
- Na aba Imagens, use **Nova pasta** e clique nas imagens que vão para ela, ou arraste uma imagem sobre outra. O campo "Pasta" de cada imagem saiu.
- Use **Selecionar** para mover várias imagens de uma vez, **Adicionar imagens** para encher uma pasta e **Excluir pasta** para desfazê-la sem apagar as imagens.

### Correções
- Um texto recortado ou copiado do quadro agora pode ser colado na legenda de uma imagem, dentro de outro texto ou em outro programa.
- Os objetos colados com Ctrl+V agora aparecem onde o mouse está, e não mais perto de onde foram copiados.
- Abrir o app quando ele já está aberto agora mostra a janela que você tinha. Antes, abria uma segunda, que podia perder o tema e o idioma.

## 1.5.2 - 2026-12-27

### Melhorias
- A ferramenta Moldura, que junta objetos sob um nome, agora se chama Grupo. Assim ela não se confunde mais com a moldura das imagens.

### Correções
- Imagens novas agora entram no quadro já com a fonte escolhida para os textos.

## 1.5.1 - 2026-12-27

Trocar a foto de uma imagem ficou mais fácil.

### Correções
- Para repetir no quadro uma foto que já está nele, copie a imagem, selecione outra e aperte Ctrl+V. A foto é trocada, e a moldura e a legenda continuam as mesmas.

## 1.5.0 - 2026-12-27

Molduras que crescem junto com o que está dentro, e um Ctrl+V mais confiável.

### Melhorias
- Ao aumentar ou diminuir uma moldura, tudo o que está dentro dela muda de tamanho junto. Um único Ctrl+Z desfaz o ajuste inteiro.

### Correções
- O Ctrl+V agora cola sempre o que você copiou por último. Antes, um objeto copiado do quadro continuava sendo colado, mesmo depois de você copiar um print ou outra imagem.
- Agora dá para trocar a fonte do texto de uma linha: selecione a linha e escolha a fonte na barra.

## 1.4.0 - 2026-12-27

Escreva nas linhas, troque fotos sem perder a legenda e escolha as fontes do seu jeito.

### Novo
- Escreva nas linhas entre alfinetes: dê dois cliques na linha e digite, acima ou abaixo dela. O texto acompanha a linha quando você move as coisas.
- Escolha a fonte das legendas: selecione a imagem e troque a fonte na barra.
- Troque a foto de uma imagem sem refazer nada: selecione-a e cole a nova com Ctrl+V. A moldura e a legenda continuam as mesmas.
- Suas 5 últimas cores de letra ficam à mão, para usar de novo com um clique.

### Melhorias
- O app lembra a fonte que você escolheu e a usa nos próximos textos e legendas, mesmo depois de fechar e abrir de novo.

## 1.3.0 - 2026-12-26

Renomeie links de imagens direto no quadro.

### Novo
- Clique com o botão direito em uma imagem e escolha Alterar rótulo para mudar o nome que aparece nos links para ela, sem precisar ir até a aba Imagens.

## 1.2.1 - 2026-12-26

Correção para as atualizações do app.

### Correções
- Depois de uma atualização, o app já mostra as telas novas. Antes, ele podia continuar exibindo as da versão anterior.

## 1.2.0 - 2026-12-26

O app agora também fala inglês e tem mais fontes.

### Novo
- Use o app em português ou em inglês. Ele começa no idioma do seu computador, e você pode trocar na lista de casos ou na engrenagem do caso. O que você escreveu não muda.
- Três fontes novas para os textos do quadro: Inter, Lora e Caveat.

### Melhorias
- O topo da lista de casos ficou mais limpo: Feedback, GitHub e Apoiar agora estão no rodapé.

## 1.1.0 - 2026-12-26

Acompanhe o que muda no app e, se quiser, apoie o projeto.

### Novo
- Em Novidades, na lista de casos, você vê o que mudou em cada versão.
- Gostou do app? Pelo botão Apoiar, na lista de casos, dá para contribuir com um Pix.

## 1.0.0 - 2026-12-26

A primeira versão estável do Sherlock Notes.

### Novo
- A lista de casos também tem modo escuro.
- No desenho livre, escolha a cor, o estilo e a espessura do traço.
- No menu de um objeto, veja tudo o que está ligado a ele por alfinetes e linhas.
- Ao abrir um caso, o quadro já se ajusta para mostrar tudo o que há nele.
- A lista de casos mostra qual versão você está usando e avisa quando há uma nova.
- Envie seu feedback e visite o projeto no GitHub direto pelo app.

### Melhorias
- O quadro se move sozinho quando você arrasta um item até a borda.
- O branco do quadro no modo claro ficou mais suave para os olhos.
- Ficou mais fácil perceber quando o duplo clique está editando um texto.
- Mais espaço na janela: a barra de menu padrão foi removida.
- O modo de mesa (mestre e jogadores) saiu do app, que agora funciona apenas no seu computador.

### Segurança
- As proteções do app foram reforçadas e o Electron, a base do aplicativo, foi atualizado para a versão 45.
