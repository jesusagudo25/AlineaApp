using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using Alinea.Api.Features.Auth;
using Alinea.Api.Infrastructure;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Alinea.Api.Tests;

public sealed class PasskeyTests
{
    [Theory]
    [InlineData("Production", "localhost", "http://localhost:5179", false)]
    [InlineData("Testing", "localhost", "http://localhost:5179", true)]
    [InlineData("Production", "app.example.invalid", "https://app.example.invalid", true)]
    [InlineData("Production", "app.example.invalid", "https://evil.invalid", false)]
    [InlineData("Production", "*.example.invalid", "https://app.example.invalid", false)]
    [InlineData("Production", "app.example.invalid", "https://app.example.invalid/path", false)]
    public void Webauthn_requires_explicit_exact_secure_origins(string environment, string rpId, string origin, bool expected)
    {
        var builder = Microsoft.AspNetCore.Builder.WebApplication.CreateBuilder(new Microsoft.AspNetCore.Builder.WebApplicationOptions { EnvironmentName = environment });
        Assert.Equal(expected, WebAuthnOptions.IsValid(new() { Enabled = true, RpId = rpId, Origins = [origin] }, builder.Environment));
    }
    private const string Phone = "+999000000701";
    private static async Task<JsonNode> Json(HttpResponseMessage response) => JsonNode.Parse(await response.Content.ReadAsStringAsync())!;
    private static async Task<HttpResponseMessage> Post(HttpClient client, string path, object body)
    {
        var token = (await Json(await client.GetAsync("/api/auth/csrf")))["token"]!.GetValue<string>();
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/auth" + path) { Content = JsonContent.Create(body) };
        request.Headers.Add("X-CSRF-TOKEN", token); return await client.SendAsync(request);
    }
    private static async Task<string> Login(AuthFactory factory, HttpClient client)
    {
        await factory.Admin("--allow-phone", Phone);
        var id = (await Json(await Post(client, "/otp/request", new { phone = Phone, purpose = "register" })))["challengeId"]!.GetValue<Guid>();
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/development/sms/" + id);
        request.Headers.Add("X-Local-Sms-Inbox", factory.InboxKey);
        var code = (await Json(await client.SendAsync(request)))["code"]!.GetValue<string>();
        var proof = (await Json(await Post(client, "/otp/verify", new { challengeId = id, code })))["verificationToken"]!.GetValue<string>();
        Assert.Equal(HttpStatusCode.OK, (await Post(client, "/register", new { verificationToken = proof })).StatusCode);
        return (await Json(await client.GetAsync("/api/auth/session")))["id"]!.GetValue<string>();
    }
    private static async Task<Guid> Options(HttpClient client, string purpose)
    {
        var response = await Post(client, "/passkeys/" + purpose + "/options", new { });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var json = await Json(response);
        var selection = json["options"]!["authenticatorSelection"];
        Assert.Equal("required", selection is null ? json["options"]!["userVerification"]!.GetValue<string>() : selection["userVerification"]!.GetValue<string>());
        return json["ceremonyId"]!.GetValue<Guid>();
    }
    [Fact]
    public async Task Anonymous_cannot_register_and_all_writes_require_csrf()
    {
        await using var factory = new AuthFactory { PasskeysEnabled = true }; await factory.ResetAsync(); using var client = factory.Browser();
        Assert.Equal(HttpStatusCode.Unauthorized, (await Post(client, "/passkeys/register/options", new { })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/auth/passkeys/login/options", new { })).StatusCode);
        var first = await Options(client, "login"); var second = await Options(client, "login"); Assert.NotEqual(first, second);
        using var scope = factory.Services.CreateScope();
        var row = await scope.ServiceProvider.GetRequiredService<AlineaDbContext>().PasskeyCeremonies.SingleAsync(x => x.Id == first);
        Assert.NotNull(row.ConsumedAt); Assert.DoesNotContain("challenge", row.ProtectedState);
    }
    [Fact]
    public async Task Malformed_expired_reused_and_foreign_device_ceremonies_are_rejected()
    {
        await using var factory = new AuthFactory { PasskeysEnabled = true }; await factory.ResetAsync(); using var client = factory.Browser(); using var other = factory.Browser();
        var id = await Options(client, "login");
        var body = new { ceremonyId = id, credentialJson = "{}" };
        Assert.Equal(HttpStatusCode.BadRequest, (await Post(other, "/passkeys/login/finish", body)).StatusCode);
        using (var scope = factory.Services.CreateScope()) Assert.Null((await scope.ServiceProvider.GetRequiredService<AlineaDbContext>().PasskeyCeremonies.FindAsync(id))!.ConsumedAt);
        Assert.Equal(HttpStatusCode.BadRequest, (await Post(client, "/passkeys/login/finish", body)).StatusCode);
        using (var scope = factory.Services.CreateScope()) Assert.NotNull((await scope.ServiceProvider.GetRequiredService<AlineaDbContext>().PasskeyCeremonies.FindAsync(id))!.ConsumedAt);
        Assert.Equal(HttpStatusCode.BadRequest, (await Post(client, "/passkeys/login/finish", body)).StatusCode);
        id = await Options(client, "login"); factory.Clock.Advance(TimeSpan.FromMinutes(3));
        Assert.Equal(HttpStatusCode.BadRequest, (await Post(client, "/passkeys/login/finish", new { ceremonyId = id, credentialJson = "{}" })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/auth/session")).StatusCode);
    }
    [Fact]
    public async Task Own_list_rename_revoke_and_sensitive_freshness_are_enforced()
    {
        await using var factory = new AuthFactory { PasskeysEnabled = true }; await factory.ResetAsync(); using var client = factory.Browser();
        var userId = await Login(factory, client);
        var ownId = new byte[] { 1, 2, 3 }; var foreignId = new byte[] { 4, 5, 6 };
        using (var scope = factory.Services.CreateScope())
        {
            var users = scope.ServiceProvider.GetRequiredService<UserManager<AppUser>>(); var user = (await users.FindByIdAsync(userId))!;
            var other = new AppUser { UserName = "+999000000702", PhoneNumber = "+999000000702", PhoneNumberConfirmed = true };
            Assert.True((await users.CreateAsync(other)).Succeeded);
            UserPasskeyInfo Stub(byte[] id) => new(id, [1], factory.Clock.GetUtcNow(), 0, [], true, false, false, [], []) { Name = "Mi dispositivo" };
            Assert.True((await users.AddOrUpdatePasskeyAsync(user, Stub(ownId))).Succeeded);
            Assert.True((await users.AddOrUpdatePasskeyAsync(other, Stub(foreignId))).Succeeded);
        }
        var list = await Json(await client.GetAsync("/api/auth/passkeys/")); Assert.Single(list["items"]!.AsArray()); Assert.True(list["recent"]!.GetValue<bool>());
        Assert.Equal(HttpStatusCode.NotFound, (await Post(client, "/passkeys/rename", new { credentialId = WebEncoders.Base64UrlEncode(foreignId), name = "Otro" })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await Post(client, "/passkeys/revoke", new { credentialId = WebEncoders.Base64UrlEncode(foreignId) })).StatusCode);
        var own = WebEncoders.Base64UrlEncode(ownId);
        Assert.Equal(HttpStatusCode.OK, (await Post(client, "/passkeys/rename", new { credentialId = own, name = "Mi teléfono" })).StatusCode);
        factory.Clock.Advance(TimeSpan.FromMinutes(6));
        Assert.Equal(HttpStatusCode.Forbidden, (await Post(client, "/passkeys/register/options", new { })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await Post(client, "/passkeys/revoke", new { credentialId = own })).StatusCode);
        using (var scope = factory.Services.CreateScope()) await scope.ServiceProvider.GetRequiredService<AlineaDbContext>().AuthSessions.Where(x => x.UserId == userId).ExecuteUpdateAsync(s => s.SetProperty(x => x.VerifiedAt, factory.Clock.GetUtcNow()));
        Assert.Equal(HttpStatusCode.OK, (await Post(client, "/passkeys/revoke", new { credentialId = own })).StatusCode);
        list = await Json(await client.GetAsync("/api/auth/passkeys/")); Assert.Empty(list["items"]!.AsArray());
        await factory.Admin("--revoke-phone", Phone); Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/auth/passkeys/")).StatusCode);
    }
    [Fact]
    public async Task Recovery_association_change_removes_old_passkeys_and_sessions()
    {
        await using var factory = new AuthFactory { PasskeysEnabled = true }; await factory.ResetAsync(); using var client = factory.Browser();
        var userId = await Login(factory, client);
        using (var scope = factory.Services.CreateScope())
        {
            var users = scope.ServiceProvider.GetRequiredService<UserManager<AppUser>>();
            var user = (await users.FindByIdAsync(userId))!;
            Assert.True((await users.AddOrUpdatePasskeyAsync(user, new([1, 2], [1], factory.Clock.GetUtcNow(), 0, [], true, false, false, [], []) { Name = "Anterior" })).Succeeded);
            await scope.ServiceProvider.GetRequiredService<AuthAdministration>().AssociateEmailAsync(Phone, "recovery@example.invalid", default);
        }
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/auth/session")).StatusCode);
        using var check = factory.Services.CreateScope();
        Assert.False(await check.ServiceProvider.GetRequiredService<AlineaDbContext>().UserPasskeys.AnyAsync(x => x.UserId == userId));
    }

    [Fact]
    public async Task Invalid_origin_rate_limit_and_account_revocation_fail_closed()
    {
        await using var factory = new AuthFactory { PasskeysEnabled = true }; await factory.ResetAsync(); using var client = factory.Browser();
        client.DefaultRequestHeaders.Add("Origin", "https://evil.invalid");
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await Post(client, "/passkeys/login/options", new { })).StatusCode);
        client.DefaultRequestHeaders.Remove("Origin");
        for (var n = 0; n < 30; n++) await Options(client, "login");
        Assert.Equal(HttpStatusCode.TooManyRequests, (await Post(client, "/passkeys/login/options", new { })).StatusCode);
    }
}
