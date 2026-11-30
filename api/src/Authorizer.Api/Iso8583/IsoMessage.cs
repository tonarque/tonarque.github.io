namespace Authorizer.Api.Iso8583;

public sealed class IsoException(string message) : Exception(message);

/// <summary>Mensagem ISO 8583: MTI e campos ordenados pelo número do DE.</summary>
public sealed class IsoMessage
{
    private readonly SortedDictionary<int, string> _fields = [];

    public IsoMessage(string mti)
    {
        if (mti.Length != 4 || !mti.All(char.IsAsciiDigit))
        {
            throw new IsoException("MTI deve ter 4 dígitos");
        }

        Mti = mti;
    }

    public string Mti { get; }

    public IReadOnlyDictionary<int, string> Fields => _fields;

    public IsoMessage Set(int id, string value)
    {
        _fields[id] = value;
        return this;
    }

    public string? Get(int id) => _fields.TryGetValue(id, out var value) ? value : null;

    public string Require(int id) => Get(id) ?? throw new IsoException($"Campo {id} obrigatório ausente");
}
