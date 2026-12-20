# Arquitetura geral

sherlock-notes é um monólito executado em um único processo FastAPI no computador do mestre.

```text
Browser -> FastAPI HTTP / WebSocket -> SQLite
                                  -> sistema de arquivos
FastAPI -> frontend compilado
```

## Decisões da Fase 1

- FastAPI para HTTP e futura comunicação WebSocket.
- SQLite local como fonte persistente.
- Frontend TypeScript sem framework pesado.
- Vite para compilação.
- Frontend estático servido pelo backend.
- Dados persistentes em `data/database` e arquivos em `data/uploads`.
