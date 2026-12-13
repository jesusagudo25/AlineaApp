using System.Net;
using Alinea.Api.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.AspNetCore.Identity;
using Npgsql;
using Microsoft.Extensions.DependencyInjection;
using Xunit;
using static Alinea.Api.Tests.FinanceTests;

namespace Alinea.Api.Tests;

public sealed class CategoryAppearanceTests
{
    [Fact]
    public async Task Additive_migration_preserves_complete_legacy_rows_and_relationships()
    {
        var connection = Environment.GetEnvironmentVariable("ALINEA_MIGRATION_TEST_CONNECTION") ?? throw new InvalidOperationException("Isolated migration database required.");
        Assert.Equal("alinea035_migration", new NpgsqlConnectionStringBuilder(connection).Database);
        using var services = new ServiceCollection().AddOptions().Configure<IdentityOptions>(o => o.Stores.SchemaVersion = IdentitySchemaVersions.Version3).BuildServiceProvider();
        await using var db = new AlineaDbContext(new DbContextOptionsBuilder<AlineaDbContext>().UseApplicationServiceProvider(services).UseNpgsql(connection).Options);
        var migrator = db.GetService<IMigrator>();
        await migrator.MigrateAsync("20261129185523_Passkeys");
        await db.Database.ExecuteSqlRawAsync("""
            INSERT INTO "AspNetUsers" ("Id","IsDisabled","EmailConfirmed","PhoneNumberConfirmed","TwoFactorEnabled","LockoutEnabled","AccessFailedCount") VALUES ('synthetic-legacy',false,false,false,false,false,0);
            INSERT INTO "CATEGORIES" ("Id","UserId","Name","NormalizedName","Kind","IsActive","Version","CreatedAt","UpdatedAt","UsedByTransactions") VALUES ('00000000-0000-0000-0000-000000000001','synthetic-legacy','Categoría previa','CATEGORÍA PREVIA','expense',true,'00000000-0000-0000-0000-000000000011',now(),now(),true);
            INSERT INTO "ACCOUNTS" ("Id","UserId","Name","NormalizedName","Kind","Currency","OpeningBalance","OpeningDate","IsActive","Version","CreatedAt","UpdatedAt") VALUES ('00000000-0000-0000-0000-000000000002','synthetic-legacy','Caja previa','CAJA PREVIA','cash','USD',100,'2026-11-10',true,'00000000-0000-0000-0000-000000000012',now(),now());
            INSERT INTO "TRANSACTIONS" ("Id","UserId","Kind","AccountId","CategoryId","Amount","Date","Description","IsVoided","Version","CreatedAt","UpdatedAt") VALUES ('00000000-0000-0000-0000-000000000003','synthetic-legacy','expense','00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001',5,'2026-11-10','Movimiento previo',false,'00000000-0000-0000-0000-000000000013',now(),now());
            INSERT INTO "COMMITMENTS" ("Id","UserId","Name","NormalizedName","Kind","CategoryId","Amount","Frequency","NextDate","AnchorDay","Status","IsActive","Version","CreatedAt","UpdatedAt") VALUES ('00000000-0000-0000-0000-000000000004','synthetic-legacy','Previsto','PREVISTO','expense','00000000-0000-0000-0000-000000000001',8,'once','2026-11-10',10,'active',true,'00000000-0000-0000-0000-000000000014',now(),now());
            """);
        async Task<string> Snapshot()
        {
            await using var sql = new NpgsqlConnection(connection); await sql.OpenAsync();
            await using var command = new NpgsqlCommand("""
                SELECT jsonb_build_object('categories',(SELECT jsonb_agg(to_jsonb(c)-'IconKey'-'ColorKey') FROM "CATEGORIES" c),'accounts',(SELECT jsonb_agg(to_jsonb(a)) FROM "ACCOUNTS" a),'transactions',(SELECT jsonb_agg(to_jsonb(t)) FROM "TRANSACTIONS" t),'commitments',(SELECT jsonb_agg(to_jsonb(p)) FROM "COMMITMENTS" p))::text
                """, sql);
            return (string)(await command.ExecuteScalarAsync())!;
        }
        var before = await Snapshot(); await migrator.MigrateAsync(); Assert.Equal(before, await Snapshot());
        var category = await db.Categories.SingleAsync(); Assert.Null(category.IconKey); Assert.Null(category.ColorKey);
        Assert.Equal(category.Id, (await db.Transactions.SingleAsync()).CategoryId); Assert.Equal(category.Id, (await db.Commitments.SingleAsync()).CategoryId);
        Assert.Equal(5m, (await db.Transactions.SingleAsync()).Amount); Assert.Empty(await db.Database.GetPendingMigrationsAsync());
    }

