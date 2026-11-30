using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace Authorizer.Api.Auth;

/// <summary>
/// Chave de assinatura dos tokens. Em produção vem de Auth:SigningKey (Secret do Kubernetes);
/// em desenvolvimento, sem chave configurada, gera uma chave aleatória a cada execução.
/// </summary>
public sealed partial class SigningKeyProvider
{
    private const int MinimumKeyBytes = 32;

    public SigningKeyProvider(IOptions<AuthOptions> options, IHostEnvironment environment, ILogger<SigningKeyProvider> logger)
    {
        ArgumentNullException.ThrowIfNull(options);
        ArgumentNullException.ThrowIfNull(environment);
        byte[] bytes;
        if (TryDecode(options.Value.SigningKey, out var configured))
        {
            bytes = configured;
        }
        else if (environment.IsDevelopment())
        {
            bytes = RandomNumberGenerator.GetBytes(64);
            LogEphemeralKey(logger);
        }
        else
        {
            throw new InvalidOperationException("Auth:SigningKey não configurado.");
        }

        Key = new SymmetricSecurityKey(bytes) { KeyId = Convert.ToHexString(SHA256.HashData(bytes))[..16] };
    }

    public SymmetricSecurityKey Key { get; }

    public static bool TryDecode(string? base64, out byte[] key)
    {
        key = [];
        if (string.IsNullOrWhiteSpace(base64))
        {
            return false;
        }

        var buffer = new byte[base64.Length];
        if (!Convert.TryFromBase64String(base64, buffer, out var written) || written < MinimumKeyBytes)
        {
            return false;
        }

        key = buffer[..written];
        return true;
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Auth:SigningKey não configurado: usando chave temporária de desenvolvimento. Os tokens deixam de valer ao reiniciar.")]
    private static partial void LogEphemeralKey(ILogger logger);
}

/// <summary>Confere client_id e client_secret em tempo constante, sem revelar se o cliente existe.</summary>
public sealed class ClientCredentialsValidator(IOptionsMonitor<AuthOptions> options)
{
    private static readonly byte[] UnknownClientHash = SHA256.HashData("cliente-inexistente"u8);

    public ClientOptions? Validate(string clientId, string clientSecret)
    {
        ArgumentNullException.ThrowIfNull(clientId);
        ArgumentNullException.ThrowIfNull(clientSecret);
        var client = options.CurrentValue.Clients.FirstOrDefault(c => string.Equals(c.ClientId, clientId, StringComparison.Ordinal));
        var expected = client is null ? UnknownClientHash : Convert.FromHexString(client.SecretSha256);
        var actual = SHA256.HashData(Encoding.UTF8.GetBytes(clientSecret));
        var matches = CryptographicOperations.FixedTimeEquals(expected, actual);
        return client is not null && matches ? client : null;
    }
}

/// <summary>Emite access tokens JWT (RFC 9068) de curta duração, assinados com HMAC-SHA256.</summary>
public sealed class TokenService(IOptionsMonitor<AuthOptions> options, SigningKeyProvider keys, TimeProvider clock)
{
    public const string TokenType = "at+jwt";

    private readonly JsonWebTokenHandler _handler = new();

    public IssuedToken Issue(string clientId, IReadOnlyCollection<string> scopes)
    {
        ArgumentNullException.ThrowIfNull(clientId);
        ArgumentNullException.ThrowIfNull(scopes);
        var settings = options.CurrentValue;
        var now = clock.GetUtcNow();
        var lifetime = TimeSpan.FromMinutes(settings.TokenLifetimeMinutes);
        var scope = string.Join(' ', scopes);

        var descriptor = new SecurityTokenDescriptor
        {
            Issuer = settings.Issuer,
            Audience = settings.Audience,
            IssuedAt = now.UtcDateTime,
            NotBefore = now.UtcDateTime,
            Expires = now.Add(lifetime).UtcDateTime,
            TokenType = TokenType,
            SigningCredentials = new SigningCredentials(keys.Key, SecurityAlgorithms.HmacSha256),
            Claims = new Dictionary<string, object>
            {
                [JwtRegisteredClaimNames.Sub] = clientId,
                ["client_id"] = clientId,
                ["scope"] = scope,
                [JwtRegisteredClaimNames.Jti] = Guid.NewGuid().ToString("N"),
            },
        };

        return new IssuedToken(_handler.CreateToken(descriptor), (int)lifetime.TotalSeconds, scope);
    }
}

public sealed record IssuedToken(string AccessToken, int ExpiresIn, string Scope);
