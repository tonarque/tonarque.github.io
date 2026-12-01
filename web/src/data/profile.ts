export const LINKEDIN = 'https://www.linkedin.com/in/giovani-tonarque/';
export const REPO = 'https://github.com/tonarque/tonarque.github.io';

export const profile = {
  name: 'Giovani Tonarque',
  role: 'Senior Software Engineer · Tech Lead .NET',
  pitch:
    'Construo e modernizo sistemas transacionais de missão crítica: autorizadores ISO 8583, APIs de alta escala e plataformas em Azure, Oracle e Kubernetes que processam milhões de transações por mês.',
  status: 'Aberto a oportunidades · remoto ou híbrido · Piracicaba, SP',
  facts: [
    { value: '8+ anos', label: 'desenvolvendo sistemas corporativos' },
    { value: 'Milhões', label: 'de transações por mês nos autorizadores' },
    { value: '4 anos', label: 'na ePharma, setor de PBM' },
  ],
  receipt: [
    ['MTI', '0110'],
    ['PORTADOR', 'G. TONARQUE'],
    ['FUNÇÃO', 'SR SOFTWARE ENG.'],
    ['STACK', '.NET/AZURE/K8S'],
    ['EXPERIÊNCIA', '8+ ANOS'],
    ['MODALIDADE', 'REMOTO/HÍBRIDO'],
    ['DE39', '00'],
  ] as const,
} as const;

export const modernization = {
  summary:
    'Fiz parte do time que levou os sistemas de autorização de aplicações legadas em VMs para aplicações .NET em Kubernetes, com motor de regras, pipelines de entrega e observabilidade de ponta a ponta.',
  before: [
    'VMs atrás de um load balancer, com redirecionamento de portas para a aplicação servidor.',
    'Uma aplicação servidor recebendo as conexões e repassando para uma aplicação client responsável pela autorização.',
    'Gestor de terminais separado para validar e parametrizar as lojas de farmácia.',
  ],
  after: [
    'Autorizadores reescritos em .NET moderno, com processamento assíncrono e paralelo.',
    'Regras de negócio no motor Code Effects, fora do código compilado.',
    'Cache distribuído com Redis para as consultas mais frequentes.',
    'Infraestrutura em Kubernetes, com deploy por pipelines de CI/CD.',
    'Observabilidade com Datadog e Grafana para enxergar gargalos e incidentes em produção.',
  ],
};

export interface Station {
  name: string;
  short: string;
  what: string;
  mine: string;
  tech: string[];
}

export const stations: Station[] = [
  {
    name: 'Farmácia / PDV', short: 'Pedido do benefício',
    what: 'A farmácia envia o pedido de autorização do programa de benefício em mensagem ISO 8583: cartão, medicamento, quantidade e preço.',
    mine: 'Integrações baseadas em ISO 8583 com redes e sistemas de terceiros, garantindo que cada campo chegue completo e validado.',
    tech: ['ISO 8583', 'Integrações'],
  },
  {
    name: 'Gateway de sockets', short: 'Conexões TCP',
    what: 'Conexões persistentes recebem a mensagem, leem MTI e bitmap e decodificam os campos antes de entregar ao autorizador.',
    mine: 'Comunicação via sockets e processamento transacional de alta performance, preparado para picos de volume.',
    tech: ['Sockets TCP', 'C#', '.NET'],
  },
  {
    name: 'Autorizador', short: 'Orquestração',
    what: 'Valida portador e programa e orquestra as consultas necessárias para decidir a transação dentro do tempo de resposta.',
    mine: 'Fiz parte da migração dos executáveis em VMs para .NET em Kubernetes, com paralelismo, concorrência e async/await nos fluxos críticos.',
    tech: ['C#', '.NET', 'Async/Await', 'Kubernetes', 'Docker'],
  },
  {
    name: 'Motor de regras', short: 'Decisão',
    what: 'Elegibilidade, preço, subsídio e limites do programa são decididos por regras configuráveis, sem novo deploy a cada mudança.',
    mine: 'Evolução do motor de regras com Code Effects, mantendo as regras legíveis para o negócio e rápidas na execução.',
    tech: ['Code Effects', 'Clean Architecture'],
  },
  {
    name: 'Dados', short: 'Alta volumetria',
    what: 'Consultas e gravações sobre bases grandes, com tempo previsível mesmo nos horários de pico das farmácias.',
    mine: 'Otimização de consultas Oracle para alta volumetria, com Dapper e Entity Framework conforme o caso, e cache distribuído com Redis.',
    tech: ['Oracle', 'Redis', 'PL/SQL', 'Dapper', 'Entity Framework'],
  },
  {
    name: 'Resposta', short: 'Código 00 + telemetria',
    what: 'A resposta volta ao PDV (código 00 significa aprovado) e cada etapa gera métricas e traces.',
    mine: 'Observabilidade com Datadog e Grafana para encontrar gargalos, analisar performance e diagnosticar incidentes em produção.',
    tech: ['Datadog', 'Grafana', 'Troubleshooting'],
  },
];

