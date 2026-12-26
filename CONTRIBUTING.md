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
7. Abra o pull request explicando o que muda e por quê, e preencha a lista de conferência do modelo.

A documentação é em português.

## Textos e idiomas

A interface usa [vue-i18n](https://vue-i18n.intlify.dev/), com um arquivo por idioma em `frontend/src/locales`. As chaves saem do português (`pt-BR.json`). O que faltar em um idioma aparece em inglês (`en-US.json`), que é também o idioma dos computadores sem tradução própria.

**Um texto novo:**

1. Crie uma chave em `pt-BR.json`, agrupada pela parte do app (por exemplo, `cases.import`), e a mesma chave em `en-US.json`. Nos demais idiomas ela pode ficar para depois.
2. No código, use `t("cases.import")`, de `services/i18n.ts`. Em uma constante, marque a chave com `msg("...")` e chame `t` onde ela aparece.
3. Valores entram como `{nome}`: `t("cases.exportNamed", { name })`. Para plural, separe as formas com `|` e passe o número: `t("images.count", total)`.

**Um idioma novo:** copie `en-US.json` para um arquivo com o código do idioma (por exemplo, `es-ES.json`) e traduza os valores, inclusive `languageName`. A tradução pode ser parcial. Ele aparece sozinho na lista de idiomas, é escolhido em computadores nesse idioma e vale também para as notificações.

**Erro novo no backend:** o backend responde em português. Ligue o texto a uma chave em `frontend/src/services/backend-messages.ts`.

`npm run build:frontend` falha se faltar uma chave em português ou inglês, se o código usar uma chave que não existe, se um erro do backend não tiver tradução ou se houver texto escrito direto em uma tela. O Novidades (`CHANGELOG.md`) fica em português.

Ao enviar uma contribuição, você concorda que ela seja distribuída sob a [licença do projeto](LICENSE).
