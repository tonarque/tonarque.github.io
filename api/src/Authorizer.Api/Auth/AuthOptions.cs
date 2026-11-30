using System.Security.Claims;
using Microsoft.Extensions.Options;

namespace Authorizer.Api.Auth;

/// <summary>Escopos OAuth2 aceitos pela API. Cada endpoint exige o escopo mínimo de que precisa.</summary>
public static class Scopes
{
    public const string CatalogRead = "catalog:read";
    public const string AuthorizationsWrite = "authorizations:write";
    public const string Iso8583Decode = "iso8583:decode";

    public static readonly IReadOnlyDictionary<string, string> Descriptions = new Dictionary<string, string>(StringComparer.Ordinal)
    {
        [CatalogRead] = "Consultar programas e produtos",
        [AuthorizationsWrite] = "Enviar pedidos de autorização",
        [Iso8583Decode] = "Decodificar mensagens ISO 8583",
    };

    /// <summary>Verifica a claim "scope" (lista separada por espaços, RFC 8693/9068).</summary>
    public static bool Has(ClaimsPrincipal user, string scope)
    {
        ArgumentNullException.ThrowIfNull(user);
        return user.FindAll("scope")
            .SelectMany(c => c.Value.Split(' ', StringSplitOptions.RemoveEmptyEntries))
            .Contains(scope, StringComparer.Ordinal);
    }
}

public sealed class AuthOptions
{
    public const string Section = "Auth";

    public string Issuer { get; set; } = "authorizer-api";

    public string Audience { get; set; } = "authorizer-api";

    public int TokenLifetimeMinutes { get; set; } = 15;

    /// <summary>Chave HMAC em Base64 (mínimo 32 bytes). Vem de secret; nunca do repositório.</summary>
    public string? SigningKey { get; set; }

    public int TokenRequestsPerMinute { get; set; } = 10;

    public IList<ClientOptions> Clients { get; } = new List<ClientOptions>();
}

/// <summary>Cliente autorizado a pedir tokens. Guarda só o hash SHA-256 do secret, nunca o secret.</summary>
public sealed class ClientOptions
{
    public string ClientId { get; set; } = string.Empty;

    public string SecretSha256 { get; set; } = string.Empty;

    public IList<string> Scopes { get; } = new List<string>();
}

/// <summary>Valida a configuração na subida da aplicação (fail fast), em vez de falhar na primeira requisição.</summary>
public sealed class AuthOptionsValidator(IHostEnvironment environment) : IValidateOptions<AuthOptions>
{
    public ValidateOptionsResult Validate(string? name, AuthOptions options)
    {
        ArgumentNullException.ThrowIfNull(options);
        var errors = new List<string>();

        if (string.IsNullOrWhiteSpace(options.Issuer) || string.IsNullOrWhiteSpace(options.Audience))
        {
            errors.Add("Auth:Issuer e Auth:Audience são obrigatórios.");
        }

        if (options.TokenLifetimeMinutes is < 1 or > 60)
        {
            errors.Add("Auth:TokenLifetimeMinutes deve ficar entre 1 e 60.");
        }

        if (options.TokenRequestsPerMinute < 1)
        {
            errors.Add("Auth:TokenRequestsPerMinute deve ser maior que zero.");
        }

        if (string.IsNullOrWhiteSpace(options.SigningKey))
        {
            if (!environment.IsDevelopment())
            {
                errors.Add("Auth:SigningKey é obrigatório fora do ambiente de desenvolvimento.");
            }
        }
        else if (!SigningKeyProvider.TryDecode(options.SigningKey, out _))
        {
            errors.Add("Auth:SigningKey deve estar em Base64 e ter pelo menos 32 bytes.");
        }

        var ids = new HashSet<string>(StringComparer.Ordinal);
        foreach (var client in options.Clients)
        {
            if (string.IsNullOrWhiteSpace(client.ClientId) || !ids.Add(client.ClientId))
            {
                errors.Add("Cada cliente precisa de um ClientId único.");
            }

            if (client.SecretSha256.Length != 64 || !client.SecretSha256.All(char.IsAsciiHexDigit))
            {
                errors.Add($"Cliente '{client.ClientId}': SecretSha256 deve ter 64 caracteres hexadecimais.");
            }

            var unknown = client.Scopes.Where(s => !Scopes.Descriptions.ContainsKey(s)).ToList();
            if (unknown.Count > 0)
            {
                errors.Add($"Cliente '{client.ClientId}': escopos desconhecidos: {string.Join(", ", unknown)}.");
            }
        }

        return errors.Count == 0 ? ValidateOptionsResult.Success : ValidateOptionsResult.Fail(errors);
    }
}
