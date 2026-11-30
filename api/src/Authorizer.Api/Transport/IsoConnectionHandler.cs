using Authorizer.Api.Authorization;
using Authorizer.Api.Iso8583;

namespace Authorizer.Api.Transport;

/// <summary>
/// Atende uma conexão ISO 8583: lê quadros em loop, autoriza e responde na mesma conexão.
/// Independe de TcpClient para poder ser testado com qualquer Stream.
/// </summary>
public sealed partial class IsoConnectionHandler(AuthorizationService service, ILogger<IsoConnectionHandler> logger)
{
    public async Task HandleAsync(Stream stream, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(stream);
        while (await IsoFraming.ReadFrameAsync(stream, cancellationToken).ConfigureAwait(false) is { } raw)
        {
            var reply = await ProcessAsync(raw, cancellationToken).ConfigureAwait(false);
            await IsoFraming.WriteFrameAsync(stream, IsoCodec.Pack(reply), cancellationToken).ConfigureAwait(false);
        }
    }

    internal async Task<IsoMessage> ProcessAsync(string raw, CancellationToken cancellationToken)
    {
        IsoMessage? request = null;
        try
        {
            request = IsoCodec.Unpack(raw);
            var domainRequest = IsoAuthorizationMapper.ToRequest(request);
            var result = await service.AuthorizeAsync(domainRequest, cancellationToken).ConfigureAwait(false);
            return IsoAuthorizationMapper.ToResponse(request, result);
        }
        catch (IsoException ex)
        {
            LogInvalidMessage(logger, ex.Message);
            return IsoAuthorizationMapper.FormatError(request?.Get(11));
        }
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Mensagem ISO 8583 inválida: {Reason}")]
    private static partial void LogInvalidMessage(ILogger logger, string reason);
}
