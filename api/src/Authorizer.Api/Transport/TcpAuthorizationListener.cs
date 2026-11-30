using System.Net;
using System.Net.Sockets;
using Authorizer.Api.Telemetry;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Microsoft.Extensions.Options;

namespace Authorizer.Api.Transport;

public sealed class IsoListenerOptions
{
    public const string Section = "IsoListener";

    public bool Enabled { get; set; } = true;

    public int Port { get; set; } = 8583;

    public int MaxConcurrentConnections { get; set; } = 500;
}

/// <summary>Estado do listener, compartilhado com o health check de prontidão.</summary>
public sealed class ListenerState
{
    private volatile bool _listening;

    public bool Listening
    {
        get => _listening;
        set => _listening = value;
    }
}

/// <summary>
/// Servidor TCP assíncrono que recebe mensagens ISO 8583 dos PDVs.
/// Cada conexão roda em sua própria tarefa; um semáforo limita as conexões simultâneas.
/// </summary>
public sealed partial class TcpAuthorizationListener(
    IOptions<IsoListenerOptions> options,
    IsoConnectionHandler handler,
    ListenerState state,
    ILogger<TcpAuthorizationListener> logger) : BackgroundService
{
    private readonly IsoListenerOptions _options = options.Value;

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!_options.Enabled)
        {
            return;
        }

        using var slots = new SemaphoreSlim(_options.MaxConcurrentConnections);
        var listener = new TcpListener(IPAddress.Any, _options.Port);
        listener.Start();
        state.Listening = true;
        LogStarted(logger, _options.Port);
        try
        {
            while (!stoppingToken.IsCancellationRequested)
            {
                await slots.WaitAsync(stoppingToken).ConfigureAwait(false);
                var client = await listener.AcceptTcpClientAsync(stoppingToken).ConfigureAwait(false);
                _ = ServeAsync(client, slots, stoppingToken);
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            // Encerramento normal do host.
        }
        finally
        {
            state.Listening = false;
            listener.Stop();
        }
    }

    private async Task ServeAsync(TcpClient client, SemaphoreSlim slots, CancellationToken stoppingToken)
    {
        AuthorizerTelemetry.OpenConnections.Add(1);
        try
        {
            using (client)
            {
                client.NoDelay = true;
                var stream = client.GetStream();
                await using (stream.ConfigureAwait(false))
                {
                    await handler.HandleAsync(stream, stoppingToken).ConfigureAwait(false);
                }
            }
        }
        catch (Exception ex) when (ex is IOException or SocketException or OperationCanceledException or Iso8583.IsoException)
        {
            LogConnectionClosed(logger, ex.Message);
        }
        finally
        {
            AuthorizerTelemetry.OpenConnections.Add(-1);
            slots.Release();
        }
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Listener ISO 8583 aguardando conexões na porta {Port}")]
    private static partial void LogStarted(ILogger logger, int port);

    [LoggerMessage(Level = LogLevel.Debug, Message = "Conexão ISO 8583 encerrada: {Reason}")]
    private static partial void LogConnectionClosed(ILogger logger, string reason);
}

public sealed class ListenerHealthCheck(ListenerState state, IOptions<IsoListenerOptions> options) : IHealthCheck
{
    public Task<HealthCheckResult> CheckHealthAsync(HealthCheckContext context, CancellationToken cancellationToken = default) =>
        Task.FromResult(!options.Value.Enabled || state.Listening
            ? HealthCheckResult.Healthy("Listener ISO 8583 pronto")
            : HealthCheckResult.Unhealthy("Listener ISO 8583 ainda não está aceitando conexões"));
}
