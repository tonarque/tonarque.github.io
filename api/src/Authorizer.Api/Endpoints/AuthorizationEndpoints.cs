using Asp.Versioning;
using Authorizer.Api.Auth;
using Authorizer.Api.Authorization;
using Authorizer.Api.Domain;
using Authorizer.Api.Iso8583;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Authorizer.Api.Endpoints;

// v1 (descontinuada): valores em centavos.
public sealed record AuthorizeHttpRequest(string Pan, string Ean, int Quantity, long AmountCents, string? TerminalId, string? MerchantId);

public sealed record AuthorizeHttpResponse(AuthorizationResult Result, string RequestIso, string ResponseIso);

// v2 (atual): valores em reais com moeda explícita e mensagens ISO 8583 agrupadas.
public sealed record AuthorizeV2Request(string Pan, string Ean, int Quantity, decimal Amount, string? TerminalId, string? MerchantId);

public sealed record MoneyBreakdown(string Currency, decimal Total, decimal Subsidy, decimal CustomerPays);

public sealed record IsoExchange(string Request, string Response);

public sealed record AuthorizeV2Response(
    bool Approved,
    string ResponseCode,
    string ResponseText,
    string? AuthCode,
    string Stan,
    MoneyBreakdown Amounts,
    IReadOnlyList<RuleOutcome> Rules,
    IsoExchange Iso8583);

public sealed record DecodeHttpRequest(string Raw);

public sealed record DecodedField(int Id, string Name, string Value);

public sealed record DecodeHttpResponse(string Mti, string Bitmap, IReadOnlyList<DecodedField> Fields);

public sealed record CatalogResponse(IReadOnlyList<BenefitProgram> Programs, IReadOnlyList<Product> Products);

public static class AuthorizationEndpoints
{
    public static readonly ApiVersion V1 = new(1, 0);
    public static readonly ApiVersion V2 = new(2, 0);

    public static IEndpointRouteBuilder MapAuthorizationEndpoints(this IEndpointRouteBuilder app)
    {
        // Versão no caminho (/api/v1, /api/v2). A v1 segue respondendo, marcada como descontinuada.
        var api = app.NewVersionedApi("Authorizer")
            .MapGroup("/api/v{version:apiVersion}")
            .HasDeprecatedApiVersion(V1)
            .HasApiVersion(V2);

        api.MapPost("/authorizations", AuthorizeV1Async)
            .MapToApiVersion(V1)
            .RequireAuthorization(Scopes.AuthorizationsWrite)
            .WithTags("Autorização")
            .WithName("AuthorizeV1")
            .WithSummary("Autoriza a compra (v1, valores em centavos)")
            .WithDescription("Versão descontinuada. Use a v2, que recebe e devolve valores em reais.");

        api.MapPost("/authorizations", AuthorizeV2Async)
            .MapToApiVersion(V2)
            .RequireAuthorization(Scopes.AuthorizationsWrite)
            .WithTags("Autorização")
            .WithName("AuthorizeV2")
            .WithSummary("Autoriza a compra de um medicamento no programa de benefício")
            .WithDescription("Monta a mensagem ISO 8583 0100, aplica as regras do programa e devolve o resultado com valores em reais e as mensagens 0100 e 0110.");

        api.MapPost("/iso8583/decode", Decode)
            .RequireAuthorization(Scopes.Iso8583Decode)
            .WithTags("ISO 8583")
            .WithName("DecodeIso8583")
            .WithSummary("Decodifica uma mensagem ISO 8583 crua em campos");

        api.MapGet("/catalog", GetCatalogAsync)
            .RequireAuthorization(Scopes.CatalogRead)
            .WithTags("Catálogo")
            .WithName("Catalog")
            .WithSummary("Lista os programas de benefício e os produtos (dados fictícios)");

        return app;
    }

    internal static async Task<Results<Ok<AuthorizeHttpResponse>, ValidationProblem>> AuthorizeV1Async(
        AuthorizeHttpRequest body, AuthorizationService service, StanGenerator stans, TimeProvider clock, CancellationToken ct)
    {
        var errors = Validate(body.Pan, body.Ean, body.Quantity, body.TerminalId, body.MerchantId);
        if (body.AmountCents is <= 0 or > 999_999_999_999)
        {
            errors["amountCents"] = ["Valor em centavos inválido."];
        }

        if (errors.Count > 0)
        {
            return TypedResults.ValidationProblem(errors);
        }

        var exchange = await ExecuteAsync(body.Pan, body.Ean, body.Quantity, body.AmountCents, body.TerminalId, body.MerchantId, service, stans, clock, ct);
        return TypedResults.Ok(new AuthorizeHttpResponse(exchange.Result, exchange.RequestIso, exchange.ResponseIso));
    }

