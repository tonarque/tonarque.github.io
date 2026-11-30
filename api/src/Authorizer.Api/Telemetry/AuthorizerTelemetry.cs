using System.Diagnostics;
using System.Diagnostics.Metrics;

namespace Authorizer.Api.Telemetry;

/// <summary>
/// Traces e métricas nativos do .NET. Qualquer coletor OpenTelemetry (Datadog Agent, Grafana Alloy)
/// pode exportá-los assinando a fonte "Authorizer".
/// </summary>
public static class AuthorizerTelemetry
{
    public const string Name = "Authorizer";

    public static readonly ActivitySource Source = new(Name);

    private static readonly Meter Meter = new(Name);

    public static readonly Counter<long> Authorizations =
        Meter.CreateCounter<long>("authorizer.authorizations", unit: "{authorization}", description: "Autorizações processadas, por código de resposta");

    public static readonly Histogram<double> Duration =
        Meter.CreateHistogram<double>("authorizer.authorization.duration", unit: "ms", description: "Tempo de decisão da autorização");

    public static readonly UpDownCounter<long> OpenConnections =
        Meter.CreateUpDownCounter<long>("authorizer.iso.connections", unit: "{connection}", description: "Conexões ISO 8583 abertas");
}
