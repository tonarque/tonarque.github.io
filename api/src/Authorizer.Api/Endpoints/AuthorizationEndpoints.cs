using Authorizer.Api.Authorization;
using Authorizer.Api.Domain;
using Authorizer.Api.Iso8583;

namespace Authorizer.Api.Endpoints;

public sealed record AuthorizeHttpRequest(string Pan, string Ean, int Quantity, long AmountCents, string? TerminalId, string? MerchantId);

public sealed record AuthorizeHttpResponse(AuthorizationResult Result, string RequestIso, string ResponseIso);

public sealed record DecodeHttpRequest(string Raw);

public sealed record DecodedField(int Id, string Name, string Value);

public sealed record DecodeHttpResponse(string Mti, string Bitmap, IReadOnlyList<DecodedField> Fields);

public static class AuthorizationEndpoints
{
    public static IEndpointRouteBuilder MapAuthorizationEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api");

        // Mesmo fluxo do simulador do site: monta a 0100 como um PDV, decodifica como o autorizador e devolve a 0110.
        api.MapPost("/authorizations", async (AuthorizeHttpRequest body, AuthorizationService service, StanGenerator stans, TimeProvider clock, CancellationToken ct) =>
        {
            var errors = Validate(body);
            if (errors.Count > 0)
            {
                return Results.ValidationProblem(errors);
            }

            var request = new AuthorizationRequest(
                body.Pan, body.Ean, body.Quantity, body.AmountCents,
                body.TerminalId ?? "PDV00001", body.MerchantId ?? "FARMACIA0000001", stans.Next());
            var requestIso = IsoCodec.Pack(IsoAuthorizationMapper.BuildRequest(request, clock.GetLocalNow().DateTime));
            var incoming = IsoCodec.Unpack(requestIso);
            var result = await service.AuthorizeAsync(IsoAuthorizationMapper.ToRequest(incoming), ct);
            var responseIso = IsoCodec.Pack(IsoAuthorizationMapper.ToResponse(incoming, result));
            return Results.Ok(new AuthorizeHttpResponse(result, requestIso, responseIso));
        })
        .WithName("Authorize");

        api.MapPost("/iso8583/decode", (DecodeHttpRequest body) =>
        {
            try
            {
                var message = IsoCodec.Unpack(body.Raw);
                var fields = message.Fields.Select(f => new DecodedField(f.Key, FieldSpecs.Get(f.Key).Name, f.Value)).ToList();
                return Results.Ok(new DecodeHttpResponse(message.Mti, IsoCodec.BuildBitmap([.. message.Fields.Keys]), fields));
            }
            catch (IsoException ex)
            {
                return Results.Problem(ex.Message, statusCode: StatusCodes.Status422UnprocessableEntity, title: "Mensagem ISO 8583 inválida");
            }
        })
        .WithName("DecodeIso8583");

        api.MapGet("/catalog", async (ICatalogRepository catalog, CancellationToken ct) =>
            Results.Ok(new
            {
                Programs = await catalog.ListProgramsAsync(ct),
                Products = await catalog.ListProductsAsync(ct),
            }))
        .WithName("Catalog");

        return app;
    }

    private static Dictionary<string, string[]> Validate(AuthorizeHttpRequest body)
    {
        var errors = new Dictionary<string, string[]>();
        if (body.Pan is not { Length: >= 12 and <= 19 } || !body.Pan.All(char.IsAsciiDigit))
        {
            errors["pan"] = ["Informe de 12 a 19 dígitos."];
        }

        if (body.Ean is not { Length: 13 } || !body.Ean.All(char.IsAsciiDigit))
        {
            errors["ean"] = ["O EAN deve ter 13 dígitos."];
        }

        if (body.Quantity is < 1 or > 99)
        {
            errors["quantity"] = ["A quantidade deve estar entre 1 e 99."];
        }

        if (body.AmountCents is <= 0 or > 999_999_999_999)
        {
            errors["amountCents"] = ["Valor em centavos inválido."];
        }

        if (body.TerminalId is { Length: > 8 })
        {
            errors["terminalId"] = ["O terminal tem no máximo 8 caracteres."];
        }

        if (body.MerchantId is { Length: > 15 })
        {
            errors["merchantId"] = ["O estabelecimento tem no máximo 15 caracteres."];
        }

        return errors;
    }
}
