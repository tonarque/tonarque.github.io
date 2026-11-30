# Giovani Tonarque — Portfólio

**Site:** https://tonarque.github.io · **LinkedIn:** https://www.linkedin.com/in/giovani-tonarque/

Senior Software Engineer e Tech Lead .NET, com foco em sistemas transacionais de missão crítica, autorizadores ISO 8583 e APIs de alta escala em Azure, Oracle e Kubernetes.

Este repositório é o meu portfólio e também um exemplo da stack com que trabalho:

| Pasta | O que é | Stack |
|---|---|---|
| [`web/`](web) | O site publicado no GitHub Pages, com um simulador de autorização ISO 8583 que roda no navegador | React, TypeScript, Vite, Vitest |
| [`api/`](api) | API do autorizador: listener TCP ISO 8583, motor de regras e endpoints HTTP | .NET 10, C#, Minimal API, xUnit |
| [`k8s/`](k8s) | Manifests para rodar a API em Kubernetes | Kustomize, HPA, PDB, NetworkPolicy |
| [`.github/workflows/`](.github/workflows) | Deploy do site e pipeline da API | GitHub Actions, Docker, Trivy, GHCR |

## Contexto: a modernização que inspirou o projeto

Na ePharma, fiz parte do time que modernizou os sistemas de autorização de PBM:

```mermaid
flowchart LR
  subgraph Antes
    PDV1[PDVs] --> LB[Load balancer + NetPlug<br/>apontamento de portas]
    LB --> SRV[Aplicação servidor]
    SRV <--> CLI[Aplicação client<br/>de autorização]
    GT[Gestor de terminais]
  end
  subgraph Depois
    PDV2[PDVs] --> K8S[Autorizadores .NET 8<br/>em Kubernetes]
    K8S --> CE[Motor de regras<br/>Code Effects]
    K8S -.-> OBS[Datadog + Grafana]
    CI[Pipelines CI/CD] -.-> K8S
  end
```

O código deste repositório é uma versão própria e simplificada dessas ideias, escrita do zero, com dados fictícios e sem nenhum código ou dado da empresa.

## Como a autorização funciona

```mermaid
sequenceDiagram
  participant PDV
  participant Listener as Listener TCP (porta 8583)
  participant Service as AuthorizationService
  participant Catalog as ICatalogRepository
  PDV->>Listener: 0100 (cabeçalho de 2 bytes + ISO 8583 ASCII)
  Listener->>Service: AuthorizationRequest
  par consultas em paralelo
    Service->>Catalog: cartão
    Service->>Catalog: produto
  end
  Service->>Service: regras em ordem (14, 62, 57, 61, 13)
  Service-->>Listener: AuthorizationResult
  Listener-->>PDV: 0110 com DE39, DE38 e DE54 (subsídio)
```

As mesmas regras e o mesmo codec existem em TypeScript (`web/src/lib`) e em C# (`api/src/Authorizer.Api`). Os testes dos dois lados usam os mesmos casos, inclusive o código de autorização esperado.

## Rodando localmente

**Site**

```bash
cd web
npm install
npm run dev      # http://localhost:5173
npm test         # Vitest
```

**API**

```bash
cd api
dotnet test
dotnet run --project src/Authorizer.Api   # HTTP em :8080 (ou a porta exibida), ISO 8583 em :8583
```

Exemplos de chamadas em [`api/requests.http`](api/requests.http).

**Docker**

```bash
docker build -t authorizer-api api
docker run --rm -p 8080:8080 -p 8583:8583 authorizer-api
```

**Kubernetes (kind)**

```bash
kind create cluster
docker build -t ghcr.io/tonarque/authorizer-api:latest api
kind load docker-image ghcr.io/tonarque/authorizer-api:latest
kubectl apply -k k8s
kubectl -n authorizer port-forward svc/authorizer-api 8080:80
```

## Pipelines

- **Site:** a cada push em `web/`, roda testes, type-check e build, e publica no GitHub Pages.
- **API:** build e testes .NET, validação dos manifests com kubeconform, build da imagem, varredura com Trivy (bloqueia CVEs críticas com correção disponível) e publicação no GitHub Container Registry.

## Contato

[LinkedIn](https://www.linkedin.com/in/giovani-tonarque/)