    internal static async Task<Results<Ok<AuthorizeV2Response>, ValidationProblem>> AuthorizeV2Async(
        AuthorizeV2Request body, AuthorizationService service, StanGenerator stans, TimeProvider clock, CancellationToken ct)
    {
        var errors = Validate(body.Pan, body.Ean, body.Quantity, body.TerminalId, body.MerchantId);
        if (body.Amount is <= 0 or > 9_999_999_999.99m || decimal.Round(body.Amount, 2) != body.Amount)
        {
            errors["amount"] = ["Informe um valor positivo em reais, com até duas casas decimais."];
        }

        if (errors.Count > 0)
        {
            return TypedResults.ValidationProblem(errors);
        }

        var cents = (long)(body.Amount * 100);
        var exchange = await ExecuteAsync(body.Pan, body.Ean, body.Quantity, cents, body.TerminalId, body.MerchantId, service, stans, clock, ct);
        var result = exchange.Result;
        return TypedResults.Ok(new AuthorizeV2Response(
            result.Approved,
            result.ResponseCode,
            result.ResponseText,
            result.AuthCode,
            exchange.Stan,
            new MoneyBreakdown("BRL", ToReais(result.TotalCents), ToReais(result.SubsidyCents), ToReais(result.CustomerPaysCents)),
            result.Rules,
            new IsoExchange(exchange.RequestIso, exchange.ResponseIso)));
    }

    internal static Results<Ok<DecodeHttpResponse>, ProblemHttpResult> Decode(DecodeHttpRequest body)
    {
        try
        {
            var message = IsoCodec.Unpack(body.Raw);
            var fields = message.Fields.Select(f => new DecodedField(f.Key, FieldSpecs.Get(f.Key).Name, f.Value)).ToList();
            return TypedResults.Ok(new DecodeHttpResponse(message.Mti, IsoCodec.BuildBitmap([.. message.Fields.Keys]), fields));
        }
        catch (IsoException ex)
        {
            return TypedResults.Problem(ex.Message, statusCode: StatusCodes.Status422UnprocessableEntity, title: "Mensagem ISO 8583 inválida");
        }
    }

    internal static async Task<Ok<CatalogResponse>> GetCatalogAsync(ICatalogRepository catalog, CancellationToken ct) =>
        TypedResults.Ok(new CatalogResponse(await catalog.ListProgramsAsync(ct), await catalog.ListProductsAsync(ct)));

    /// <summary>Fluxo comum às versões: monta a 0100 como um PDV, decodifica como o autorizador e devolve a 0110.</summary>
    private static async Task<IsoRoundTrip> ExecuteAsync(
        string pan, string ean, int quantity, long amountCents, string? terminalId, string? merchantId,
        AuthorizationService service, StanGenerator stans, TimeProvider clock, CancellationToken ct)
    {
        var request = new AuthorizationRequest(
            pan, ean, quantity, amountCents, terminalId ?? "PDV00001", merchantId ?? "FARMACIA0000001", stans.Next());
        var requestIso = IsoCodec.Pack(IsoAuthorizationMapper.BuildRequest(request, clock.GetLocalNow().DateTime));
        var incoming = IsoCodec.Unpack(requestIso);
        var result = await service.AuthorizeAsync(IsoAuthorizationMapper.ToRequest(incoming), ct);
        var responseIso = IsoCodec.Pack(IsoAuthorizationMapper.ToResponse(incoming, result));
        return new IsoRoundTrip(result, request.Stan, requestIso, responseIso);
    }

    private static decimal ToReais(long cents) => cents / 100m;

    private static Dictionary<string, string[]> Validate(string pan, string ean, int quantity, string? terminalId, string? merchantId)
    {
        var errors = new Dictionary<string, string[]>();
        if (pan is not { Length: >= 12 and <= 19 } || !pan.All(char.IsAsciiDigit))
        {
            errors["pan"] = ["Informe de 12 a 19 dígitos."];
        }

        if (ean is not { Length: 13 } || !ean.All(char.IsAsciiDigit))
        {
            errors["ean"] = ["O EAN deve ter 13 dígitos."];
        }

        if (quantity is < 1 or > 99)
        {
            errors["quantity"] = ["A quantidade deve estar entre 1 e 99."];
        }

        if (terminalId is { Length: > 8 })
        {
            errors["terminalId"] = ["O terminal tem no máximo 8 caracteres."];
        }

        if (merchantId is { Length: > 15 })
        {
            errors["merchantId"] = ["O estabelecimento tem no máximo 15 caracteres."];
        }

        return errors;
    }

    private sealed record IsoRoundTrip(AuthorizationResult Result, string Stan, string RequestIso, string ResponseIso);
}
