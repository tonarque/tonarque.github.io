using System.Net;
using System.Net.Sockets;
using Authorizer.Api.Authorization;
using Authorizer.Api.Domain;
using Authorizer.Api.Iso8583;
using Authorizer.Api.Rules;
using Authorizer.Api.Transport;
using Microsoft.Extensions.Logging.Abstractions;

namespace Authorizer.Tests;

public class AuthorizationTests
{
    private static AuthorizationService CreateService() => new(
        new InMemoryCatalogRepository(),
        [new AmountMatchesPriceRule(), new MonthlyLimitRule(), new ProductCoveredRule(), new CardActiveRule(), new CardRegisteredRule()],
        NullLogger<AuthorizationService>.Instance);

    [Fact]
    public async Task Aprova_ECalculaOSubsidioDoPrograma()
    {
        var result = await CreateService().AuthorizeAsync(IsoCodecTests.Sample, CancellationToken.None);

        Assert.True(result.Approved);
        Assert.Equal("00", result.ResponseCode);
        Assert.Equal(3468, result.SubsidyCents); // 60% de R$ 57,80
        Assert.Equal(2312, result.CustomerPaysCents);
        Assert.Equal("271467", result.AuthCode); // mesmo valor calculado pelo simulador em TypeScript
        Assert.All(result.Rules, r => Assert.Equal(RuleStatus.Ok, r.Status));
    }

    [Theory]
    [InlineData("9990005555555555", "7890000000017", 2, 5780, "14")]
    [InlineData("9990000000001111", "7890000000017", 2, 5780, "62")]
    [InlineData("9990001234567890", "7890000000048", 2, 2580, "57")]
    [InlineData("9990001234567890", "7890000000017", 4, 11560, "61")]
    [InlineData("9990001234567890", "7890000000017", 2, 100, "13")]
    public async Task Recusa_ComOCodigoDaPrimeiraRegraQueFalha(string pan, string ean, int quantity, long amount, string expected)
    {
        var request = IsoCodecTests.Sample with { Pan = pan, Ean = ean, Quantity = quantity, AmountCents = amount };

        var result = await CreateService().AuthorizeAsync(request, CancellationToken.None);

        Assert.False(result.Approved);
        Assert.Equal(expected, result.ResponseCode);
        Assert.Null(result.AuthCode);
        Assert.Single(result.Rules, r => r.Status == RuleStatus.Fail);
        Assert.Equal(["Cartão cadastrado", "Cartão ativo", "Produto coberto", "Limite mensal", "Valor confere"], result.Rules.Select(r => r.Rule));
    }

    [Fact]
    public void Mapper_EcoaCamposEPreencheRespostaAprovada()
    {
        var request = IsoAuthorizationMapper.BuildRequest(IsoCodecTests.Sample, IsoCodecTests.Now);
        var result = new AuthorizationResult(true, "00", "Aprovada", "271467", 5780, 3468, 2312, []);

        var response = IsoAuthorizationMapper.ToResponse(request, result);

        Assert.Equal("0110", response.Mti);
        Assert.Equal(request.Get(2), response.Get(2));
        Assert.Equal("112915040123", response.Get(37));
        Assert.Equal("271467", response.Get(38));
        Assert.Equal("SUBSIDIO=000000003468;CLIENTE=000000002312", response.Get(54));
    }

    [Fact]
    public async Task Handler_RespondeComDe39_12ParaMensagemInvalida()
    {
        var handler = new IsoConnectionHandler(CreateService(), NullLogger<IsoConnectionHandler>.Instance);

        var reply = await handler.ProcessAsync("0100lixo", CancellationToken.None);

        Assert.Equal("0110", reply.Mti);
        Assert.Equal("12", reply.Get(39));
    }

    [Fact]
    public async Task Socket_AutorizaUmaMensagemDePontaAPonta()
    {
        var handler = new IsoConnectionHandler(CreateService(), NullLogger<IsoConnectionHandler>.Instance);
        var server = new TcpListener(IPAddress.Loopback, 0);
        server.Start();
        try
        {
            var port = ((IPEndPoint)server.LocalEndpoint).Port;
            using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(10));
            var serving = Task.Run(async () =>
            {
                using var accepted = await server.AcceptTcpClientAsync(cts.Token);
                await handler.HandleAsync(accepted.GetStream(), cts.Token);
            }, cts.Token);

            using (var client = new TcpClient())
            {
                await client.ConnectAsync(IPAddress.Loopback, port, cts.Token);
                var stream = client.GetStream();
                var raw = IsoCodec.Pack(IsoAuthorizationMapper.BuildRequest(IsoCodecTests.Sample, IsoCodecTests.Now));
                await IsoFraming.WriteFrameAsync(stream, raw, cts.Token);

                var reply = IsoCodec.Unpack(await IsoFraming.ReadFrameAsync(stream, cts.Token) ?? string.Empty);

                Assert.Equal("0110", reply.Mti);
                Assert.Equal("00", reply.Get(39));
                Assert.Equal("000123", reply.Get(11));
            }

            await serving;
        }
        finally
        {
            server.Stop();
        }
    }
}
