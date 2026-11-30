using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using Authorizer.Api.Auth;
using Authorizer.Api.Endpoints;
using Authorizer.Api.Transport;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;

namespace Authorizer.Tests;

/// <summary>Sobe a API em memória, em ambiente de desenvolvimento e sem o listener TCP.</summary>
public sealed class AuthorizerApiFactory : WebApplicationFactory<Program>
{
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        ArgumentNullException.ThrowIfNull(builder);
        builder.UseEnvironment("Development");
        builder.ConfigureTestServices(services =>
        {
            services.PostConfigure<IsoListenerOptions>(o => o.Enabled = false);
            services.PostConfigure<AuthOptions>(o => o.TokenRequestsPerMinute = 100);
        });
    }
}

public class ApiSecurityTests(AuthorizerApiFactory factory) : IClassFixture<AuthorizerApiFactory>
{
    private static readonly Uri TokenUrl = new("/api/auth/token", UriKind.Relative);
    private static readonly Uri CatalogUrl = new("/api/v2/catalog", UriKind.Relative);
    private static readonly Uri AuthorizationsUrl = new("/api/v2/authorizations", UriKind.Relative);

    [Fact]
    public async Task Catalogo_SemToken_Retorna401()
    {
        using var client = factory.CreateClient();

        using var response = await client.GetAsync(CatalogUrl);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Token_ComCredenciaisValidas_LiberaOCatalogo()
    {
        using var client = await TestAuth.CreateClientAsync(factory, "pdv-demo", "pdv-demo-secret");

        using var response = await client.GetAsync(CatalogUrl);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task Token_AceitaCredenciaisViaBasicAuth_ESemCache()
    {
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue(
            "Basic", Convert.ToBase64String(Encoding.UTF8.GetBytes("pdv-demo:pdv-demo-secret")));
        using var form = TokenForm(null, null, null);

        using var response = await client.PostAsync(TokenUrl, form);
        var token = await response.Content.ReadFromJsonAsync<TokenResponse>();

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("no-store", response.Headers.CacheControl?.ToString());
        Assert.Equal("Bearer", token?.TokenType);
        Assert.Equal(900, token?.ExpiresIn);
        Assert.Equal("catalog:read authorizations:write iso8583:decode", token?.Scope);
    }

    [Theory]
    [InlineData("pdv-demo", "senha-errada", null, HttpStatusCode.Unauthorized, "invalid_client")]
    [InlineData("cliente-inexistente", "pdv-demo-secret", null, HttpStatusCode.Unauthorized, "invalid_client")]
    [InlineData("catalog-reader", "catalog-reader-secret", "authorizations:write", HttpStatusCode.BadRequest, "invalid_scope")]
    public async Task Token_RecusaPedidosInvalidos(string clientId, string secret, string? scope, HttpStatusCode expectedStatus, string expectedError)
    {
        using var client = factory.CreateClient();
        using var form = TokenForm(clientId, secret, scope);

        using var response = await client.PostAsync(TokenUrl, form);
        var error = await response.Content.ReadFromJsonAsync<OAuthError>();

        Assert.Equal(expectedStatus, response.StatusCode);
        Assert.Equal(expectedError, error?.Error);
    }

    [Fact]
    public async Task Token_RecusaGrantTypeDiferenteDeClientCredentials()
    {
        using var client = factory.CreateClient();
        using var form = new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["grant_type"] = "password",
            ["client_id"] = "pdv-demo",
            ["client_secret"] = "pdv-demo-secret",
        });

        using var response = await client.PostAsync(TokenUrl, form);
        var error = await response.Content.ReadFromJsonAsync<OAuthError>();

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("unsupported_grant_type", error?.Error);
    }

    [Fact]
    public async Task Autorizacao_ComTokenSemOEscopo_Retorna403()
    {
        using var client = await TestAuth.CreateClientAsync(factory, "catalog-reader", "catalog-reader-secret");

        using var response = await client.PostAsJsonAsync(AuthorizationsUrl, SampleAuthorization());

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task Autorizacao_ComOEscopoCorreto_AprovaATransacao()
    {
        using var client = await TestAuth.CreateClientAsync(factory, "pdv-demo", "pdv-demo-secret");

        using var response = await client.PostAsJsonAsync(AuthorizationsUrl, SampleAuthorization());
        var body = await response.Content.ReadFromJsonAsync<AuthorizeV2Response>();

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.True(body?.Approved);
        Assert.Equal("00", body?.ResponseCode);
    }

    [Fact]
    public async Task HealthCheck_EhPublico()
    {
        using var client = factory.CreateClient();

        using var response = await client.GetAsync(new Uri("/health/live", UriKind.Relative));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task OpenApi_DescreveOFluxoOAuth2EOsEscopos()
    {
        using var client = factory.CreateClient();

        using var response = await client.GetAsync(new Uri("/openapi/v2.json", UriKind.Relative));
        var document = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Contains("clientCredentials", document, StringComparison.Ordinal);
        Assert.Contains("/api/auth/token", document, StringComparison.Ordinal);
        Assert.Contains("authorizations:write", document, StringComparison.Ordinal);
    }

    [Fact]
    public async Task SwaggerUi_EhAPaginaInicialEmDesenvolvimento()
    {
        using var client = factory.CreateClient();

        using var response = await client.GetAsync(new Uri("/index.html", UriKind.Relative));
        var html = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Contains("swagger-ui", html, StringComparison.Ordinal);
    }

    private static AuthorizeV2Request SampleAuthorization() =>
        new("9990001234567890", "7890000000017", 2, 57.80m, "PDV00042", "FARMACIA0000123");

    internal static FormUrlEncodedContent TokenForm(string? clientId, string? secret, string? scope)
    {
        var fields = new Dictionary<string, string> { ["grant_type"] = "client_credentials" };
        if (clientId is not null)
        {
            fields["client_id"] = clientId;
        }

        if (secret is not null)
        {
            fields["client_secret"] = secret;
        }

        if (scope is not null)
        {
            fields["scope"] = scope;
        }

        return new FormUrlEncodedContent(fields);
    }
}

/// <summary>Obtém um token pelo endpoint real e devolve um HttpClient já autenticado.</summary>
internal static class TestAuth
{
    private static readonly Uri TokenUrl = new("/api/auth/token", UriKind.Relative);

    public static async Task<HttpClient> CreateClientAsync(AuthorizerApiFactory factory, string clientId, string secret)
    {
        string? accessToken;
        using (var tokenClient = factory.CreateClient())
        using (var form = ApiSecurityTests.TokenForm(clientId, secret, null))
        using (var response = await tokenClient.PostAsync(TokenUrl, form))
        {
            response.EnsureSuccessStatusCode();
            accessToken = (await response.Content.ReadFromJsonAsync<TokenResponse>())?.AccessToken;
        }

        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        return client;
    }
}
