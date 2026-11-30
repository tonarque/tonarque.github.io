using System.Buffers;
using System.Buffers.Binary;
using System.Text;

namespace Authorizer.Api.Iso8583;

/// <summary>
/// Enquadramento das mensagens no socket: cabeçalho de 2 bytes (big-endian) com o tamanho,
/// seguido do corpo ASCII. É o formato mais comum em links ISO 8583 sobre TCP.
/// </summary>
public static class IsoFraming
{
    public const int MaxFrameLength = 8192;

    /// <summary>Lê um quadro completo; retorna null quando o cliente fecha a conexão.</summary>
    public static async ValueTask<string?> ReadFrameAsync(Stream stream, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(stream);
        var header = new byte[2];
        var read = await stream.ReadAtLeastAsync(header, 2, throwOnEndOfStream: false, cancellationToken).ConfigureAwait(false);
        if (read == 0)
        {
            return null;
        }

        if (read < 2)
        {
            throw new IsoException("Cabeçalho incompleto");
        }

        var length = BinaryPrimitives.ReadUInt16BigEndian(header);
        if (length is 0 or > MaxFrameLength)
        {
            throw new IsoException($"Tamanho de quadro inválido: {length}");
        }

        var buffer = ArrayPool<byte>.Shared.Rent(length);
        try
        {
            await stream.ReadExactlyAsync(buffer.AsMemory(0, length), cancellationToken).ConfigureAwait(false);
            return Encoding.ASCII.GetString(buffer, 0, length);
        }
        finally
        {
            ArrayPool<byte>.Shared.Return(buffer);
        }
    }

    public static async ValueTask WriteFrameAsync(Stream stream, string message, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(stream);
        ArgumentNullException.ThrowIfNull(message);
        var body = Encoding.ASCII.GetBytes(message);
        if (body.Length > MaxFrameLength)
        {
            throw new IsoException("Mensagem maior que o quadro máximo");
        }

        var frame = new byte[body.Length + 2];
        BinaryPrimitives.WriteUInt16BigEndian(frame, (ushort)body.Length);
        body.CopyTo(frame, 2);
        await stream.WriteAsync(frame, cancellationToken).ConfigureAwait(false);
        await stream.FlushAsync(cancellationToken).ConfigureAwait(false);
    }
}
