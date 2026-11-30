# Giovani Tonarque — Portfólio

**Site:** https://tonarque.github.io · **LinkedIn:** https://www.linkedin.com/in/giovani-tonarque/

Senior Software Engineer e Tech Lead .NET, com foco em sistemas transacionais de missão crítica, autorizadores ISO 8583 e APIs de alta escala em Azure, Oracle e Kubernetes.

Este repositório é o meu portfólio e também um exemplo da stack com que trabalho:

| Pasta | O que é | Stack |
|---|---|---|
| [`web/`](web) | O site publicado no GitHub Pages, com um simulador de autorização ISO 8583 e um editor de regras de negócio que rodam no navegador | React, TypeScript, Vite, Vitest |
| [`api/`](api) | API do autorizador: listener TCP ISO 8583, motor de regras, endpoints HTTP versionados com OAuth2/JWT e Swagger | .NET 10, C#, Minimal API, Asp.Versioning, OpenAPI, xUnit |
| [`k8s/`](k8s) | Manifests para rodar a API em Kubernetes | Kustomize, HPA, PDB, NetworkPolicy |
| [`.github/workflows/`](.github/workflows) | Deploy do site e pipeline da API | GitHub Actions, Docker, Trivy, GHCR |

## Contexto: a modernização que inspirou o projeto

Na ePharma, fiz parte do time que modernizou os sistemas de autorização de PBM:

```mermaid
flowchart LR
  subgraph Antes
    PDV1[PDVs] --> LB[Load balancer +<br/>redirecionamento de portas]
    LB --> SRV[Aplicação servidor]
    SRV <--> CLI[Aplicação client<br/>de autorização]
    GT[Gestor de terminais]
  end
  subgraph Depois
    PDV2[PDVs] --> K8S[Autorizadores .NET<br/>em Kubernetes]
    K8S --> CE[Motor de regras<br/>Code Effects]
    K8S --> RD[Redis<br/>cache distribuído]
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

No site, as regras são **dados** (JSON) editáveis num editor visual em linguagem natural: campo, operador, valor e código de recusa vêm de listas fechadas, e o interpretador (`web/src/lib/rules.ts`) ignora qualquer regra fora delas. Nada é executado como código.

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
dotnet run --project src/Authorizer.Api   # Swagger na página inicial (http://localhost:8080), ISO 8583 em :8583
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
kubectl apply -f k8s/namespace.yaml
kubectl -n authorizer create secret generic authorizer-auth --from-literal=Auth__SigningKey="$(openssl rand -base64 64)"
kubectl apply -k k8s
kubectl -n authorizer port-forward svc/authorizer-api 8080:80
```

## Autenticação e Swagger

A API segue o fluxo **OAuth2 client credentials** (RFC 6749 §4.4), pensado para integração entre sistemas, como um PDV chamando o autorizador:

1. O cliente envia `grant_type=client_credentials` com `client_id` e `client_secret` (no corpo ou em `Authorization: Basic`) para `POST /api/auth/token`.
2. Recebe um **JWT de 15 minutos** (`typ: at+jwt`, RFC 9068) com os escopos permitidos a ele.
3. Chama os endpoints com `Authorization: Bearer <token>`. Cada rota exige só o escopo de que precisa:

| Rota | Escopo |
|---|---|
| `POST /api/v{n}/authorizations` | `authorizations:write` |
| `POST /api/v{n}/iso8583/decode` | `iso8583:decode` |
| `GET /api/v{n}/catalog` | `catalog:read` |
| `POST /api/auth/token`, `/health/*` | público |

Boas práticas aplicadas:

- **Seguro por padrão:** política de fallback exige autenticação em qualquer rota nova; o que é público é marcado explicitamente.
- **Validação estrita do token:** emissor, audiência, expiração, assinatura, algoritmo (`HS256`) e tipo fixos, com tolerância de relógio de 30 s.
- **Segredos fora do código:** a chave de assinatura e os clientes vêm de configuração (Secret no Kubernetes). Os client secrets são guardados só como hash SHA-256 e comparados em tempo constante, sem revelar se o cliente existe.
- **Fail fast:** a configuração é validada na subida; fora de desenvolvimento, a API não sobe sem chave de assinatura.
- **Rate limiting** no endpoint de token e respostas com `Cache-Control: no-store`.
- **Swagger UI só em desenvolvimento** (ou com `OpenApi__Enabled=true`), com o botão **Authorize** já configurado para o fluxo client credentials.

**Em desenvolvimento**, rode a API: o Swagger UI é a página inicial (http://localhost:8080). Clientes de teste (definidos em `appsettings.Development.json`):

| client_id | client_secret | Escopos |
|---|---|---|
| `pdv-demo` | `pdv-demo-secret` | todos |
| `catalog-reader` | `catalog-reader-secret` | `catalog:read` |

Sem `Auth:SigningKey` configurada, o ambiente de desenvolvimento gera uma chave temporária a cada execução.

**Em produção**, gere a chave e o hash do secret de cada cliente e guarde no Secret `authorizer-auth` (modelo em [`k8s/secret.example.yaml`](k8s/secret.example.yaml)):

```powershell
# Chave de assinatura (64 bytes em Base64)
[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(64))

# Secret de um cliente e o hash SHA-256 que vai para a configuração
$secret = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes($secret)))
```

## Versionamento da API

A API é versionada pelo caminho da URL com [Asp.Versioning](https://github.com/dotnet/aspnet-api-versioning). Mudanças incompatíveis viram uma nova versão; a anterior segue respondendo até a data de desligamento.

| Versão | Situação | Diferença |
|---|---|---|
| `v1` | Descontinuada em 30/11/2026, desligamento em 30/06/2027 | Valores em centavos (`amountCents`) |
| `v2` | Atual | Valores em reais com moeda (`amount`, `amounts.currency`) e mensagens ISO 8583 agrupadas |

- Toda resposta traz `api-supported-versions` e `api-deprecated-versions`.
- Chamadas à v1 recebem os cabeçalhos `Deprecation` (RFC 9745) e `Sunset` (RFC 8594), com `Link` para esta política.
- O Swagger UI tem um documento OpenAPI por versão, com seletor no topo; a v1 aparece marcada como descontinuada.
- O endpoint de token (`/api/auth/token`) é neutro em relação à versão.

## Pipelines

- **Site:** a cada push em `web/`, roda testes, type-check e build, e publica no GitHub Pages.
- **API:** build e testes .NET, validação dos manifests com kubeconform, build da imagem, varredura com Trivy (bloqueia CVEs críticas com correção disponível) e publicação no GitHub Container Registry.

## Contato

[LinkedIn](https://www.linkedin.com/in/giovani-tonarque/)
