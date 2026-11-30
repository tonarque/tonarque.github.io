using System.Globalization;
using System.Text.Json.Serialization;

namespace Authorizer.Api.Authorization;

public sealed record AuthorizationRequest(
    string Pan,
    string Ean,
    int Quantity,
    long AmountCents,
    string TerminalId,
    string MerchantId,
    string Stan);

[JsonConverter(typeof(JsonStringEnumConverter<RuleStatus>))]
public enum RuleStatus
{
    Ok,
    Fail,
    Skip,
}

public sealed record RuleOutcome(string Rule, RuleStatus Status, string Detail);

public sealed record AuthorizationResult(
    bool Approved,
    string ResponseCode,
    string ResponseText,
    string? AuthCode,
    long TotalCents,
    long SubsidyCents,
    long CustomerPaysCents,
    IReadOnlyList<RuleOutcome> Rules);

/// <summary>Códigos de resposta do DE39 usados pelo autorizador.</summary>
public static class ResponseCodes
{
    public const string Approved = "00";
    public const string InvalidTransaction = "12";
    public const string InvalidAmount = "13";
    public const string InvalidCard = "14";
    public const string NotPermitted = "57";
    public const string LimitExceeded = "61";
    public const string RestrictedCard = "62";

    private static readonly Dictionary<string, string> Texts = new()
    {
        [Approved] = "Aprovada",
        [InvalidTransaction] = "Transação inválida",
        [InvalidAmount] = "Valor inválido",
        [InvalidCard] = "Cartão inválido",
        [NotPermitted] = "Produto não coberto pelo programa",
        [LimitExceeded] = "Limite mensal excedido",
        [RestrictedCard] = "Cartão bloqueado",
    };

    public static string Describe(string code) => Texts.GetValueOrDefault(code, "Recusada");
}

/// <summary>Código de autorização determinístico (FNV-1a de PAN + STAN), igual ao do simulador em TypeScript.</summary>
public static class AuthCode
{
    public static string For(string pan, string stan)
    {
        ArgumentNullException.ThrowIfNull(pan);
        ArgumentNullException.ThrowIfNull(stan);
        var hash = 2166136261u;
        foreach (var ch in pan + stan)
        {
            hash ^= ch;
            hash = unchecked(hash * 16777619u);
        }

        return (hash % 1_000_000u).ToString("D6", CultureInfo.InvariantCulture);
    }
}

/// <summary>Gera o STAN (DE11) de forma thread-safe, de 000001 a 999999.</summary>
public sealed class StanGenerator
{
    private int _current;

    public string Next()
    {
        var value = (Interlocked.Increment(ref _current) - 1) % 999_999 + 1;
        return value.ToString("D6", CultureInfo.InvariantCulture);
    }
}
