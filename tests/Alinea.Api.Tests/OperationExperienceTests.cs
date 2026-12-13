using System.Net;
using System.Text.Json.Nodes;
using Alinea.Api.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;
using static Alinea.Api.Tests.FinanceTests;

namespace Alinea.Api.Tests;

public sealed class OperationExperienceTests
{
    private static Guid Id(JsonNode row) => row["id"]!.GetValue<Guid>();
    private static async Task<JsonNode> Get(HttpClient client, string path)
    {
        var response = await client.GetAsync("/api/finance/" + path); Assert.Equal(HttpStatusCode.OK, response.StatusCode); return await Json(response);
    }
    private static void Money(JsonNode row, string key, string expected) => Assert.Equal(expected, row[key]!.GetValue<string>());
    private static object Operation(string kind, JsonNode? account, string amount, JsonNode? category = null, JsonNode? card = null, JsonNode? destination = null) => new {
        requestId = Guid.NewGuid(), kind, accountId = account is null ? (Guid?)null : Id(account), amount, categoryId = category is null ? (Guid?)null : Id(category),
        cardId = card is null ? (Guid?)null : Id(card), destinationAccountId = destination is null ? (Guid?)null : Id(destination), date = "2026-11-10", description = "Operación sintética" };
    private static async Task<(JsonNode Account, JsonNode Credit, JsonNode Debit, JsonNode Expense)> Setup(HttpClient client)
    {
        var bank = await Create(client, "banks", new { name = "Banco sintético" });
        var account = await Create(client, "accounts", AccountBody("Cuenta sintética", Id(bank), "1000.00"));
        var expense = await Create(client, "categories", new { name = "Consumo", kind = "expense" });
        var credit = await Create(client, "cards", new { requestId = Guid.NewGuid(), name = "Crédito", kind = "credit", openingDate = "2026-11-10", creditLimit = "1000.00", initialDebt = "300.00", closingDay = 20, paymentDay = 5 });
        var debit = await Create(client, "cards", new { requestId = Guid.NewGuid(), name = "Débito", kind = "debit", openingDate = "2026-11-10", accountId = Id(account) });
        return (account, credit, debit, expense);
    }
    private static async Task Void(HttpClient client, JsonNode row)
    {
        var response = await Write(client, "/api/finance/transactions/" + Id(row) + "/void", new { requestId = Guid.NewGuid(), version = row["version"]!.GetValue<Guid>(), reason = "Corrección sintética" });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task Metrics_filter_the_entire_ledger_before_pagination_without_double_counting_cash_or_consumption()
    {
        await using var factory = new AuthFactory(); await factory.ResetAsync(); using var client = await User(factory, "+999000000101"); var s = await Setup(client);
        var destination = await Create(client, "accounts", AccountBody("Destino", amount: "100.00", kind: "cash"));
        var income = await Create(client, "categories", new { name = "Ingreso", kind = "income" });
        await Create(client, "transactions", Operation("expense", s.Account, "20.00", s.Expense));
        await Create(client, "transactions", Operation("expense", s.Account, "10.00", s.Expense, s.Debit));
        var purchase = await Create(client, "transactions", Operation("expense", null, "120.00", s.Expense, s.Credit));
        await Create(client, "transactions", Operation("income", s.Account, "200.00", income));
        await Create(client, "transactions", Operation("transfer", s.Account, "70.00", destination: destination));
        await Create(client, "transactions", Operation("card_payment", s.Account, "100.00", card: s.Credit));
        var second = await Create(client, "transactions", Operation("card_payment", s.Account, "100.00", card: s.Credit));
        var plan = await Create(client, "commitments", new { requestId = Guid.NewGuid(), name = "Pendiente", kind = "expense", categoryId = Id(s.Expense), amount = "25.00", frequency = "once", nextDate = "2026-11-10" });
        await Create(client, "commitments/" + Id(plan) + "/confirm", new { requestId = Guid.NewGuid(), version = plan["version"]!.GetValue<Guid>(), dueDate = "2026-11-10", date = "2026-11-10", accountId = Id(s.Account) });
        var ledger = await Get(client, "transactions?pageSize=1"); Assert.Equal(8, ledger["total"]!.GetValue<int>()); Assert.Single(ledger["items"]!.AsArray());
        Money(ledger, "income", "200.00"); Money(ledger, "expense", "175.00"); var metrics = ledger["metrics"]!;
        Money(metrics, "accountExpenses", "55.00"); Money(metrics, "creditPurchases", "120.00"); Money(metrics, "cardPayments", "200.00"); Money(metrics, "outflow", "255.00"); Money(metrics, "internalTransfers", "70.00");
        Money(await Get(client, "accounts/" + Id(s.Account)), "currentBalance", "875.00");
        Money(await Get(client, "cards/" + Id(s.Credit)), "currentDebt", "220.00");
        Money(await Get(client, "commitments/pending?from=2026-11-10&to=2026-11-10"), "actualAvailable", "1045.00");
        var account = await Get(client, "transactions?accountId=" + Id(s.Account)); Money(account, "expense", "55.00");
        Money(account["metrics"]!, "transfersSent", "70.00"); Money(account["metrics"]!, "transfersReceived", "0.00");
        var target = await Get(client, "transactions?accountId=" + Id(destination)); Money(target["metrics"]!, "transfersSent", "0.00"); Money(target["metrics"]!, "transfersReceived", "70.00"); Money(target["metrics"]!, "outflow", "0.00");
        var category = await Get(client, "transactions?categoryId=" + Id(s.Expense)); Money(category, "expense", "175.00"); Money(category["metrics"]!, "outflow", "55.00"); Money(category["metrics"]!, "cardPayments", "0.00");
        var payments = await Get(client, "transactions?kind=card_payment"); Money(payments, "expense", "0.00"); Money(payments["metrics"]!, "outflow", "200.00");
        var query = "transactions?cardId=" + Id(s.Credit) + "&from=2026-11-10&to=2026-11-10&pageSize=1";
        var first = await Get(client, query); var page2 = await Get(client, query + "&page=2");
        Assert.Equal(3, first["total"]!.GetValue<int>()); Assert.NotEqual(Id(first["items"]![0]!), Id(page2["items"]![0]!));
        Assert.True(JsonNode.DeepEquals(first["metrics"], page2["metrics"])); Assert.True(JsonNode.DeepEquals(first, await Get(client, query)));
        Assert.Equal(0, (await Get(client, query + "&accountId=" + Id(destination)))["total"]!.GetValue<int>());
        Assert.Equal(0, (await Get(client, "transactions?from=2026-11-11"))["total"]!.GetValue<int>());
        await Void(client, second); await Void(client, purchase);
        var voided = await Get(client, "transactions?cardId=" + Id(s.Credit) + "&isVoided=true"); Assert.Equal(2, voided["total"]!.GetValue<int>()); Money(voided, "expense", "0.00"); Money(voided["metrics"]!, "outflow", "0.00");
        var live = await Get(client, "transactions?cardId=" + Id(s.Credit) + "&isVoided=false"); Assert.Equal(1, live["total"]!.GetValue<int>()); Money(live["metrics"]!, "cardPayments", "100.00");
        using var scope = factory.Services.CreateScope(); var db = scope.ServiceProvider.GetRequiredService<AlineaDbContext>();
        var revisions = await db.TransactionRevisions.CountAsync(); var requests = await db.FinancialRequests.CountAsync();
        await db.Cards.Where(x => x.Id == Id(s.Credit)).ExecuteUpdateAsync(x => x.SetProperty(c => c.IsActive, false));
        Assert.Equal(3, (await Get(client, query))["total"]!.GetValue<int>());
        using var other = await User(factory, "+999000000102"); var foreign = await Get(other, query);
        Assert.Equal(0, foreign["total"]!.GetValue<int>()); Money(foreign["metrics"]!, "outflow", "0.00");
        Assert.Equal(revisions, await db.TransactionRevisions.CountAsync()); Assert.Equal(requests, await db.FinancialRequests.CountAsync());
    }

    [Fact]
    public async Task Payment_review_is_read_only_scoped_and_detects_duplicates_and_negative_projections_in_postgres()
    {
        await using var factory = new AuthFactory(); await factory.ResetAsync(); using var client = await User(factory, "+999000000101"); var s = await Setup(client);
        string Path(string amount) => "cards/" + Id(s.Credit) + "/payment-review?accountId=" + Id(s.Account) + "&amount=" + amount + "&date=2026-11-10";
        var initial = await Get(client, Path("100.00")); Assert.False(initial["isOverpayment"]!.GetValue<bool>()); Money(initial, "debtAfterPayment", "200.00");
        Money(initial, "accountBalanceAfterPayment", "900.00"); Money(initial, "availableCreditAfterPayment", "800.00");
        JsonNode? last = null;
        for (var i = 0; i < 6; i++) last = await Create(client, "transactions", Operation("card_payment", s.Account, "100.00", card: s.Credit));
        var review = await Get(client, Path("100.0")); Assert.Equal(6, review["similarPaymentCount"]!.GetValue<int>()); Assert.Equal(5, review["similarPayments"]!.AsArray().Count);
        Assert.True(review["isOverpayment"]!.GetValue<bool>()); Money(review, "debtAfterPayment", "-400.00");
        var large = await Get(client, Path("500.00")); Assert.True(large["leavesAccountNegative"]!.GetValue<bool>()); Money(large, "accountBalanceAfterPayment", "-100.00");
        await Void(client, last!); Assert.Equal(5, (await Get(client, Path("100.00")))["similarPaymentCount"]!.GetValue<int>());
        Assert.Equal(0, (await Get(client, Path("99.99")))["similarPaymentCount"]!.GetValue<int>());
        using var scope = factory.Services.CreateScope(); var db = scope.ServiceProvider.GetRequiredService<AlineaDbContext>();
        var requests = await db.FinancialRequests.CountAsync(); var revisions = await db.TransactionRevisions.CountAsync(); await Get(client, Path("100.00"));
        Assert.Equal(requests, await db.FinancialRequests.CountAsync()); Assert.Equal(revisions, await db.TransactionRevisions.CountAsync()); Assert.Equal(6, await db.Transactions.CountAsync());
        foreach (var amount in new[] { "0", "1.001", "-1", "invalid" }) Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync("/api/finance/" + Path(amount))).StatusCode);
        using var other = await User(factory, "+999000000102"); Assert.Equal(HttpStatusCode.NotFound, (await other.GetAsync("/api/finance/" + Path("100"))).StatusCode);
        using var anonymous = factory.Browser(); Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.GetAsync("/api/finance/" + Path("100"))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync("/api/finance/" + Path("100").Replace(Id(s.Account).ToString(), Guid.NewGuid().ToString()))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync("/api/finance/" + Path("100").Replace(Id(s.Credit).ToString(), Id(s.Debit).ToString()))).StatusCode);
    }
}
