using System.Globalization;
using Authorizer.Api.Iso8583;

namespace Authorizer.Api.Authorization;

/// <summary>Converte entre mensagens ISO 8583 (0100/0110) e o modelo de domínio do autorizador.</summary>
public static class IsoAuthorizationMapper
{
    public const string RequestMti = "0100";
    public const string ResponseMti = "0110";
    private static readonly int[] EchoedFields = [2, 3, 4, 7, 11, 12, 13, 41, 42, 49];

    /// <summary>Monta a 0100 como um PDV faria. Usado pela API HTTP e pelos testes.</summary>
    public static IsoMessage BuildRequest(AuthorizationRequest request, DateTime localNow)
    {
        ArgumentNullException.ThrowIfNull(request);
        var mmdd = localNow.ToString("MMdd", CultureInfo.InvariantCulture);
        var hhmmss = localNow.ToString("HHmmss", CultureInfo.InvariantCulture);
        return new IsoMessage(RequestMti)
            .Set(2, request.Pan)
            .Set(3, "000000")
            .Set(4, request.AmountCents.ToString("D12", CultureInfo.InvariantCulture))
            .Set(7, mmdd + hhmmss)
            .Set(11, request.Stan)
            .Set(12, hhmmss)
            .Set(13, mmdd)
            .Set(41, request.TerminalId)
            .Set(42, request.MerchantId)
            .Set(48, string.Create(CultureInfo.InvariantCulture, $"EAN={request.Ean};QTD={request.Quantity}"))
            .Set(49, "986");
    }

    public static AuthorizationRequest ToRequest(IsoMessage message)
    {
        ArgumentNullException.ThrowIfNull(message);
        if (message.Mti != RequestMti)
        {
            throw new IsoException($"MTI {message.Mti} não suportado; esperado {RequestMti}");
        }

        var (ean, quantity) = ParseField48(message.Require(48));
        return new AuthorizationRequest(
            message.Require(2),
            ean,
            quantity,
            long.Parse(message.Require(4), NumberStyles.None, CultureInfo.InvariantCulture),
            message.Require(41),
            message.Require(42),
            message.Require(11));
    }

    public static IsoMessage ToResponse(IsoMessage request, AuthorizationResult result)
    {
        ArgumentNullException.ThrowIfNull(request);
        ArgumentNullException.ThrowIfNull(result);
        var response = new IsoMessage(ResponseMti);
        foreach (var id in EchoedFields)
        {
            response.Set(id, request.Get(id) ?? string.Empty);
        }

        var stan = request.Require(11);
        response.Set(37, request.Require(13) + request.Require(12)[..4] + stan[^4..]);
        if (result.AuthCode is not null)
        {
            response.Set(38, result.AuthCode);
        }

        response.Set(39, result.ResponseCode);
        if (result.Approved)
        {
            response.Set(54, string.Create(
                CultureInfo.InvariantCulture,
                $"SUBSIDIO={result.SubsidyCents:D12};CLIENTE={result.CustomerPaysCents:D12}"));
        }

        return response;
    }

    /// <summary>Resposta para mensagem que não pôde ser interpretada (DE39 = 12).</summary>
    public static IsoMessage FormatError(string? stan)
    {
        var response = new IsoMessage(ResponseMti).Set(39, ResponseCodes.InvalidTransaction);
        if (stan is { Length: 6 } && stan.All(char.IsAsciiDigit))
        {
            response.Set(11, stan);
        }

        return response;
    }

    public static (string Ean, int Quantity) ParseField48(string value)
    {
        ArgumentNullException.ThrowIfNull(value);
        var pairs = value
            .Split(';', StringSplitOptions.RemoveEmptyEntries)
            .Select(part => part.Split('=', 2))
            .Where(kv => kv.Length == 2)
            .ToDictionary(kv => kv[0], kv => kv[1], StringComparer.Ordinal);

        if (!pairs.TryGetValue("EAN", out var ean) || ean.Length == 0)
        {
            throw new IsoException("Campo 48 sem EAN");
        }

        if (!pairs.TryGetValue("QTD", out var qtd) || !int.TryParse(qtd, NumberStyles.None, CultureInfo.InvariantCulture, out var quantity) || quantity <= 0)
        {
            throw new IsoException("Campo 48 com quantidade inválida");
        }

        return (ean, quantity);
    }
}