    [Fact]
    public async Task Appearance_is_validated_scoped_and_compatible_with_older_clients_without_changing_relations()
    {
        await using var factory = new AuthFactory(); await factory.ResetAsync();
        using var client = await User(factory, "+999000000701");
        using var other = await User(factory, "+999000000702");
        var legacy = await Create(client, "categories", new { name = "Existente", kind = "expense" });
        Assert.Null(legacy["iconKey"]); Assert.Null(legacy["colorKey"]);
        var account = await Create(client, "accounts", AccountBody("Caja", amount: "100.00", kind: "cash"));
        var transaction = await Create(client, "transactions", new { requestId = Guid.NewGuid(), kind = "expense", accountId = account["id"]!.GetValue<Guid>(), categoryId = legacy["id"]!.GetValue<Guid>(), amount = "5.00", date = "2026-11-10", description = "Ensayo" });
        var plan = await Create(client, "commitments", new { requestId = Guid.NewGuid(), name = "Previsto", kind = "expense", categoryId = legacy["id"]!.GetValue<Guid>(), amount = "8.00", frequency = "once", nextDate = "2026-11-10" });
        var path = "/api/finance/categories/" + legacy["id"]!.GetValue<Guid>();
        var updatedResponse = await Write(client, path, new { name = "Existente", kind = "expense", version = legacy["version"]!.GetValue<Guid>(), iconKey = "pets", colorKey = "violet" }, "PUT");
        Assert.Equal(HttpStatusCode.OK, updatedResponse.StatusCode); var updated = await Json(updatedResponse);
        Assert.Equal(legacy["id"]!.ToJsonString(), updated["id"]!.ToJsonString());
        Assert.Equal("pets", updated["iconKey"]!.GetValue<string>()); Assert.Equal("violet", updated["colorKey"]!.GetValue<string>());
        var oldClient = await Write(client, path, new { name = "Existente", kind = "expense", version = updated["version"]!.GetValue<Guid>() }, "PUT");
        Assert.Equal(HttpStatusCode.OK, oldClient.StatusCode); var retained = await Json(oldClient);
        Assert.Equal("pets", retained["iconKey"]!.GetValue<string>()); Assert.Equal("violet", retained["colorKey"]!.GetValue<string>());
        foreach (var pair in new[] { ("<svg onload=alert(1)>", "blue"), ("food", "url(https://invalid)"), ("FOOD", "red"), ("food", "#fff") })
            Assert.Equal(HttpStatusCode.BadRequest, (await Write(client, "/api/finance/categories", new { name = "Inválida", kind = "expense", iconKey = pair.Item1, colorKey = pair.Item2 })).StatusCode);
        var created = await Create(client, "categories", new { name = "Personalizada", kind = "income", iconKey = "salary", colorKey = "green" });
        Assert.Equal("salary", created["iconKey"]!.GetValue<string>());
        Assert.Equal(HttpStatusCode.NotFound, (await other.GetAsync(path)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await Write(other, path, new { name = "Ajena", kind = "expense", version = retained["version"]!.GetValue<Guid>(), iconKey = "food", colorKey = "red" }, "PUT")).StatusCode);
        Assert.Empty((await Json(await other.GetAsync("/api/finance/categories"))).AsArray());
        using var scope = factory.Services.CreateScope(); var db = scope.ServiceProvider.GetRequiredService<AlineaDbContext>();
        var stored = await db.Categories.SingleAsync(c => c.Id == legacy["id"]!.GetValue<Guid>());
        Assert.Equal("Existente", stored.Name); Assert.Equal("expense", stored.Kind); Assert.True(stored.UsedByTransactions);
        Assert.Equal(stored.Id, (await db.Transactions.SingleAsync(t => t.Id == transaction["id"]!.GetValue<Guid>())).CategoryId);
        Assert.Equal(stored.Id, (await db.Commitments.SingleAsync(c => c.Id == plan["id"]!.GetValue<Guid>())).CategoryId);
        Assert.Equal("95.00", (await Json(await client.GetAsync("/api/finance/accounts/" + account["id"]!.GetValue<Guid>())))["currentBalance"]!.GetValue<string>());
    }
}
