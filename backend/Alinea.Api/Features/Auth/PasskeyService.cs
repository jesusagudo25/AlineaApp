using System.Security.Claims;
using System.Security.Cryptography;
using System.Text.Json;
using Alinea.Api.Infrastructure;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;

namespace Alinea.Api.Features.Auth;

public sealed class WebAuthnOptions
{
    public bool Enabled { get; set; }
    public string RpId { get; set; } = "";
    public string[] Origins { get; set; } = [];
    public static bool IsValid(WebAuthnOptions o, IHostEnvironment env) => !o.Enabled ||
        (Uri.CheckHostName(o.RpId) == UriHostNameType.Dns && !o.RpId.Contains(':') && o.Origins.Length is > 0 and <= 5
        && o.Origins.All(origin => Uri.TryCreate(origin, UriKind.Absolute, out var uri) && uri.Host == o.RpId
            && uri.GetLeftPart(UriPartial.Authority) == origin && string.IsNullOrEmpty(uri.UserInfo)
            && (uri.Scheme == "https" || (AuthSetup.IsLocal(env) && uri.Host == "localhost" && uri.Scheme == "http"))));
}

public sealed record PasskeyFinish(Guid CeremonyId, string CredentialJson, string? Name);
public sealed record PasskeyChange(string CredentialId, string? Name);

