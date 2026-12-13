using System.Globalization;
using System.Net;
using System.Text.Json;
using System.Text.Json.Nodes;
using Alinea.Api.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;
using static Alinea.Api.Tests.FinanceTests;

namespace Alinea.Api.Tests;

// Characterization only: exercise the existing HTTP API against synthetic PostgreSQL.
public sealed class FinancialIntegrityDiagnosticTests
{
    private static Guid Id(JsonNode row) => row["id"]!.GetValue<Guid>();
    private static Guid Version(JsonNode row) => row["version"]!.GetValue<Guid>();
    private static Task<JsonNode> Get(HttpClient client, string path) => Read(client, path);
    private static async Task<JsonNode> Read(HttpClient client, string path)
    {
        var response = await client.GetAsync("/api/finance/" + path);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await Json(response);
    }
    private static object Payment(JsonNode card, JsonNode account, string amount, Guid? key = null) => new {
        requestId = key ?? Guid.NewGuid(), kind = "card_payment", cardId = Id(card), accountId = Id(account),
        categoryId = (Guid?)null, amount, date = "2026-11-10", description = "Pago sintético" };
    private static object Cancellation(JsonNode row) => new { requestId = Guid.NewGuid(), version = Version(row), reason = "Corrección sintética" };
    private static async Task<(JsonNode Account, JsonNode Card, JsonNode Category)> Setup(HttpClient client)
    {
        var bank = await Create(client, "banks", new { name = "Banco sintético 03.2A" });
        var account = await Create(client, "accounts", AccountBody("Cuenta sintética", Id(bank), "1000.00"));
        var category = await Create(client, "categories", new { name = "Consumo sintético", kind = "expense" });
        var card = await Create(client, "cards", new { requestId = Guid.NewGuid(), name = "Crédito sintético", kind = "credit",
            openingDate = "2026-11-10", initialDebt = "300.00", creditLimit = "1000.00", closingDay = 20, paymentDay = 5 });
        return (account, card, category);
    }

    [Fact]
    public async Task Bank_purchase_two_payments_and_reversal_expose_cash_and_consumption_separately()
    {
        await using var factory = new AuthFactory(); await factory.ResetAsync();
        using var client = await User(factory, "+999000000101"); var s = await Setup(client);
        await Create(client, "commitments", new { requestId = Guid.NewGuid(), name = "Pendiente sintético", kind = "expense",
            categoryId = Id(s.Category), amount = "25.00", frequency = "once", nextDate = "2026-11-10" });
        var checkpoints = new List<object>();
        async Task Check(string step, string balance, string debt, string credit, string expense, string outflow, string estimate, int total)
        {
            var account = await Get(client, "accounts/" + Id(s.Account)); var card = await Get(client, "cards/" + Id(s.Card));
            var ledger = await Get(client, "transactions?from=2026-11-10&to=2026-11-10&pageSize=100");
            var forecast = await Get(client, "commitments/pending?from=2026-11-10&to=2026-11-10");
            // Diagnostic projection from returned rows, not an existing API outflow metric.
            var cashOut = ledger["items"]!.AsArray().Where(x => !x!["isVoided"]!.GetValue<bool>() && x["accountId"]?.GetValue<Guid>() == Id(s.Account)
                && x["kind"]!.GetValue<string>() != "income").Sum(x => decimal.Parse(x!["amount"]!.GetValue<string>(), CultureInfo.InvariantCulture));
            var expected = new { balance, debt, credit, expense, outflow, estimate, total };
            var actual = new { balance = account["currentBalance"]!.GetValue<string>(), debt = card["currentDebt"]!.GetValue<string>(),
                credit = card["availableCredit"]!.GetValue<string>(), expense = ledger["expense"]!.GetValue<string>(),
                outflow = cashOut.ToString("0.00", CultureInfo.InvariantCulture), estimate = forecast["estimatedAvailable"]!.GetValue<string>(), total = ledger["total"]!.GetValue<int>() };
            Assert.Equal(expected, actual); Assert.Equal("0.00", ledger["income"]!.GetValue<string>());
            Assert.Null(ledger["outflow"]); Assert.Equal(balance, forecast["actualAvailable"]!.GetValue<string>());
            checkpoints.Add(new { step, expected, actual });
        }
        await Check("Aperturas y pendiente de 25", "1000.00", "300.00", "700.00", "0.00", "0.00", "975.00", 0);
        await Create(client, "transactions", new { requestId = Guid.NewGuid(), kind = "expense", cardId = Id(s.Card), accountId = (Guid?)null,
            categoryId = Id(s.Category), amount = "120.00", date = "2026-11-10", description = "Compra sintética" });
        await Check("Compra de 120", "1000.00", "420.00", "580.00", "120.00", "0.00", "975.00", 1);
        var first = await Create(client, "transactions", Payment(s.Card, s.Account, "100.00"));
        await Check("Primer pago de 100", "900.00", "320.00", "680.00", "120.00", "100.00", "875.00", 2);
        var body = Payment(s.Card, s.Account, "50.00"); var second = await Create(client, "transactions", body);
        await Check("Segundo pago de 50", "850.00", "270.00", "730.00", "120.00", "150.00", "825.00", 3);
        Assert.True(JsonNode.DeepEquals(second, await Json(await Write(client, "/api/finance/transactions", body))));
        Assert.Equal(3, (await Get(client, "transactions"))["total"]!.GetValue<int>());
        Assert.Equal(2, (await Get(client, "transactions?kind=card_payment"))["total"]!.GetValue<int>());
        Assert.Equal(2, (await Get(client, "transactions?accountId=" + Id(s.Account)))["total"]!.GetValue<int>());
        var firstPath = "/api/finance/transactions/" + Id(first); var cancellation = Cancellation(first);
        Assert.Equal(HttpStatusCode.OK, (await Write(client, firstPath + "/void", cancellation)).StatusCode);
        await Check("Anular primer pago", "950.00", "370.00", "630.00", "120.00", "50.00", "925.00", 3);
        Assert.Equal(HttpStatusCode.OK, (await Write(client, firstPath + "/void", cancellation)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await Write(client, firstPath + "/void", Cancellation(first))).StatusCode);
        var detail = await Get(client, "transactions/" + Id(first)); Assert.True(detail["transaction"]!["isVoided"]!.GetValue<bool>());
        Assert.Equal(2, detail["revisions"]!.AsArray().Count);
        Assert.Equal(HttpStatusCode.OK, (await Write(client, "/api/finance/transactions/" + Id(second) + "/void", Cancellation(second))).StatusCode);
        await Check("Anular segundo pago", "1000.00", "420.00", "580.00", "120.00", "0.00", "975.00", 3);
        var output = Environment.GetEnvironmentVariable("ALINEA_DIAGNOSTIC_EVIDENCE");
        if (output is not null) await File.WriteAllTextAsync(output, JsonSerializer.Serialize(new { synthetic = true, outflowIsDiagnosticProjection = true, checkpoints }, new JsonSerializerOptions { WriteIndented = true }));
    }

