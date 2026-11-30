using System.Text;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace Authorizer.Api.Auth;

/// <summary>Campos do pedido de token (application/x-www-form-urlencoded, RFC 6749 §4.4).</summary>
public sealed record TokenRequest(
    [property: JsonPropertyName("grant_type")] string GrantType,
    [property: JsonPropertyName("client_id")] string? ClientId,
    [property: JsonPropertyName("client_secret")] string? ClientSecret,
    [property: JsonPropertyName("scope")] string? Scope);

public sealed record TokenResponse(
    [property: JsonPropertyName("access_token")] string AccessToken,
    [property: JsonPropertyName("token_type")] string TokenType,
    [property: JsonPropertyName("expires_in")] int ExpiresIn,
    [property: JsonPropertyName("scope")] string Scope);

public sealed record OAuthError(
    [property: JsonPropertyName("error")] string Error,
    [property: JsonPropertyName("error_description")] string ErrorDescription);

public static class TokenAuthentication
{
    public const string TokenRateLimitPolicy = "token-endpoint";

    /// <summary>JWT Bearer, políticas por escopo, fallback autenticado e rate limiting do endpoint de token.</summary>
    public static IServiceCollection AddTokenAuthentication(this IServiceCollection services, IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);
        services.AddOptions<AuthOptions>().Bind(configuration.GetSection(AuthOptions.Section)).ValidateOnStart();
        services.AddSingleton<IValidateOptions<AuthOptions>, AuthOptionsValidator>();
        services.AddSingleton<SigningKeyProvider>();
        services.AddSingleton<ClientCredentialsValidator>();
        services.AddSingleton<TokenService>();

        services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer();
        services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
            .Configure<SigningKeyProvider, IOptions<AuthOptions>>((jwt, keys, auth) =>
            {
                jwt.MapInboundClaims = false;
                jwt.TokenValidationParameters = new TokenValidationParameters
                {
                    ValidIssuer = auth.Value.Issuer,
                    ValidAudience = auth.Value.Audience,
                    IssuerSigningKey = keys.Key,
                    ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
                    ValidTypes = [TokenService.TokenType],
                    ValidateIssuer = true,
                    ValidateAudience = true,
                    ValidateLifetime = true,
                    ValidateIssuerSigningKey = true,
                    RequireExpirationTime = true,
                    RequireSignedTokens = true,
                    ClockSkew = TimeSpan.FromSeconds(30),
                    NameClaimType = "sub",
                };
            });

        // Seguro por padrão: todo endpoint exige token, a menos que seja marcado com AllowAnonymous.
        var authorization = services.AddAuthorizationBuilder()
            .SetFallbackPolicy(new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());
        foreach (var scope in Scopes.Descriptions.Keys)
        {
            authorization.AddPolicy(scope, p => p.RequireAuthenticatedUser().RequireAssertion(c => Scopes.Has(c.User, scope)));
        }

        services.AddRateLimiter(o =>
        {
            o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            o.AddPolicy(TokenRateLimitPolicy, http =>
            {
                var permits = http.RequestServices.GetRequiredService<IOptionsMonitor<AuthOptions>>().CurrentValue.TokenRequestsPerMinute;
                return RateLimitPartition.GetFixedWindowLimiter(
                    http.Connection.RemoteIpAddress?.ToString() ?? "desconhecido",
                    _ => new FixedWindowRateLimiterOptions { PermitLimit = permits, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 });
            });
        });