public sealed class PasskeyService(AlineaDbContext db, UserManager<AppUser> users, IPasskeyHandler<AppUser> handler,
    IDataProtectionProvider protection, AuthCrypto crypto, AuthService auth, TimeProvider clock, WebAuthnOptions settings, AuthOptions authOptions)
{
    private readonly IDataProtector protector = protection.CreateProtector("Alinea.Passkeys.State.v1");
    private static IResult Invalid() => Results.Problem(statusCode: 400, title: "No pudimos verificar la Passkey. Inténtalo de nuevo o usa un código por correo.");
    private static IResult RecentRequired() => Results.Problem(statusCode: 403, title: "Verifica tu identidad de nuevo para gestionar tus Passkeys.");
    private static bool ValidName(string? name) => !string.IsNullOrWhiteSpace(name) && name.Trim().Length <= 60 && !name.Any(char.IsControl);
    private string Device(HttpContext http) => AuthEndpoints.Device(http, crypto, authOptions);
    private void Audit(string action, string subject) => db.AuthAudits.Add(new() { At = clock.GetUtcNow(), Event = action, SubjectHash = crypto.Hash("passkey-audit", subject) });
    private async Task<bool> EligibleAsync(AppUser user, CancellationToken ct) => !user.IsDisabled
        && await db.GeneralConfiguration.AnyAsync(x => x.Clave == "ACCESO_PROTEGIDO" && x.Valor == "YES", ct)
        && await db.AllowedPhones.AnyAsync(x => x.Phone == user.PhoneNumber && x.Enabled
            && (user.PhoneNumberConfirmed || (user.EmailConfirmed && x.AuthorizedEmail == user.Email)), ct);
    private async Task<AuthSession?> CurrentAsync(HttpContext http, bool recent, CancellationToken ct)
    {
        if (!Guid.TryParse(http.User.FindFirstValue(AuthSetup.SessionClaim), out var id)) return null;
        var userId = http.User.FindFirstValue(ClaimTypes.NameIdentifier);
        var session = await db.AuthSessions.Include(x => x.User).SingleOrDefaultAsync(x => x.Id == id && x.UserId == userId, ct);
        return session is not null && session.RevokedAt is null && session.ExpiresAt > clock.GetUtcNow()
            && (!recent || session.VerifiedAt > clock.GetUtcNow().AddMinutes(-5)) && await EligibleAsync(session.User, ct)
            && AuthCrypto.Equal(session.User.SecurityStamp, http.User.FindFirstValue("AspNet.Identity.SecurityStamp")) ? session : null;
    }
    private async Task<bool> RateAsync(HttpContext http, string operation, CancellationToken ct)
    {
        var ip = crypto.Hash("ip", http.Connection.RemoteIpAddress?.ToString() ?? "unknown");
        var ipAllowed = await auth.HitAsync("pk-ip-" + operation, ip, 60, ct);
        var deviceAllowed = await auth.HitAsync("pk-dev-" + operation, Device(http), 30, ct);
        return ipAllowed && deviceAllowed;
    }
    private async Task CommitAsync(Microsoft.EntityFrameworkCore.Storage.IDbContextTransaction tx, CancellationToken ct)
    { await db.SaveChangesAsync(ct); await tx.CommitAsync(ct); }

    public bool Available(HttpContext http) => settings.Enabled
        && settings.Origins.Contains(http.Request.Scheme + "://" + http.Request.Host, StringComparer.Ordinal)
        && (!http.Request.Headers.TryGetValue("Origin", out var origin) || settings.Origins.Contains(origin.ToString(), StringComparer.Ordinal));

    public async Task<IResult> OptionsAsync(string purpose, HttpContext http, CancellationToken ct)
    {
        await using var tx = await AuthService.LockAsync(db, ct);
        var session = purpose == "login" ? null : await CurrentAsync(http, purpose == "register", ct);
        if (purpose != "login" && session is null) { await CommitAsync(tx, ct); return RecentRequired(); }
        if (!await RateAsync(http, "options", ct)) { await CommitAsync(tx, ct); return Results.StatusCode(429); }
        if (purpose == "register" && (await users.GetPasskeysAsync(session!.User)).Count >= 10)
        { await CommitAsync(tx, ct); return Results.Problem(statusCode: 400, title: "Puedes guardar hasta diez Passkeys. Elimina una antes de añadir otra."); }
        await db.PasskeyCeremonies.Where(x => x.ExpiresAt < clock.GetUtcNow().AddDays(-1)).ExecuteDeleteAsync(ct);
        var device = Device(http);
        await db.PasskeyCeremonies.Where(x => x.DeviceHash == device && x.ConsumedAt == null)
            .ExecuteUpdateAsync(s => s.SetProperty(x => x.ConsumedAt, clock.GetUtcNow()), ct);
        string state, json;
        if (purpose == "register")
        {
            var options = await handler.MakeCreationOptionsAsync(new() { Id = session!.UserId, Name = "alinea.", DisplayName = "Mi cuenta alinea." }, http);
            state = options.AttestationState!; json = options.CreationOptionsJson;
        }
        else
        {
            var options = await handler.MakeRequestOptionsAsync(session?.User, http);
            state = options.AssertionState!; json = options.RequestOptionsJson;
        }
        var ceremony = new PasskeyCeremony { Id = Guid.NewGuid(), Purpose = purpose, UserId = session?.UserId, SessionId = session?.Id,
            SecurityStamp = session?.User.SecurityStamp, DeviceHash = device, ProtectedState = protector.Protect(state), ExpiresAt = clock.GetUtcNow().AddMinutes(2) };
        db.PasskeyCeremonies.Add(ceremony); await CommitAsync(tx, ct);
        using var optionsJson = JsonDocument.Parse(json);
        return Results.Ok(new { ceremonyId = ceremony.Id, options = optionsJson.RootElement.Clone() });
    }

    public async Task<(IResult Result, VerifiedSession? Session)> FinishAsync(string purpose, PasskeyFinish input, HttpContext http, CancellationToken ct)
    {
        await using var tx = await AuthService.LockAsync(db, ct);
        var session = purpose == "login" ? null : await CurrentAsync(http, purpose == "register", ct);
        var ceremony = await db.PasskeyCeremonies.FindAsync([input.CeremonyId], ct);
        var allowed = await RateAsync(http, "finish", ct);
        var valid = allowed && ceremony is not null && ceremony.Purpose == purpose && ceremony.ConsumedAt is null
            && ceremony.ExpiresAt > clock.GetUtcNow() && AuthCrypto.Equal(ceremony.DeviceHash, Device(http))
            && (purpose == "login" || (session is not null && ceremony.UserId == session.UserId && ceremony.SessionId == session.Id
                && AuthCrypto.Equal(ceremony.SecurityStamp, session.User.SecurityStamp)));
        // Consume even invalid signed responses, atomically with credential/session changes.
        if (ceremony is not null && AuthCrypto.Equal(ceremony.DeviceHash, Device(http))) ceremony.ConsumedAt = clock.GetUtcNow();
        VerifiedSession? verified = null;
        var success = false;
        if (valid && input.CredentialJson is { Length: > 0 and <= 14000 } && (purpose != "register" || ValidName(input.Name)))
        {
            try
            {
                var state = protector.Unprotect(ceremony!.ProtectedState);
                if (purpose == "register")
                {
                    var result = await handler.PerformAttestationAsync(new() { HttpContext = http, CredentialJson = input.CredentialJson, AttestationState = state });
                    if (result.Succeeded && result.UserEntity.Id == session!.UserId && (await users.GetPasskeysAsync(session.User)).Count < 10
                        && await users.FindByPasskeyIdAsync(result.Passkey.CredentialId) is null)
                    {
                        result.Passkey.Name = input.Name!.Trim();
                        success = (await users.AddOrUpdatePasskeyAsync(session.User, result.Passkey)).Succeeded;
                    }
                }
                else
                {
                    var result = await handler.PerformAssertionAsync(new() { HttpContext = http, CredentialJson = input.CredentialJson, AssertionState = state });
                    if (result.Succeeded && await EligibleAsync(result.User, ct) && (purpose == "login" || result.User.Id == session!.UserId)
                        && (await users.AddOrUpdatePasskeyAsync(result.User, result.Passkey)).Succeeded)
                    {
                        success = true;
                        if (purpose == "reauth") session!.VerifiedAt = clock.GetUtcNow();
                        else
                        {
                            var credentialHash = crypto.Hash("passkey", WebEncoders.Base64UrlEncode(result.Passkey.CredentialId));
                            var row = new AuthSession { Id = Guid.NewGuid(), UserId = result.User.Id, CreatedAt = clock.GetUtcNow(), VerifiedAt = clock.GetUtcNow(),
                                ExpiresAt = clock.GetUtcNow().AddMinutes(30), CredentialHash = credentialHash };
                            db.AuthSessions.Add(row); verified = new(result.User, row.Id, row.ExpiresAt);
                        }
                    }
                }
            }
            catch (Exception ex) when (ex is CryptographicException or JsonException or PasskeyException or FormatException) { success = false; }
        }
        Audit(success ? "passkey." + purpose + ".accepted" : "passkey." + purpose + ".rejected", session?.UserId ?? Device(http));
        await CommitAsync(tx, ct);
        return (success ? Results.Ok(new { completed = true }) : Invalid(), verified);
    }

    public async Task<IResult> ListAsync(HttpContext http, CancellationToken ct)
    {
        var session = await CurrentAsync(http, false, ct);
        if (session is null) return Results.Unauthorized();
        var rows = await users.GetPasskeysAsync(session.User);
        return Results.Ok(new { recent = session.VerifiedAt > clock.GetUtcNow().AddMinutes(-5), items = rows.Select(p => new {
            credentialId = WebEncoders.Base64UrlEncode(p.CredentialId), name = p.Name, createdAt = p.CreatedAt }) });
    }

    public async Task<IResult> ChangeAsync(PasskeyChange input, bool revoke, HttpContext http, CancellationToken ct)
    {
        await using var tx = await AuthService.LockAsync(db, ct);
        var session = await CurrentAsync(http, true, ct);
        if (session is null) { await CommitAsync(tx, ct); return RecentRequired(); }
        if (!await RateAsync(http, "manage", ct)) { await CommitAsync(tx, ct); return Results.StatusCode(429); }
        byte[] id;
        try { id = input.CredentialId is { Length: > 0 and <= 2048 } ? WebEncoders.Base64UrlDecode(input.CredentialId) : []; }
        catch (FormatException) { id = []; }
        var passkey = await users.GetPasskeyAsync(session.User, id);
        if (passkey is null) { await CommitAsync(tx, ct); return Results.NotFound(); }
        if (!revoke && !ValidName(input.Name)) { await CommitAsync(tx, ct); return Invalid(); }
        bool currentSessionRevoked = false;
        IdentityResult result;
        if (revoke)
        {
            result = await users.RemovePasskeyAsync(session.User, id);
            var hash = crypto.Hash("passkey", WebEncoders.Base64UrlEncode(id));
            await db.AuthSessions.Where(x => x.UserId == session.UserId && x.CredentialHash == hash && x.RevokedAt == null)
                .ExecuteUpdateAsync(s => s.SetProperty(x => x.RevokedAt, clock.GetUtcNow()), ct);
            currentSessionRevoked = session.CredentialHash == hash;
        }
        else { passkey.Name = input.Name!.Trim(); result = await users.AddOrUpdatePasskeyAsync(session.User, passkey); }
        Audit(revoke ? "passkey.revoked" : "passkey.renamed", session.UserId);
        await CommitAsync(tx, ct);
        return result.Succeeded ? Results.Ok(new { currentSessionRevoked }) : Invalid();
    }
}
