# Arquitetura geral

sherlock-notes é um app desktop local: o Electron inicia um monólito FastAPI no computador do usuário. A visão completa está na [especificação](../../investigation_app_especificacao.md).

```text
Electron -> FastAPI HTTP (127.0.0.1) -> SQLite
                                     -> sistema de arquivos
FastAPI -> frontend compilado
```

A entrada sem senha depende de um token que o Electron gera a cada início. Veja [Modo solo](../features/solo-mode/README.md).

## Decisões da Fase 1

- FastAPI para HTTP.
- SQLite local como fonte persistente.
- Frontend TypeScript com Vue 3.
- Vite para compilação.
- Frontend estático servido pelo backend.
- Dados persistentes em `data/database` e arquivos em `data/uploads`.