        return services;
    }

    public static IEndpointRouteBuilder MapTokenEndpoint(this IEndpointRouteBuilder app)
    {
        // Neutro em relação à versão: o mesmo endpoint de token serve a v1 e a v2.
        app.NewVersionedApi("Auth")
            .MapPost("/api/auth/token", IssueTokenAsync)
            .IsApiVersionNeutral()
            .AllowAnonymous()
            .RequireRateLimiting(TokenRateLimitPolicy)
            .Accepts<TokenRequest>("application/x-www-form-urlencoded")
            .Produces<OAuthError>(StatusCodes.Status400BadRequest)
            .Produces<OAuthError>(StatusCodes.Status401Unauthorized)
            .Produces(StatusCodes.Status429TooManyRequests)
            .WithTags("Autenticação")
            .WithName("IssueToken")
            .WithSummary("Emite um access token (OAuth2 client credentials)")
            .WithDescription("Envie grant_type=client_credentials e as credenciais do cliente no corpo ou em Authorization: Basic. O token vale por poucos minutos e carrega só os escopos permitidos ao cliente.");
        return app;
    }

    internal static async Task<Results<Ok<TokenResponse>, JsonHttpResult<OAuthError>>> IssueTokenAsync(
        HttpContext http, ClientCredentialsValidator validator, TokenService tokens, CancellationToken cancellationToken)
    {
        // Respostas de token nunca devem ser guardadas em cache (RFC 6749 §5.1).
        http.Response.Headers.CacheControl = "no-store";
        http.Response.Headers.Pragma = "no-cache";

        if (!http.Request.HasFormContentType)
        {
            return Error(StatusCodes.Status400BadRequest, "invalid_request", "Use application/x-www-form-urlencoded.");
        }

        var form = await http.Request.ReadFormAsync(cancellationToken);
        if (!string.Equals(form["grant_type"], "client_credentials", StringComparison.Ordinal))
        {
            return Error(StatusCodes.Status400BadRequest, "unsupported_grant_type", "Somente grant_type=client_credentials é aceito.");
        }

        var usedBasic = TryReadBasic(http.Request, out var clientId, out var clientSecret);
        if (!usedBasic)
        {
            clientId = form["client_id"].ToString();
            clientSecret = form["client_secret"].ToString();
        }

        var client = string.IsNullOrEmpty(clientId) || string.IsNullOrEmpty(clientSecret)
            ? null
            : validator.Validate(clientId, clientSecret);
        if (client is null)
        {
            if (usedBasic)
            {
                http.Response.Headers.WWWAuthenticate = "Basic realm=\"authorizer-api\"";
            }

            return Error(StatusCodes.Status401Unauthorized, "invalid_client", "Credenciais do cliente inválidas.");
        }

        var requested = form["scope"].ToString().Split(' ', StringSplitOptions.RemoveEmptyEntries);
        string[] granted = requested.Length == 0 ? [.. client.Scopes] : requested;
        if (granted.Any(s => !client.Scopes.Contains(s, StringComparer.Ordinal)))
        {
            return Error(StatusCodes.Status400BadRequest, "invalid_scope", "Escopo não permitido para este cliente.");
        }

        var token = tokens.Issue(client.ClientId, granted);
        return TypedResults.Ok(new TokenResponse(token.AccessToken, "Bearer", token.ExpiresIn, token.Scope));
    }

    private static JsonHttpResult<OAuthError> Error(int status, string error, string description) =>
        TypedResults.Json(new OAuthError(error, description), statusCode: status);

    /// <summary>Lê client_id:client_secret de Authorization: Basic (valores URL-encoded, RFC 6749 §2.3.1).</summary>
    private static bool TryReadBasic(HttpRequest request, out string clientId, out string clientSecret)
    {
        clientId = clientSecret = string.Empty;
        var header = request.Headers.Authorization.ToString();
        if (!header.StartsWith("Basic ", StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }

        var buffer = new byte[header.Length];
        if (!Convert.TryFromBase64String(header["Basic ".Length..].Trim(), buffer, out var written))
        {
            return true;
        }

        var decoded = Encoding.UTF8.GetString(buffer, 0, written);
        var separator = decoded.IndexOf(':', StringComparison.Ordinal);
        if (separator > 0)
        {
            clientId = Uri.UnescapeDataString(decoded[..separator]);
            clientSecret = Uri.UnescapeDataString(decoded[(separator + 1)..]);
        }

        return true;
    }
}
