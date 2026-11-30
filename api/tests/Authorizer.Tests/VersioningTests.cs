using System.Net;
using System.Net.Http.Json;
using System.Text.RegularExpressions;
using Authorizer.Api.Endpoints;

namespace Authorizer.Tests;

public partial class VersioningTests(AuthorizerApiFactory factory) : IClassFixture<AuthorizerApiFactory>
{
    [Fact]
    public async Task V2_DevolveValoresEmReais_EInformaAsVersoesSuportadas()
    {
        using var client = await TestAuth.CreateClientAsync(factory, "pdv-demo", "pdv-demo-secret");
        var request = new AuthorizeV2Request("9990001234567890", "7890000000017", 2, 57.80m, null, null);

        using var response = await client.PostAsJsonAsync(new Uri("/api/v2/authorizations", UriKind.Relative), request);
        var body = await response.Content.ReadFromJsonAsync<AuthorizeV2Response>();

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("BRL", body?.Amounts.Currency);
        Assert.Equal(57.80m, body?.Amounts.Total);
        Assert.Equal(34.68m, body?.Amounts.Subsidy);
        Assert.Equal(23.12m, body?.Amounts.CustomerPays);
        Assert.StartsWith("0110", body?.Iso8583.Response, StringComparison.Ordinal);
        Assert.Contains("2.0", Header(response, "api-supported-versions"), StringComparison.Ordinal);
        Assert.False(response.Headers.Contains("Sunset"));
    }

    [Fact]
    public async Task V1_ContinuaFuncionando_ComAvisosDeDescontinuacao()
    {
        using var client = await TestAuth.CreateClientAsync(factory, "pdv-demo", "pdv-demo-secret");
        var request = new AuthorizeHttpRequest("9990001234567890", "7890000000017", 2, 5780, null, null);

        using var response = await client.PostAsJsonAsync(new Uri("/api/v1/authorizations", UriKind.Relative), request);
        var body = await response.Content.ReadFromJsonAsync<AuthorizeHttpResponse>();

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(3468, body?.Result.SubsidyCents);
        Assert.Contains("1.0", Header(response, "api-deprecated-versions"), StringComparison.Ordinal);
        Assert.True(response.Headers.Contains("Deprecation"));
        Assert.True(response.Headers.Contains("Sunset"));
    }

    [Fact]
    public async Task V2_RecusaValorComMaisDeDuasCasasDecimais()
    {
        using var client = await TestAuth.CreateClientAsync(factory, "pdv-demo", "pdv-demo-secret");
        var request = new AuthorizeV2Request("9990001234567890", "7890000000017", 2, 57.805m, null, null);

        using var response = await client.PostAsJsonAsync(new Uri("/api/v2/authorizations", UriKind.Relative), request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task VersaoInexistente_NaoEhAtendida()
    {
        using var client = await TestAuth.CreateClientAsync(factory, "pdv-demo", "pdv-demo-secret");

        using var response = await client.GetAsync(new Uri("/api/v9/catalog", UriKind.Relative));

        Assert.False(response.IsSuccessStatusCode);
    }

    [Fact]
    public async Task OpenApi_TemUmDocumentoPorVersao_ComAV1Descontinuada()
    {
        using var client = factory.CreateClient();

        var v1 = await client.GetStringAsync(new Uri("/openapi/v1.json", UriKind.Relative));
        var v2 = await client.GetStringAsync(new Uri("/openapi/v2.json", UriKind.Relative));

        Assert.Contains("/api/v1/authorizations", v1, StringComparison.Ordinal);
        Assert.Matches(DeprecatedTrue(), v1);
        Assert.Contains("/api/v2/authorizations", v2, StringComparison.Ordinal);
        Assert.DoesNotMatch(DeprecatedTrue(), v2);
        Assert.Contains("/api/auth/token", v2, StringComparison.Ordinal);
    }

    private static string Header(HttpResponseMessage response, string name) =>
        response.Headers.TryGetValues(name, out var values) ? string.Join(',', values) : string.Empty;

    [GeneratedRegex("\"deprecated\"\\s*:\\s*true")]
    private static partial Regex DeprecatedTrue();
}