export type IconName = 'tx' | 'perf' | 'k8s' | 'sec' | 'arq' | 'leg';

export const areas: { icon: IconName; title: string; text: string; tech: string[] }[] = [
  { icon: 'tx', title: 'Sistemas transacionais', text: 'Autorizadores com ISO 8583, sockets e processamento de alta performance para milhões de transações por mês.', tech: ['ISO 8583', 'Sockets'] },
  { icon: 'perf', title: 'Performance e concorrência', text: 'Fluxos críticos com async/await, paralelismo, cache e tuning de consultas: respostas mais rápidas com menos recursos.', tech: ['Paralelismo', 'Redis', 'Oracle tuning'] },
  { icon: 'k8s', title: 'Kubernetes e observabilidade', text: 'Autorizadores em containers, com métricas, traces e dashboards para achar gargalos antes do cliente.', tech: ['Kubernetes', 'Datadog', 'Grafana'] },
  { icon: 'sec', title: 'Segurança e DevSecOps', text: 'Identidade com Entra ID, segredos no Key Vault, APIs no APIM e varredura de CVEs com Trivy no CI/CD.', tech: ['Entra ID', 'Trivy'] },
  { icon: 'arq', title: 'Arquitetura e liderança', text: 'Microsserviços, APIs REST e Clean Architecture, conduzindo o time nas decisões de evolução da plataforma.', tech: ['Clean Architecture', 'Tech Lead'] },
  { icon: 'leg', title: 'Modernização de legado', text: 'Sistemas em Delphi e VB6 levados para .NET, além de ERP, NF-e, NFS-e, CT-e e integrações com marketplaces.', tech: ['Delphi', 'VB6', 'NF-e'] },
];

export type Track = 'edu' | 'wis' | 'eph';

export const timeline: { title: string; when: string; from: number; to: number; track: Track }[] = [
  { title: 'Formação · UNIMEP', when: 'Bacharelado · 2017 – 2021', from: 2017, to: 2021.9, track: 'edu' },
  { title: 'Suporte Técnico · Wisetec', when: 'fev – out 2018', from: 2018.08, to: 2018.8, track: 'wis' },
  { title: 'Full Stack · Wisetec', when: 'jun 2019 – nov 2022', from: 2019.42, to: 2022.88, track: 'wis' },
  { title: 'Full Stack · ePharma', when: 'nov 2022 – nov 2026 · atuação como Tech Lead', from: 2022.88, to: 2026.9, track: 'eph' },
];

export interface Job {
  title: string;
  company: string;
  when: string;
  groups?: { title: string; items: string[] }[];
  items?: string[];
}

