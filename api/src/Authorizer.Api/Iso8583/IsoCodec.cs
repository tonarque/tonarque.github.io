using System.Globalization;
using System.Text;

namespace Authorizer.Api.Iso8583;

/// <summary>Empacota e desempacota mensagens ISO 8583 em ASCII, com bitmap hexadecimal.</summary>
public static class IsoCodec
{
    private const int BitmapHexLength = 16;

    public static string Pack(IsoMessage message)
    {
        ArgumentNullException.ThrowIfNull(message);
        var ids = message.Fields.Keys.ToArray();
        var builder = new StringBuilder(message.Mti, capacity: 256);
        builder.Append(BuildBitmap(ids));
        foreach (var id in ids)
        {
            EncodeField(builder, FieldSpecs.Get(id), message.Fields[id]);
        }

        return builder.ToString();
    }

    public static IsoMessage Unpack(string raw)
    {
        ArgumentNullException.ThrowIfNull(raw);
        if (raw.Length < 4 + BitmapHexLength)
        {
            throw new IsoException("Mensagem curta demais");
        }

        var span = raw.AsSpan();
        var message = new IsoMessage(raw[..4]);
        var pos = 4;
        var ids = ParseBitmap(span.Slice(pos, BitmapHexLength), offset: 0);
        pos += BitmapHexLength;
        if (ids.Count > 0 && ids[0] == 1)
        {
            if (span.Length < pos + BitmapHexLength)
            {
                throw new IsoException("Bitmap secundário ausente");
            }

            ids.AddRange(ParseBitmap(span.Slice(pos, BitmapHexLength), offset: 64));
            pos += BitmapHexLength;
        }

        foreach (var id in ids.Where(i => i != 1))
        {
            var spec = FieldSpecs.Get(id);
            int length;
            if (spec.Format == FieldFormat.Fixed)
            {
                length = spec.Length;
            }
            else
            {
                var prefix = spec.Format == FieldFormat.LlVar ? 2 : 3;
                var header = Take(span, ref pos, prefix);
                if (!int.TryParse(header, NumberStyles.None, CultureInfo.InvariantCulture, out length) || length > spec.Length)
                {
                    throw new IsoException($"Tamanho inválido no campo {id}");
                }
            }

            var value = Take(span, ref pos, length).ToString();
            message.Set(id, spec.Format == FieldFormat.Fixed && !spec.Numeric ? value.TrimEnd() : value);
        }

        if (pos != span.Length)
        {
            throw new IsoException("Bytes sobrando após o último campo");
        }

        return message;
    }

    public static string BuildBitmap(IReadOnlyCollection<int> fieldIds)
    {
        ArgumentNullException.ThrowIfNull(fieldIds);
        var secondary = fieldIds.Any(id => id > 64);
        var bits = new bool[secondary ? 128 : 64];
        foreach (var id in fieldIds)
        {
            if (id is < 2 or > 128)
            {
                throw new IsoException($"Campo {id} fora do intervalo 2–128");
            }

            bits[id - 1] = true;
        }

        bits[0] = secondary;
        var hex = new StringBuilder(bits.Length / 4);
        for (var i = 0; i < bits.Length; i += 4)
        {
            var nibble = (bits[i] ? 8 : 0) | (bits[i + 1] ? 4 : 0) | (bits[i + 2] ? 2 : 0) | (bits[i + 3] ? 1 : 0);
            hex.Append("0123456789ABCDEF"[nibble]);
        }

        return hex.ToString();
    }

    private static List<int> ParseBitmap(ReadOnlySpan<char> hex, int offset)
    {
        var ids = new List<int>();
        for (var n = 0; n < hex.Length; n++)
        {
            var nibble = HexValue(hex[n]);
            for (var b = 0; b < 4; b++)
            {
                if ((nibble & (8 >> b)) != 0)
                {
                    ids.Add(offset + (n * 4) + b + 1);
                }
            }
        }

        return ids;
    }

    private static int HexValue(char c) => c switch
    {
        >= '0' and <= '9' => c - '0',
        >= 'A' and <= 'F' => c - 'A' + 10,
        >= 'a' and <= 'f' => c - 'a' + 10,
        _ => throw new IsoException("Bitmap inválido"),
    };

    private static ReadOnlySpan<char> Take(ReadOnlySpan<char> span, ref int pos, int count)
    {
        if (pos + count > span.Length)
        {
            throw new IsoException("Mensagem truncada");
        }

        var slice = span.Slice(pos, count);
        pos += count;
        return slice;
    }

    private static void EncodeField(StringBuilder builder, FieldSpec spec, string value)
    {
        if (spec.Numeric && !value.All(char.IsAsciiDigit))
        {
            throw new IsoException($"Campo {spec.Id} aceita apenas dígitos");
        }

        if (value.Length > spec.Length)
        {
            throw new IsoException($"Campo {spec.Id} excede {spec.Length} caracteres");
        }

        switch (spec.Format)
        {
            case FieldFormat.Fixed:
                builder.Append(spec.Numeric ? value.PadLeft(spec.Length, '0') : value.PadRight(spec.Length, ' '));
                break;
            case FieldFormat.LlVar:
                builder.Append(value.Length.ToString("D2", CultureInfo.InvariantCulture)).Append(value);
                break;
            case FieldFormat.LllVar:
                builder.Append(value.Length.ToString("D3", CultureInfo.InvariantCulture)).Append(value);
                break;
            default:
                throw new IsoException($"Formato desconhecido no campo {spec.Id}");
        }
    }
}
