using Authorizer.Api.Authorization;
using Authorizer.Api.Iso8583;

namespace Authorizer.Tests;

public class IsoCodecTests
{
    internal static readonly AuthorizationRequest Sample = new(
        Pan: "9990001234567890",
        Ean: "7890000000017",
        Quantity: 2,
        AmountCents: 5780,
        TerminalId: "PDV00042",
        MerchantId: "FARMACIA0000123",
        Stan: "000123");

    internal static readonly DateTime Now = new(2026, 11, 29, 15, 4, 5, DateTimeKind.Local);

    [Fact]
    public void BuildBitmap_MarcaOsCamposPresentes()
    {
        Assert.Equal("7000000000000000", IsoCodec.BuildBitmap([2, 3, 4]));
        Assert.Equal("7238000000C18000", IsoCodec.BuildBitmap([2, 3, 4, 7, 11, 12, 13, 41, 42, 48, 49]));
    }

    [Fact]
    public void BuildBitmap_LigaOBit1QuandoHaBitmapSecundario()
    {
        var bitmap = IsoCodec.BuildBitmap([2, 70]);
        Assert.Equal(32, bitmap.Length);
        Assert.StartsWith("C", bitmap, StringComparison.Ordinal);
    }

    [Fact]
    public void PackUnpack_FazIdaEVoltaSemPerderCampos()
    {
        var message = IsoAuthorizationMapper.BuildRequest(Sample, Now);
        var raw = IsoCodec.Pack(message);

        Assert.StartsWith("01007238000000C18000", raw, StringComparison.Ordinal);
        Assert.Contains("169990001234567890", raw, StringComparison.Ordinal);

        var decoded = IsoCodec.Unpack(raw);
        Assert.Equal(message.Mti, decoded.Mti);
        Assert.Equal<KeyValuePair<int, string>>(message.Fields, decoded.Fields);
    }

    [Fact]
    public void Pack_RejeitaLetrasEmCampoNumerico() =>
        Assert.Throws<IsoException>(() => IsoCodec.Pack(new IsoMessage("0100").Set(4, "12a")));

    [Fact]
    public void Pack_RejeitaCampoNaoSuportado() =>
        Assert.Throws<IsoException>(() => IsoCodec.Pack(new IsoMessage("0100").Set(99, "x")));

    [Fact]
    public void Unpack_RejeitaMensagemTruncada()
    {
        var raw = IsoCodec.Pack(IsoAuthorizationMapper.BuildRequest(Sample, Now));
        Assert.Throws<IsoException>(() => IsoCodec.Unpack(raw[..^3]));
    }

    [Fact]
    public async Task Framing_PreservaAMensagemComCabecalhoDeTamanho()
    {
        var raw = IsoCodec.Pack(IsoAuthorizationMapper.BuildRequest(Sample, Now));
        using var stream = new MemoryStream();
        await IsoFraming.WriteFrameAsync(stream, raw, CancellationToken.None);

        stream.Position = 0;
        Assert.Equal(raw.Length, (stream.ReadByte() << 8) | stream.ReadByte());

        stream.Position = 0;
        Assert.Equal(raw, await IsoFraming.ReadFrameAsync(stream, CancellationToken.None));
        Assert.Null(await IsoFraming.ReadFrameAsync(stream, CancellationToken.None));
    }
}