export const jobs: Job[] = [
  {
    title: 'Desenvolvedor Full Stack, com atuação como Tech Lead dos autorizadores', company: 'ePharma — PBM phygital · São Paulo', when: 'nov 2022 – nov 2026',
    groups: [
      {
        title: 'Arquitetura e performance',
        items: [
          'Parte do time que modernizou os autorizadores: de VMs com load balancer e aplicações cliente-servidor legadas para .NET em Kubernetes.',
          'Iniciativas de evolução da arquitetura com foco em tempo de resposta, escalabilidade e resiliência.',
          'Integrações ISO 8583 via sockets e processamento transacional de alta performance.',
          'Paralelismo, concorrência e chamadas assíncronas em fluxos críticos, reduzindo tempo de processamento e uso de recursos.',
          'Evolução do motor de regras com Code Effects.',
        ],
      },
      {
        title: 'Plataforma e observabilidade',
        items: [
          'Infraestrutura dos autorizadores em Kubernetes, com pipelines de CI/CD, implantação e monitoramento.',
          'Observabilidade com Datadog e Grafana para encontrar gargalos e analisar performance.',
          'Investigação e resolução de incidentes em produção.',
        ],
      },
      {
        title: 'Segurança, cloud e dados',
        items: [
          'Autenticação e autorização com Microsoft Entra ID; segredos no Key Vault; APIs no APIM.',
          'DevSecOps com Trivy nas pipelines de CI/CD e tratamento de CVEs.',
          'Otimização de consultas Oracle em alta volumetria e integração de legados com plataformas em Azure.',
          'Cache distribuído com Redis nos autorizadores.',
        ],
      },
    ],
  },
  {
    title: 'Desenvolvedor Full Stack', company: 'Wisetec Serviços em TI · Piracicaba', when: 'jun 2019 – nov 2022',
    items: [
      'Desenvolvimento e evolução de ERP e aplicações cliente-servidor.',
      'Documentos fiscais eletrônicos: NF-e, NFS-e e CT-e.',
      'Integrações com marketplaces e plataformas de terceiros.',
      'Modernização de legados em Delphi e VB6, com ASP.NET MVC, MySQL, SQL Server e Firebird.',
    ],
  },
  {
    title: 'Suporte Técnico', company: 'Wisetec Serviços em TI · Piracicaba', when: 'fev – out 2018',
    items: [
      'Atendimento aos clientes dos sistemas da empresa.',
      'Contato direto com as dores reais dos usuários: a base de conhecimento de negócio que levei para o desenvolvimento.',
    ],
  },
];

export const coreSkills = new Set(['C#', '.NET', 'React', 'TypeScript', 'Azure', 'Oracle', 'Kubernetes', 'ISO 8583']);

export const skills: { title: string; items: string[] }[] = [
  { title: 'Back-end', items: ['C#', '.NET', 'ASP.NET Core', 'Web API', 'MVC', 'ISO 8583', 'REST / SOAP', 'OAuth2 / JWT', 'OpenAPI / Swagger', 'Versionamento de APIs', 'Dapper', 'Entity Framework', 'Code Effects'] },
  { title: 'Cloud e DevOps', items: ['Azure', 'Entra ID', 'Key Vault', 'API Management', 'Kubernetes', 'Docker', 'Azure DevOps', 'CI/CD', 'Trivy', 'n8n', 'Git'] },
  { title: 'Dados e operação', items: ['Oracle', 'Redis', 'PL/SQL', 'SQL Server', 'MySQL', 'Firebird', 'Datadog', 'Grafana', 'Performance tuning', 'Troubleshooting'] },
  { title: 'Front-end e legado', items: ['React', 'TypeScript', 'React Query', 'Material UI', 'JavaScript', 'HTML5', 'CSS3', 'Delphi', 'VB6'] },
];

export const education = [
  { kind: 'Graduação', title: 'Bacharelado em Tecnologia de Sistemas de Computação', detail: 'Universidade Metodista de Piracicaba · 2017 – 2021' },
  { kind: 'Certificação', title: 'Docker: criando e gerenciando containers', detail: 'Alura · jun 2023' },
  { kind: 'Idiomas', title: 'Português nativo · Inglês básico', detail: 'Leitura de documentação técnica; conversação e reuniões ainda em desenvolvimento' },
];

