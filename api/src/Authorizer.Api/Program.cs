using System.Text.Json.Serialization;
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

// Documento OpenAPI nativo do ASP.NET Core; exposto (com Swagger UI) só em desenvolvimento ou se OpenApi:Enabled=true.
var exposeDocs = builder.Environment.IsDevelopment() || builder.Configuration.GetValue<bool>("OpenApi:Enabled");
builder.Services.AddOpenApi(o =>
{
    o.AddDocumentTransformer<OAuth2DocumentTransformer>();
    o.AddOperationTransformer<ScopeRequirementTransformer>();
});

builder.Services.AddHealthChecks()
    .AddCheck<ListenerHealthCheck>("iso-listener", tags: ["ready"]);

var allowedOrigins = builder.Configuration.GetSection("Cors:Origins").Get<string[]>() ?? [];
builder.Services.AddCors(o => o.AddDefaultPolicy(p => p.WithOrigins(allowedOrigins).AllowAnyHeader().WithMethods("GET", "POST")));

var app = builder.Build();

app.UseExceptionHandler();

if (exposeDocs)
{
    // Antes da autorização: a interface do Swagger é estática e pública; as chamadas que ela faz exigem token.
    app.UseSwaggerUI(o =>
    {
        o.SwaggerEndpoint("/openapi/v1.json", "Authorizer API v1");
        o.DocumentTitle = "Authorizer API";
        o.EnablePersistAuthorization();
        if (app.Environment.IsDevelopment())
        {
            o.OAuthClientId("pdv-demo");
        }
    });
}

app.UseCors();
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();

app.MapHealthChecks("/health/live", new HealthCheckOptions { Predicate = _ => false }).AllowAnonymous();
app.MapHealthChecks("/health/ready", new HealthCheckOptions { Predicate = c => c.Tags.Contains("ready") }).AllowAnonymous();
app.MapTokenEndpoint();
app.MapAuthorizationEndpoints();

if (exposeDocs)
{
    app.MapOpenApi().AllowAnonymous();
}

app.MapGet("/", () => Results.Redirect(exposeDocs ? "/swagger" : "/health/live")).ExcludeFromDescription().AllowAnonymous();

await app.RunAsync();

/// <summary>Exposto para testes de integração.</summary>
public partial class Program;
