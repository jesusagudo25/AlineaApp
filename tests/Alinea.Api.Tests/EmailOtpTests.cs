using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using Alinea.Api.Features.Auth;
using Alinea.Api.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Xunit;

namespace Alinea.Api.Tests;

public sealed class EmailOtpTests
{
    private const string Phone = "+999000000601";
    private const string Email = "pilot@example.invalid";
    private static async Task<JsonNode> Json(HttpResponseMessage response) => JsonNode.Parse(await response.Content.ReadAsStringAsync())!;
    private static async Task<HttpResponseMessage> Post(HttpClient client, string path, object data)
    {
        var csrf = await Json(await client.GetAsync("/api/auth/csrf"));
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/auth" + path) { Content = JsonContent.Create(data) };
        request.Headers.Add("X-CSRF-TOKEN", csrf["token"]!.GetValue<string>());
        return await client.SendAsync(request);
    }
    private static async Task<Guid> Request(HttpClient client, string phone = Phone, string purpose = "register")
    {
        var response = await Post(client, "/otp/request", new { phone, purpose, email = "attacker@example.invalid" });
        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
        var json = await Json(response);
        Assert.DoesNotContain(Email, json.ToJsonString());
        return json["challengeId"]!.GetValue<Guid>();
    }
    private static async Task Associate(AuthFactory factory, string? email = Email, string phone = Phone)
    {
        using var scope = factory.Services.CreateScope();
        await AssociateScoped(scope, phone, email);
    }
    private static async Task AssociateScoped(IServiceScope scope, string phone, string? email)
        => await scope.ServiceProvider.GetRequiredService<AuthAdministration>().AssociateEmailAsync(phone, email, default);
    private static async Task<string> Code(AuthFactory factory, HttpClient client, Guid id)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/development/email/" + id);
        request.Headers.Add("X-Local-Email-Inbox", factory.InboxKey);
        var response = await client.SendAsync(request); Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await Json(response))["code"]!.GetValue<string>();
    }
    private static async Task<string> Verify(HttpClient client, Guid id, string code)
    {
        var response = await Post(client, "/otp/verify", new { challengeId = id, code });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var result = await Json(response);
        if (result["maskedDestination"] is not null) Assert.DoesNotContain(Email, result["maskedDestination"]!.GetValue<string>());
        return result["verificationToken"]!.GetValue<string>();
    }

    [Fact]
    public async Task Email_registration_login_device_isolation_and_change_revoke_proofs_and_sessions()
    {
        await using var factory = new AuthFactory { Channel = "Email" };
        await factory.ResetAsync(); await factory.Admin("--allow-phone", Phone); await Associate(factory);
        using var client = factory.Browser(); using var other = factory.Browser();
        var id = await Request(client); var code = await Code(factory, client, id);
        using var foreign = new HttpRequestMessage(HttpMethod.Get, "/api/development/email/" + id);
        foreign.Headers.Add("X-Local-Email-Inbox", factory.InboxKey);
        Assert.Equal(HttpStatusCode.NotFound, (await other.SendAsync(foreign)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/development/email/" + id)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Post(other, "/otp/verify", new { challengeId = id, code })).StatusCode);
        var token = await Verify(client, id, code);
        Assert.Equal(HttpStatusCode.BadRequest, (await Post(client, "/otp/verify", new { challengeId = id, code })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Post(client, "/register", new { verificationToken = token, email = "attacker@example.invalid" })).StatusCode);
        var profile = await Json(await client.GetAsync("/api/auth/session"));
        Assert.Equal(Email, profile["email"]!.GetValue<string>());
        Assert.True(profile["emailVerified"]!.GetValue<bool>()); Assert.False(profile["phoneVerified"]!.GetValue<bool>());
        Assert.Equal(HttpStatusCode.BadRequest, (await Post(client, "/register", new { verificationToken = token })).StatusCode);
        factory.Clock.Advance(TimeSpan.FromSeconds(61));
        id = await Request(client, purpose: "login"); code = await Code(factory, client, id); token = await Verify(client, id, code);
        await Associate(factory, "changed@example.invalid");
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/auth/session")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Post(client, "/login", new { verificationToken = token })).StatusCode);
        factory.Clock.Advance(TimeSpan.FromSeconds(61));
        id = await Request(client, purpose: "login"); code = await Code(factory, client, id);
        await Associate(factory, "third@example.invalid");
        Assert.Equal(HttpStatusCode.BadRequest, (await Post(client, "/otp/verify", new { challengeId = id, code })).StatusCode);
        factory.Clock.Advance(TimeSpan.FromSeconds(61));
        id = await Request(client, purpose: "login"); token = await Verify(client, id, await Code(factory, client, id));
        Assert.Equal(HttpStatusCode.OK, (await Post(client, "/login", new { verificationToken = token })).StatusCode);
        await factory.Admin("--revoke-phone", Phone);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/auth/session")).StatusCode);
    }

    [Fact]
    public async Task Missing_association_public_mode_and_wrong_purpose_do_not_deliver()
    {
        await using var factory = new AuthFactory { Channel = "Email" };
        await factory.ResetAsync(); using var client = factory.Browser();
        var id = await Request(client);
        using var scope = factory.Services.CreateScope(); var db = scope.ServiceProvider.GetRequiredService<AlineaDbContext>();
        Assert.False((await db.OtpChallenges.SingleAsync(x => x.Id == id)).Eligible);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Associate(factory));
        await factory.Admin("--allow-phone", Phone); factory.Clock.Advance(TimeSpan.FromSeconds(61));
        id = await Request(client); Assert.False((await db.OtpChallenges.AsNoTracking().SingleAsync(x => x.Id == id)).Eligible);
        await Associate(factory); await factory.Mode("NO"); factory.Clock.Advance(TimeSpan.FromSeconds(61));
        id = await Request(client); Assert.False((await db.OtpChallenges.AsNoTracking().SingleAsync(x => x.Id == id)).Eligible);
        await factory.Mode("YES"); factory.Clock.Advance(TimeSpan.FromSeconds(61));
        id = await Request(client, purpose: "login"); Assert.False((await db.OtpChallenges.AsNoTracking().SingleAsync(x => x.Id == id)).Eligible);
    }

    [Fact]
    public async Task Wrong_attempts_expiry_resend_and_cooldown_preserve_limits()
    {
        await using var factory = new AuthFactory { Channel = "Email" };
        await factory.ResetAsync(); await factory.Admin("--allow-phone", Phone); await Associate(factory);
        using var client = factory.Browser(); var id = await Request(client); var code = await Code(factory, client, id);
        var decoy = await Request(client);
        using (var scope = factory.Services.CreateScope()) Assert.False(await scope.ServiceProvider.GetRequiredService<AlineaDbContext>().OtpChallenges.AnyAsync(x => x.Id == decoy));
        var wrong = code == "000000" ? "000001" : "000000";
        for (var i = 0; i < 5; i++) Assert.Equal(HttpStatusCode.BadRequest, (await Post(client, "/otp/verify", new { challengeId = id, code = wrong })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Post(client, "/otp/verify", new { challengeId = id, code })).StatusCode);
        factory.Clock.Advance(TimeSpan.FromSeconds(61));
        id = await Request(client); code = await Code(factory, client, id); factory.Clock.Advance(TimeSpan.FromMinutes(6));
        Assert.Equal(HttpStatusCode.BadRequest, (await Post(client, "/otp/verify", new { challengeId = id, code })).StatusCode);
        id = await Request(client); code = await Code(factory, client, id); factory.Clock.Advance(TimeSpan.FromSeconds(61));
        var replacement = await Request(client);
        Assert.Equal(HttpStatusCode.BadRequest, (await Post(client, "/otp/verify", new { challengeId = id, code })).StatusCode);
        await Verify(client, replacement, await Code(factory, client, replacement));
    }

    [Fact]
    public async Task Brevo_failure_cannot_issue_a_grant_and_uses_only_authorized_recipient()
    {
        using var handler = new Handler(async (request, ct) =>
        {
            Assert.Equal("https://api.brevo.com/v3/smtp/email", request.RequestUri!.AbsoluteUri);
            var json = JsonNode.Parse(await request.Content!.ReadAsStringAsync(ct))!;
            Assert.Equal(Email, json["to"]![0]!["email"]!.GetValue<string>());
            Assert.Contains("AlineaApp", json["htmlContent"]!.GetValue<string>());
            return new HttpResponseMessage(HttpStatusCode.ServiceUnavailable);
        });
        await using var factory = new AuthFactory { Channel = "Email", EmailTransport = handler };
        await factory.ResetAsync(); await factory.Admin("--allow-phone", Phone); await Associate(factory);
        using var client = factory.Browser(); var id = await Request(client);
        using var scope = factory.Services.CreateScope();
        Assert.False((await scope.ServiceProvider.GetRequiredService<AlineaDbContext>().OtpChallenges.SingleAsync(x => x.Id == id)).Eligible);
        Assert.Equal(HttpStatusCode.BadRequest, (await Post(client, "/otp/verify", new { challengeId = id, code = "000000" })).StatusCode);
        Assert.Equal(1, handler.Calls);
    }

    [Theory]
    [InlineData("timeout")]
    [InlineData("network")]
    [InlineData("oversize")]
    public async Task Provider_transport_failures_are_closed(string failure)
    {
        using var handler = new Handler(async (_, ct) =>
        {
            if (failure == "network") throw new HttpRequestException("Synthetic transport failure");
            if (failure == "timeout") await Task.Delay(Timeout.Infinite, ct);
            return new HttpResponseMessage(HttpStatusCode.Created) { Content = new StringContent(new string('x', 5000)) };
        });
        var settings = new EmailOptions { Provider = "Brevo", SendingEnabled = true, ApiKey = "synthetic", SenderEmail = "access@example.invalid", TimeoutSeconds = 1 };
        Assert.False(await new BrevoEmailSender(new Clients(handler), Options.Create(settings)).SendAsync(Email, "000000", Guid.NewGuid(), "device", default));
        Assert.Equal(1, handler.Calls);
    }

    [Fact]
    public async Task Sms_alternative_can_verify_the_phone_of_an_email_created_account()
    {
        await using var factory = new AuthFactory { Channel = "Sms" };
        await factory.ResetAsync(); await factory.Admin("--allow-phone", Phone);
        using (var scope = factory.Services.CreateScope())
        {
            var user = new AppUser { UserName = Phone, PhoneNumber = Phone, Email = Email, EmailConfirmed = true };
            Assert.True((await scope.ServiceProvider.GetRequiredService<Microsoft.AspNetCore.Identity.UserManager<AppUser>>().CreateAsync(user)).Succeeded);
        }
        using var client = factory.Browser(); var id = await Request(client, purpose: "login");
        using var inbox = new HttpRequestMessage(HttpMethod.Get, "/api/development/sms/" + id);
        inbox.Headers.Add("X-Local-Sms-Inbox", factory.InboxKey);
        var code = (await Json(await client.SendAsync(inbox)))["code"]!.GetValue<string>();
        var token = await Verify(client, id, code);
        Assert.Equal(HttpStatusCode.OK, (await Post(client, "/login", new { verificationToken = token })).StatusCode);
        var profile = await Json(await client.GetAsync("/api/auth/session"));
        Assert.True(profile["phoneVerified"]!.GetValue<bool>()); Assert.True(profile["emailVerified"]!.GetValue<bool>());
    }

    [Fact]
    public void Email_mailbox_is_rejected_outside_local_environments()
    {
        using var factory = new AuthFactory { Channel = "Email", EnvironmentName = "Production" };
        Assert.Throws<OptionsValidationException>(() => factory.Browser());
    }

    [Fact]
    public async Task Existing_phone_verified_account_keeps_identity_and_phone_proof_when_email_is_added()
    {
        await using var factory = new AuthFactory { Channel = "Email" };
        await factory.ResetAsync(); await factory.Admin("--allow-phone", Phone);
        string userId;
        using (var scope = factory.Services.CreateScope())
        {
            var user = new AppUser { UserName = Phone, PhoneNumber = Phone, PhoneNumberConfirmed = true, Email = "old@example.invalid", Name = "Piloto" };
            Assert.True((await scope.ServiceProvider.GetRequiredService<Microsoft.AspNetCore.Identity.UserManager<AppUser>>().CreateAsync(user)).Succeeded);
            userId = user.Id;
        }
        await Associate(factory);
        using var client = factory.Browser(); var id = await Request(client, purpose: "login");
        var token = await Verify(client, id, await Code(factory, client, id));
        Assert.Equal(HttpStatusCode.OK, (await Post(client, "/login", new { verificationToken = token })).StatusCode);
        var profile = await Json(await client.GetAsync("/api/auth/session"));
        Assert.Equal(userId, profile["id"]!.GetValue<string>()); Assert.Equal("Piloto", profile["name"]!.GetValue<string>());
        Assert.True(profile["phoneVerified"]!.GetValue<bool>()); Assert.True(profile["emailVerified"]!.GetValue<bool>());
        await Associate(factory, null);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/auth/session")).StatusCode);
        factory.Clock.Advance(TimeSpan.FromSeconds(61)); id = await Request(client, purpose: "login");
        using var check = new HttpRequestMessage(HttpMethod.Get, "/api/development/email/" + id);
        check.Headers.Add("X-Local-Email-Inbox", factory.InboxKey);
        Assert.Equal(HttpStatusCode.NotFound, (await client.SendAsync(check)).StatusCode);
    }

    [Theory]
    [InlineData(201, "{\"messageId\":\"<accepted@example.invalid>\"}", true)]
    [InlineData(201, "{}", false)]
    [InlineData(201, "invalid", false)]
    [InlineData(201, "{\"messageId\":0}", false)]
    [InlineData(200, "{\"messageId\":\"accepted\"}", false)]
    [InlineData(302, "", false)]
    [InlineData(401, "", false)]
    [InlineData(429, "", false)]
    [InlineData(503, "", false)]
    public async Task Provider_requires_official_acceptance_without_retry(int status, string body, bool expected)
    {
        using var handler = new Handler((_, _) => Task.FromResult(new HttpResponseMessage((HttpStatusCode)status) { Content = new StringContent(body) }));
        var settings = new EmailOptions { Provider = "Brevo", SendingEnabled = true, ApiKey = "synthetic", SenderEmail = "access@example.invalid" };
        var sender = new BrevoEmailSender(new Clients(handler), Options.Create(settings));
        Assert.Equal(expected, await sender.SendAsync(Email, "000000", Guid.NewGuid(), "device", default)); Assert.Equal(1, handler.Calls);
        settings.SendingEnabled = false;
        Assert.False(await sender.SendAsync(Email, "000000", Guid.NewGuid(), "device", default)); Assert.Equal(1, handler.Calls);
    }
    private sealed class Clients(HttpMessageHandler handler) : IHttpClientFactory { public HttpClient CreateClient(string name) => new(handler, false); }
    private sealed class Handler(Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> send) : HttpMessageHandler
    {
        public int Calls { get; private set; }
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct) { Calls++; return send(request, ct); }
    }
}
