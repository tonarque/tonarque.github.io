using System.Text.Json.Serialization;
using Authorizer.Api.Authorization;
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

// Transporte ISO 8583 sobre TCP.
builder.Services.Configure<IsoListenerOptions>(builder.Configuration.GetSection(IsoListenerOptions.Section));
builder.Services.AddSingleton<ListenerState>();
builder.Services.AddSingleton<IsoConnectionHandler>();
builder.Services.AddHostedService<TcpAuthorizationListener>();

builder.Services.AddHealthChecks()
    .AddCheck<ListenerHealthCheck>("iso-listener", tags: ["ready"]);

var allowedOrigins = builder.Configuration.GetSection("Cors:Origins").Get<string[]>() ?? [];
builder.Services.AddCors(o => o.AddDefaultPolicy(p => p.WithOrigins(allowedOrigins).AllowAnyHeader().WithMethods("GET", "POST")));

var app = builder.Build();

app.UseExceptionHandler();
app.UseCors();

app.MapHealthChecks("/health/live", new HealthCheckOptions { Predicate = _ => false });
app.MapHealthChecks("/health/ready", new HealthCheckOptions { Predicate = c => c.Tags.Contains("ready") });
app.MapAuthorizationEndpoints();
app.MapGet("/", () => Results.Redirect("/api/catalog")).ExcludeFromDescription();

await app.RunAsync();

/// <summary>Exposto para testes de integração.</summary>
public partial class Program;
