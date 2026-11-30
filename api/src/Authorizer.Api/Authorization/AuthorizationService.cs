using System.Diagnostics;
using Authorizer.Api.Domain;
using Authorizer.Api.Rules;
using Authorizer.Api.Telemetry;

namespace Authorizer.Api.Authorization;

public sealed partial class AuthorizationService
{
    private readonly ICatalogRepository _catalog;
    private readonly IAuthorizationRule[] _rules;
    private readonly ILogger<AuthorizationService> _logger;

    public AuthorizationService(ICatalogRepository catalog, IEnumerable<IAuthorizationRule> rules, ILogger<AuthorizationService> logger)
    {
        _catalog = catalog;
        _rules = [.. rules.OrderBy(r => r.Order)];
        _logger = logger;
    }

    public async Task<AuthorizationResult> AuthorizeAsync(AuthorizationRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);
        var started = Stopwatch.GetTimestamp();
        using var activity = AuthorizerTelemetry.Source.StartActivity("authorize");
        activity?.SetTag("iso.stan", request.Stan);
        activity?.SetTag("iso.terminal", request.TerminalId);

        // Cartão e produto são consultas independentes: rodam em paralelo para reduzir a latência.
        var cardTask = _catalog.FindCardAsync(request.Pan, cancellationToken).AsTask();
        var productTask = _catalog.FindProductAsync(request.Ean, cancellationToken).AsTask();
        await Task.WhenAll(cardTask, productTask).ConfigureAwait(false);
        var card = await cardTask.ConfigureAwait(false);
        var product = await productTask.ConfigureAwait(false);
        var program = card is null ? null : await _catalog.FindProgramAsync(card.ProgramId, cancellationToken).ConfigureAwait(false);

        var context = new AuthorizationContext(request, card, product, program);
        var responseCode = ResponseCodes.Approved;
        var outcomes = new List<RuleOutcome>(_rules.Length);
        foreach (var rule in _rules)
        {
            if (responseCode != ResponseCodes.Approved)
            {
                outcomes.Add(new RuleOutcome(rule.Name, RuleStatus.Skip, "Não avaliada"));
                continue;
            }

            var failure = rule.Evaluate(context);
            if (failure is null)
            {
                outcomes.Add(new RuleOutcome(rule.Name, RuleStatus.Ok, "OK"));
            }
            else
            {
                responseCode = rule.DeclineCode;
                outcomes.Add(new RuleOutcome(rule.Name, RuleStatus.Fail, failure));
            }
        }

        var approved = responseCode == ResponseCodes.Approved;
        var total = request.AmountCents;
        var subsidy = approved && program is not null
            ? (long)Math.Round(total * program.DiscountPercent / 100m, MidpointRounding.AwayFromZero)
            : 0;
        var customerPays = approved ? total - subsidy : 0;
        var result = new AuthorizationResult(
            approved,
            responseCode,
            ResponseCodes.Describe(responseCode),
            approved ? AuthCode.For(request.Pan, request.Stan) : null,
            total,
            subsidy,
            customerPays,
            outcomes);

        var elapsedMs = Stopwatch.GetElapsedTime(started).TotalMilliseconds;
        var tag = new KeyValuePair<string, object?>("response_code", responseCode);
        AuthorizerTelemetry.Authorizations.Add(1, tag);
        AuthorizerTelemetry.Duration.Record(elapsedMs, tag);
        activity?.SetTag("iso.response_code", responseCode);
        LogAuthorized(_logger, request.Stan, request.TerminalId, responseCode, elapsedMs);
        return result;
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Autorização STAN {Stan} terminal {Terminal}: DE39={ResponseCode} em {ElapsedMs:F2} ms")]
    private static partial void LogAuthorized(ILogger logger, string stan, string terminal, string responseCode, double elapsedMs);
}
