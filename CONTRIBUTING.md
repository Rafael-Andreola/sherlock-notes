# Como contribuir

Obrigado pelo interesse no Sherlock Notes.

## Bugs e ideias

Abra uma [issue](https://github.com/Rafael-Andreola/sherlock-notes/issues/new/choose) pelo modelo de bug ou de funcionalidade. Não anexe casos ou prints com informações pessoais.

## Código

1. Para mudanças grandes, abra uma issue antes, para combinar o caminho.
2. Faça um fork e crie uma branch a partir da `main`.
3. Prepare o ambiente como descrito no [README](README.md#desenvolvimento).
4. Rode os testes (`python -m pytest backend/tests`, com o ambiente virtual ativo) e `npm run build:frontend`.
5. Escreva commits no padrão [Conventional Commits](https://www.conventionalcommits.org/pt-br/) (`feat:`, `fix:`, `docs:`...), em inglês, como no histórico.
6. Se a mudança é percebida por quem usa o app, anote-a no [CHANGELOG.md](CHANGELOG.md), seguindo as [regras de versão](CLAUDE.md#versões-e-changelog).
7. Abra o pull request explicando o que muda e por quê.

Os textos da interface e a documentação são em português.

Ao enviar uma contribuição, você concorda que ela seja distribuída sob a [licença do projeto](LICENSE).
