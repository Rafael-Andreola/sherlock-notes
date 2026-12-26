# Sherlock Notes

## Versões e changelog

- Toda versão nova do app sobe o número em `package.json`, no formato `major.minor.patch`: **major** quando algo deixa de ser compatível (por exemplo, casos ou backups antigos não abrem, ou uma funcionalidade sai), **minor** para funcionalidades novas, **patch** para correções. Use `npm version <número> --no-git-tag-version`, que atualiza também o `package-lock.json`.
- Toda release tem sua seção no `CHANGELOG.md` (`## 1.2.0 - AAAA-MM-DD`, com os grupos `### Novo`, `### Melhorias`, `### Correções` ou `### Segurança`), em português e escrita para quem usa o app. O app mostra esse arquivo em **Novidades** e a release do GitHub leva a seção da versão.
- Ao fazer uma mudança que o usuário percebe, anote-a já na seção da próxima versão. Se ela ainda não existe, crie-a e suba a versão no mesmo commit; se a mudança pedir um número maior que o da seção aberta, renumere. Uma versão está aberta enquanto não houver a tag `v<número>` dela.
- Seção de versão já publicada (com tag) não muda, a não ser para corrigir um erro no texto.
- No dia da release, acerte a data da seção antes de criar a tag. A tag é `v` seguido da versão do `package.json`.