export const buildParts: { title: string; path: string; stack: string[]; items: string[] }[] = [
  {
    title: 'Front-end', path: 'web/',
    stack: ['React', 'TypeScript', 'Vite', 'Vitest'],
    items: [
      'Componentes tipados, dados do perfil separados da interface.',
      'Codec ISO 8583, simulador de autorização e editor de regras em TypeScript, com testes unitários.',
      'Regras como dados (JSON) avaliadas por um interpretador seguro, sem execução de código.',
      'Build e deploy automáticos no GitHub Pages via GitHub Actions.',
    ],
  },
  {
    title: 'API do autorizador', path: 'api/',
    stack: ['.NET 10', 'C#', 'Minimal API', 'Asp.Versioning', 'OpenAPI', 'JWT', 'xUnit'],
    items: [
      'Listener TCP assíncrono que recebe mensagens ISO 8583 com cabeçalho de tamanho.',
      'Motor de regras plugável via injeção de dependência e consultas em paralelo.',
      'OAuth2 client credentials com JWT de 15 minutos, escopo por endpoint e rate limiting na emissão de tokens.',
      'Versionamento por URL (v1 descontinuada, v2 atual), com um documento OpenAPI por versão no Swagger UI.',
    ],
  },
  {
    title: 'Plataforma', path: 'k8s/ · .github/',
    stack: ['Docker', 'Kubernetes', 'GitHub Actions', 'Trivy'],
    items: [
      'Imagem chiseled sem shell, rodando como usuário não root.',
      'Deployment com probes, HPA, PodDisruptionBudget e securityContext restrito.',
      'Pipeline com build, testes, varredura de CVEs e publicação no GHCR.',
    ],
  },
];

export type Access = 'public' | 'scope' | 'dev' | 'network';

/** Contrato da API do autorizador, como documentado no OpenAPI. */
export const apiEndpoints: { method: string; path: string; access: Access; rule: string; what: string }[] = [
  { method: 'POST', path: '/api/auth/token', access: 'public', rule: 'Público, com rate limit', what: 'Troca client_id e client_secret por um JWT (OAuth2 client credentials)' },
  { method: 'POST', path: '/api/v2/authorizations', access: 'scope', rule: 'authorizations:write', what: 'Autoriza a compra, com valores em reais e as mensagens 0100 e 0110' },
  { method: 'POST', path: '/api/v2/iso8583/decode', access: 'scope', rule: 'iso8583:decode', what: 'Decodifica uma mensagem ISO 8583 crua em campos' },
  { method: 'GET', path: '/api/v2/catalog', access: 'scope', rule: 'catalog:read', what: 'Lista programas e produtos fictícios' },
  { method: 'GET', path: '/health/live · /health/ready', access: 'public', rule: 'Público', what: 'Probes de liveness e readiness do Kubernetes' },
  { method: 'GET', path: '/', access: 'dev', rule: 'Só em desenvolvimento', what: 'Swagger UI na página inicial, com seletor de versão e o botão Authorize' },
  { method: 'TCP', path: ':8583', access: 'network', rule: 'Rede privada', what: 'Mensagens ISO 8583 dos PDVs, protegidas por NetworkPolicy' },
];

export const apiVersions: { version: string; status: string; state: 'deprecated' | 'current'; detail: string; example: string }[] = [
  {
    version: 'v1', status: 'Descontinuada', state: 'deprecated',
    detail: 'Valores em centavos. Continua respondendo até 30/06/2027, com os cabeçalhos Deprecation e Sunset em cada resposta.',
    example: '"amountCents": 5780',
  },
  {
    version: 'v2', status: 'Atual', state: 'current',
    detail: 'Valores em reais com moeda explícita e as mensagens ISO 8583 agrupadas na resposta.',
    example: '"amount": 57.80',
  },
];

export const versioningPractices = [
  'Versão no caminho da URL (/api/v1, /api/v2): explícita para o cliente e simples de rotear no gateway.',
  'Cabeçalhos api-supported-versions e api-deprecated-versions em toda resposta.',
  'Deprecation e Sunset (RFC 9745 e RFC 8594) avisam a data de desligamento e apontam a política.',
  'Um documento OpenAPI por versão, com seletor no Swagger UI.',
  'Endpoint de token neutro em relação à versão: o mesmo login serve a v1 e a v2.',
];
