using System.Globalization;
using System.Text.Json.Serialization;
using Asp.Versioning;
using Authorizer.Api.Auth;
using Authorizer.Api.Authorization;
using Authorizer.Api.Docs;
using Authorizer.Api.Domain;
using Authorizer.Api.Endpoints;
using Authorizer.Api.Rules;
using Authorizer.Api.Transport;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddProblemDetails();
builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.Converters.Add(new JsonStringEnumConverter()));
builder.Services.AddSingleton(TimeProvider.System);

// Domínio: cadastros, regras (avaliadas por Order) e serviço de autorização.
builder.Services.AddSingleton<ICatalogRepository, InMemoryCatalogRepository>();
builder.Services.AddSingleton<IAuthorizationRule, CardRegisteredRule>();
builder.Services.AddSingleton<IAuthorizationRule, CardActiveRule>();
builder.Services.AddSingleton<IAuthorizationRule, ProductCoveredRule>();
builder.Services.AddSingleton<IAuthorizationRule, MonthlyLimitRule>();
builder.Services.AddSingleton<IAuthorizationRule, AmountMatchesPriceRule>();
builder.Services.AddSingleton<AuthorizationService>();
builder.Services.AddSingleton<StanGenerator>();

// Transporte ISO 8583 sobre TCP. A segurança desse canal é de rede (VPN/mTLS/NetworkPolicy), não de token.
builder.Services.Configure<IsoListenerOptions>(builder.Configuration.GetSection(IsoListenerOptions.Section));
builder.Services.AddSingleton<ListenerState>();
builder.Services.AddSingleton<IsoConnectionHandler>();
builder.Services.AddHostedService<TcpAuthorizationListener>();

// Autenticação OAuth2 client credentials com JWT, autorização por escopo e rate limiting do endpoint de token.
builder.Services.AddTokenAuthentication(builder.Configuration);

// Versionamento pelo caminho (/api/v1, /api/v2), com os cabeçalhos api-supported-versions e api-deprecated-versions.
// A v1 é descontinuada com data de Sunset: os clientes recebem Deprecation e Sunset (RFC 9745 e RFC 8594) em cada resposta.
var policyLink = new Uri("https://github.com/tonarque/tonarque.github.io#versionamento-da-api");
builder.Services.AddApiVersioning(o =>
    {
        o.DefaultApiVersion = AuthorizationEndpoints.V2;
        o.ApiVersionReader = new UrlSegmentApiVersionReader();
        o.ReportApiVersions = true;
        o.Policies.Deprecate(AuthorizationEndpoints.V1)
            .Effective(new DateTimeOffset(2026, 11, 30, 0, 0, 0, TimeSpan.Zero))
            .Link(policyLink).Title("Política de versionamento").Type("text/html");
        o.Policies.Sunset(AuthorizationEndpoints.V1)
            .Effective(new DateTimeOffset(2027, 6, 30, 0, 0, 0, TimeSpan.Zero))
            .Link(policyLink).Title("Política de versionamento").Type("text/html");
    })
    .AddApiExplorer(o =>
    {
        o.GroupNameFormat = "'v'VVV";
        o.SubstituteApiVersionInUrl = true;
    })
    .AddOpenApi(o =>
    {
        // Um documento OpenAPI por versão, cada um com o esquema OAuth2 e os escopos por operação.
        o.Document.AddDocumentTransformer<OAuth2DocumentTransformer>();
        o.Document.AddOperationTransformer<ScopeRequirementTransformer>();
        o.DocumentDescription.DeprecationNotice = p => p.Date is { } date
            ? string.Create(CultureInfo.InvariantCulture, $"Versão descontinuada em {date:dd/MM/yyyy}. Migre para a versão mais recente.")
            : "Versão descontinuada.";
        o.DocumentDescription.SunsetNotice = p => p.Date is { } date
            ? string.Create(CultureInfo.InvariantCulture, $"Ela deixa de responder em {date:dd/MM/yyyy}.")
            : null;
    });

builder.Services.AddHealthChecks()
    .AddCheck<ListenerHealthCheck>("iso-listener", tags: ["ready"]);

var allowedOrigins = builder.Configuration.GetSection("Cors:Origins").Get<string[]>() ?? [];
builder.Services.AddCors(o => o.AddDefaultPolicy(p => p
    .WithOrigins(allowedOrigins)
    .AllowAnyHeader()
    .WithMethods("GET", "POST")
    .WithExposedHeaders("api-supported-versions", "api-deprecated-versions", "Deprecation", "Sunset", "Link")));

var app = builder.Build();

// Documentação (OpenAPI + Swagger UI) só em desenvolvimento ou com OpenApi:Enabled=true.
var exposeDocs = app.Environment.IsDevelopment() || app.Configuration.GetValue<bool>("OpenApi:Enabled");

// Os endpoints são mapeados antes do pipeline para que o Swagger UI descubra as versões existentes.
app.MapHealthChecks("/health/live", new HealthCheckOptions { Predicate = _ => false }).AllowAnonymous();
app.MapHealthChecks("/health/ready", new HealthCheckOptions { Predicate = c => c.Tags.Contains("ready") }).AllowAnonymous();
app.MapTokenEndpoint();
app.MapAuthorizationEndpoints();

app.UseExceptionHandler();

if (exposeDocs)
{
    app.MapOpenApi().WithDocumentPerVersion().AllowAnonymous();

    // Swagger UI na página inicial, antes da autorização: a interface é pública; as chamadas que ela faz exigem token.
    var versions = app.DescribeApiVersions();
    app.UseSwaggerUI(o =>
    {
        o.RoutePrefix = string.Empty;
        o.DocumentTitle = "Authorizer API";
        foreach (var version in versions.OrderByDescending(v => v.ApiVersion))
        {
            var label = version.GroupName + (version.IsDeprecated ? " (descontinuada)" : " (atual)");
            o.SwaggerEndpoint("/openapi/" + version.GroupName + ".json", label);
        }

        o.EnablePersistAuthorization();
        o.DisplayRequestDuration();
        if (app.Environment.IsDevelopment())
        {
            o.OAuthClientId("pdv-demo");
        }
    });
}
else
{
    app.MapGet("/", () => Results.Redirect("/health/live")).ExcludeFromDescription().AllowAnonymous();
}

app.UseCors();
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();

await app.RunAsync();

/// <summary>Exposto para testes de integração.</summary>
public partial class Program;
