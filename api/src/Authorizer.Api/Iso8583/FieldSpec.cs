namespace Authorizer.Api.Iso8583;

public enum FieldFormat
{
    Fixed,
    LlVar,
    LllVar,
}

/// <summary>Especificação de um data element (DE) ISO 8583.</summary>
/// <param name="Length">Tamanho fixo ou tamanho máximo para campos variáveis.</param>
public sealed record FieldSpec(int Id, string Name, FieldFormat Format, int Length, bool Numeric);

/// <summary>
/// Subconjunto de campos ISO 8583:1987 (representação ASCII) usado pelo autorizador.
/// Mantido em sincronia com web/src/lib/iso8583.ts.
/// </summary>
public static class FieldSpecs
{
    public static readonly IReadOnlyDictionary<int, FieldSpec> All = new FieldSpec[]
    {
        new(2, "PAN (número do cartão)", FieldFormat.LlVar, 19, Numeric: true),
        new(3, "Código de processamento", FieldFormat.Fixed, 6, Numeric: true),
        new(4, "Valor da transação (centavos)", FieldFormat.Fixed, 12, Numeric: true),
        new(7, "Data e hora de transmissão", FieldFormat.Fixed, 10, Numeric: true),
        new(11, "STAN (número de rastreio)", FieldFormat.Fixed, 6, Numeric: true),
        new(12, "Hora local", FieldFormat.Fixed, 6, Numeric: true),
        new(13, "Data local", FieldFormat.Fixed, 4, Numeric: true),
        new(37, "RRN (referência de recuperação)", FieldFormat.Fixed, 12, Numeric: false),
        new(38, "Código de autorização", FieldFormat.Fixed, 6, Numeric: false),
        new(39, "Código de resposta", FieldFormat.Fixed, 2, Numeric: false),
        new(41, "Terminal", FieldFormat.Fixed, 8, Numeric: false),
        new(42, "Estabelecimento", FieldFormat.Fixed, 15, Numeric: false),
        new(48, "Dados adicionais (produto)", FieldFormat.LllVar, 999, Numeric: false),
        new(49, "Moeda", FieldFormat.Fixed, 3, Numeric: true),
        new(54, "Valores adicionais (subsídio)", FieldFormat.LllVar, 120, Numeric: false),
    }.ToDictionary(s => s.Id);

    public static FieldSpec Get(int id) =>
        All.TryGetValue(id, out var spec) ? spec : throw new IsoException($"Campo {id} não suportado");
}