    [Fact]
    public async Task Different_request_keys_allow_semantic_duplicates_and_overpayment()
    {
        await using var factory = new AuthFactory(); await factory.ResetAsync();
        using var client = await User(factory, "+999000000101"); var s = await Setup(client);
        var replies = await Task.WhenAll(Enumerable.Range(0, 2).Select(_ => Write(client, "/api/finance/transactions", Payment(s.Card, s.Account, "200.00"))));
        Assert.All(replies, r => Assert.Equal(HttpStatusCode.Created, r.StatusCode));
        Assert.Equal("600.00", (await Get(client, "accounts/" + Id(s.Account)))["currentBalance"]!.GetValue<string>());
        var card = await Get(client, "cards/" + Id(s.Card)); Assert.Equal("-100.00", card["currentDebt"]!.GetValue<string>());
        Assert.Equal("1100.00", card["availableCredit"]!.GetValue<string>());
        Assert.Equal("0.00", (await Get(client, "transactions"))["expense"]!.GetValue<string>());
        Assert.Equal(2, (await Get(client, "transactions"))["total"]!.GetValue<int>());
    }

    [Fact]
    public async Task Audit_failure_rolls_back_payment_creation_and_void_including_request_and_revision()
    {
        await using var factory = new AuthFactory(); await factory.ResetAsync();
        using var client = await User(factory, "+999000000101"); var s = await Setup(client);
        using var scope = factory.Services.CreateScope(); var db = scope.ServiceProvider.GetRequiredService<AlineaDbContext>();
        async Task RejectAudit() => await db.Database.ExecuteSqlRawAsync("""
            CREATE FUNCTION diagnostic_reject_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Synthetic diagnostic failure'; END $$;
            CREATE TRIGGER diagnostic_audit_failure BEFORE INSERT ON "TRANSACTION_REVISIONS" FOR EACH ROW EXECUTE FUNCTION diagnostic_reject_audit();
            """);
        async Task RestoreAudit() => await db.Database.ExecuteSqlRawAsync("DROP TRIGGER diagnostic_audit_failure ON \"TRANSACTION_REVISIONS\"; DROP FUNCTION diagnostic_reject_audit();");
        var requests = await db.FinancialRequests.CountAsync(); var body = Payment(s.Card, s.Account, "100.00");
        await RejectAudit();
        try
        {
            Assert.Equal(HttpStatusCode.InternalServerError, (await Write(client, "/api/finance/transactions", body)).StatusCode);
            Assert.Empty(await db.Transactions.AsNoTracking().ToListAsync()); Assert.Empty(await db.TransactionRevisions.AsNoTracking().ToListAsync());
            Assert.Equal(requests, await db.FinancialRequests.CountAsync());
            Assert.Null((await db.Accounts.AsNoTracking().SingleAsync()).OpeningLockedAt);
            Assert.False((await db.Cards.AsNoTracking().SingleAsync()).Used);
        }
        finally { await RestoreAudit(); }
        var payment = await Create(client, "transactions", body); var cancellation = Cancellation(payment);
        requests = await db.FinancialRequests.CountAsync(); await RejectAudit();
        try
        {
            Assert.Equal(HttpStatusCode.InternalServerError, (await Write(client, "/api/finance/transactions/" + Id(payment) + "/void", cancellation)).StatusCode);
            Assert.False((await db.Transactions.AsNoTracking().SingleAsync()).IsVoided);
            Assert.Single(await db.TransactionRevisions.AsNoTracking().ToListAsync()); Assert.Equal(requests, await db.FinancialRequests.CountAsync());
            Assert.Equal("900.00", (await Get(client, "accounts/" + Id(s.Account)))["currentBalance"]!.GetValue<string>());
            Assert.Equal("200.00", (await Get(client, "cards/" + Id(s.Card)))["currentDebt"]!.GetValue<string>());
        }
        finally { await RestoreAudit(); }
        Assert.Equal(HttpStatusCode.OK, (await Write(client, "/api/finance/transactions/" + Id(payment) + "/void", cancellation)).StatusCode);
        Assert.Equal("1000.00", (await Get(client, "accounts/" + Id(s.Account)))["currentBalance"]!.GetValue<string>());
        Assert.Equal("300.00", (await Get(client, "cards/" + Id(s.Card)))["currentDebt"]!.GetValue<string>());
    }
}
