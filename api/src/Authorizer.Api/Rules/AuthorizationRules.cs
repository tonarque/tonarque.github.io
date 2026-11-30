using Authorizer.Api.Authorization;
using Authorizer.Api.Domain;

namespace Authorizer.Api.Rules;

public sealed record AuthorizationContext(AuthorizationRequest Request, Card? Card, Product? Product, BenefitProgram? Program);

/// <summary>
/// Regra de autorização plugável. As regras são registradas no contêiner de DI e avaliadas por ordem;
/// a primeira que recusa define o código de resposta (DE39). Papel semelhante ao de um motor como o Code Effects,
/// em versão mínima e sem dependências.
/// </summary>
public interface IAuthorizationRule
{
    int Order { get; }

    string Name { get; }

    string DeclineCode { get; }

    /// <returns>null quando a regra passa; caso contrário, o motivo da recusa.</returns>
    string? Evaluate(AuthorizationContext context);
}

public sealed class CardRegisteredRule : IAuthorizationRule
{
    public int Order => 10;

    public string Name => "Cartão cadastrado";

    public string DeclineCode => ResponseCodes.InvalidCard;

    public string? Evaluate(AuthorizationContext context) =>
        context.Card is null ? "Cartão não encontrado na base" : null;
}

public sealed class CardActiveRule : IAuthorizationRule
{
    public int Order => 20;

    public string Name => "Cartão ativo";

    public string DeclineCode => ResponseCodes.RestrictedCard;

    public string? Evaluate(AuthorizationContext context) =>
        context.Card is { Active: true } ? null : "Cartão bloqueado pelo programa";
}

public sealed class ProductCoveredRule : IAuthorizationRule
{
    public int Order => 30;

    public string Name => "Produto coberto";

    public string DeclineCode => ResponseCodes.NotPermitted;

    public string? Evaluate(AuthorizationContext context) =>
        context.Product is not null && context.Card is not null && context.Product.Programs.Contains(context.Card.ProgramId)
            ? null
            : "Produto fora da lista do programa";
}

public sealed class MonthlyLimitRule : IAuthorizationRule
{
    public int Order => 40;

    public string Name => "Limite mensal";

    public string DeclineCode => ResponseCodes.LimitExceeded;

    public string? Evaluate(AuthorizationContext context)
    {
        var limit = context.Program?.MonthlyLimit ?? 0;
        var used = context.Card?.UsedThisMonth ?? 0;
        return used + context.Request.Quantity <= limit ? null : $"Já usou {used} de {limit} unidades no mês";
    }
}

public sealed class AmountMatchesPriceRule : IAuthorizationRule
{
    public int Order => 50;

    public string Name => "Valor confere";

    public string DeclineCode => ResponseCodes.InvalidAmount;

    public string? Evaluate(AuthorizationContext context) =>
        context.Product is not null && context.Request.AmountCents == context.Product.PriceCents * context.Request.Quantity
            ? null
            : "Valor diferente do preço cadastrado";
}
