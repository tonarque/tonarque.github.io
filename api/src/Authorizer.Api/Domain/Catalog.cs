namespace Authorizer.Api.Domain;

public sealed record BenefitProgram(string Id, string Name, int DiscountPercent, int MonthlyLimit);

public sealed record Card(string Pan, string ProgramId, bool Active, int UsedThisMonth);

public sealed record Product(string Ean, string Name, long PriceCents, IReadOnlySet<string> Programs);

/// <summary>
/// Acesso aos cadastros usados na autorização. Em produção seria Oracle via Dapper;
/// aqui um repositório em memória com dados fictícios, idênticos aos do simulador do site.
/// </summary>
public interface ICatalogRepository
{
    ValueTask<Card?> FindCardAsync(string pan, CancellationToken cancellationToken);

    ValueTask<Product?> FindProductAsync(string ean, CancellationToken cancellationToken);

    ValueTask<BenefitProgram?> FindProgramAsync(string programId, CancellationToken cancellationToken);

    ValueTask<IReadOnlyList<Product>> ListProductsAsync(CancellationToken cancellationToken);

    ValueTask<IReadOnlyList<BenefitProgram>> ListProgramsAsync(CancellationToken cancellationToken);
}

public sealed class InMemoryCatalogRepository : ICatalogRepository
{
    private static readonly BenefitProgram[] Programs =
    [
        new("VIVA", "Programa Viva+", DiscountPercent: 60, MonthlyLimit: 4),
        new("CUIDAR", "Cuidar Sempre", DiscountPercent: 35, MonthlyLimit: 6),
    ];

    private static readonly Card[] Cards =
    [
        new("9990001234567890", "VIVA", Active: true, UsedThisMonth: 1),
        new("9990009876543210", "CUIDAR", Active: true, UsedThisMonth: 0),
        new("9990000000001111", "VIVA", Active: false, UsedThisMonth: 0),
    ];

    private static readonly Product[] Products =
    [
        new("7890000000017", "Losartana 50 mg · 30 comp.", 2890, new HashSet<string> { "VIVA", "CUIDAR" }),
        new("7890000000024", "Atorvastatina 20 mg · 30 comp.", 5490, new HashSet<string> { "VIVA" }),
        new("7890000000031", "Metformina 850 mg · 30 comp.", 1590, new HashSet<string> { "VIVA", "CUIDAR" }),
        new("7890000000048", "Dipirona 1 g · 10 comp.", 1290, new HashSet<string>()),
    ];

    private readonly Dictionary<string, Card> _cards = Cards.ToDictionary(c => c.Pan);
    private readonly Dictionary<string, Product> _products = Products.ToDictionary(p => p.Ean);
    private readonly Dictionary<string, BenefitProgram> _programs = Programs.ToDictionary(p => p.Id);

    public ValueTask<Card?> FindCardAsync(string pan, CancellationToken cancellationToken) =>
        ValueTask.FromResult(_cards.GetValueOrDefault(pan));

    public ValueTask<Product?> FindProductAsync(string ean, CancellationToken cancellationToken) =>
        ValueTask.FromResult(_products.GetValueOrDefault(ean));

    public ValueTask<BenefitProgram?> FindProgramAsync(string programId, CancellationToken cancellationToken) =>
        ValueTask.FromResult(_programs.GetValueOrDefault(programId));

    public ValueTask<IReadOnlyList<Product>> ListProductsAsync(CancellationToken cancellationToken) =>
        ValueTask.FromResult<IReadOnlyList<Product>>(Products);

    public ValueTask<IReadOnlyList<BenefitProgram>> ListProgramsAsync(CancellationToken cancellationToken) =>
        ValueTask.FromResult<IReadOnlyList<BenefitProgram>>(Programs);
}
