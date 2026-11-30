using Authorizer.Api.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.OpenApi;
using Microsoft.OpenApi;

namespace Authorizer.Api.Docs;

/// <summary>Descreve a API e o esquema OAuth2 (client credentials) usado pelo botão "Authorize" do Swagger UI.</summary>
public sealed class OAuth2DocumentTransformer : IOpenApiDocumentTransformer
{
    public const string SchemeId = "oauth2";

    public Task TransformAsync(OpenApiDocument document, OpenApiDocumentTransformerContext context, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(document);
        document.Info = new OpenApiInfo
        {
            Title = "Authorizer API",
            Version = "v1",
            Description = "Autorizador de PBM com ISO 8583. Obtenha um token em /api/auth/token (OAuth2 client credentials) e use o botão Authorize.",
        };

        document.Components ??= new OpenApiComponents();
        document.Components.SecuritySchemes ??= new Dictionary<string, IOpenApiSecurityScheme>();
        document.Components.SecuritySchemes[SchemeId] = new OpenApiSecurityScheme
        {
            Type = SecuritySchemeType.OAuth2,
            Description = "Access token JWT emitido por /api/auth/token.",
            Flows = new OpenApiOAuthFlows
            {
                ClientCredentials = new OpenApiOAuthFlow
                {
                    TokenUrl = new Uri("/api/auth/token", UriKind.Relative),
                    Scopes = Scopes.Descriptions.ToDictionary(s => s.Key, s => s.Value),
                },
            },
        };

        return Task.CompletedTask;
    }
}

/// <summary>Marca cada operação protegida com o escopo exigido e documenta as respostas 401 e 403.</summary>
public sealed class ScopeRequirementTransformer : IOpenApiOperationTransformer
{
    public Task TransformAsync(OpenApiOperation operation, OpenApiOperationTransformerContext context, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(operation);
        ArgumentNullException.ThrowIfNull(context);
        var metadata = context.Description.ActionDescriptor.EndpointMetadata;
        if (metadata.OfType<IAllowAnonymous>().Any())
        {
            return Task.CompletedTask;
        }

        var scopes = metadata.OfType<IAuthorizeData>()
            .Select(a => a.Policy)
            .OfType<string>()
            .Distinct(StringComparer.Ordinal)
            .ToList();

        operation.Security ??= [];
        operation.Security.Add(new OpenApiSecurityRequirement
        {
            [new OpenApiSecuritySchemeReference(OAuth2DocumentTransformer.SchemeId, context.Document)] = scopes,
        });

        operation.Responses ??= new OpenApiResponses();
        operation.Responses.TryAdd("401", new OpenApiResponse { Description = "Token ausente, expirado ou inválido." });
        if (scopes.Count > 0)
        {
            operation.Responses.TryAdd("403", new OpenApiResponse { Description = $"O token não tem o escopo exigido ({string.Join(", ", scopes)})." });
        }

        return Task.CompletedTask;
    }
}
