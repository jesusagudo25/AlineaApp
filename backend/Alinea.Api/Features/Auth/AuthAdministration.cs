using Alinea.Api.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace Alinea.Api.Features.Auth;

// CLI local: nunca se publica una ruta administrativa ni se registra el teléfono.
public sealed class AuthAdministration(AlineaDbContext db, AuthCrypto crypto, TimeProvider clock)
{
    public async Task AssociateEmailAsync(string phone, string? email, CancellationToken ct)
    {
        var normalized = email is null ? null : EmailOptions.Normalize(email);
        if (email is not null && normalized is null) throw new InvalidOperationException("Invalid administrative email; input suppressed.");
        await using var tx = await AuthService.LockAsync(db, ct);
        var allowed = await db.AllowedPhones.SingleOrDefaultAsync(x => x.Phone == phone && x.Enabled, ct)
            ?? throw new InvalidOperationException("An enabled allowed phone is required; input suppressed.");
        if (normalized is not null && await db.AllowedPhones.AnyAsync(x => x.Phone != phone && x.AuthorizedEmail == normalized, ct))
            throw new InvalidOperationException("Administrative email association conflicts; input suppressed.");
        if (allowed.AuthorizedEmail == normalized) { await tx.CommitAsync(ct); return; }
        var now = clock.GetUtcNow();
        allowed.AuthorizedEmail = normalized;
        allowed.EmailRevision = normalized is null ? null : Guid.NewGuid();
        allowed.UpdatedAt = now;
        var subject = crypto.Hash("phone", phone);
        await db.OtpChallenges.Where(x => x.PhoneHash == subject).ExecuteUpdateAsync(s => s.SetProperty(x => x.ConsumedAt, now).SetProperty(x => x.GrantConsumedAt, now), ct);
        var user = await db.Users.SingleOrDefaultAsync(x => x.PhoneNumber == phone, ct);
        if (user is not null)
        {
            await db.UserPasskeys.Where(x => x.UserId == user.Id).ExecuteDeleteAsync(ct);
            user.Email = normalized; user.NormalizedEmail = normalized?.ToUpperInvariant(); user.EmailConfirmed = false;
            user.SecurityStamp = Guid.NewGuid().ToString();
            await db.AuthSessions.Where(x => x.UserId == user.Id && x.RevokedAt == null).ExecuteUpdateAsync(s => s.SetProperty(x => x.RevokedAt, now), ct);
        }
        db.AuthAudits.Add(new() { At = now, Event = normalized is null ? "email.unlinked" : "email.associated", SubjectHash = subject });
        await db.SaveChangesAsync(ct); await tx.CommitAsync(ct);
    }

    public async Task ApplyAsync(string command, string phone, CancellationToken ct)
    {
        if (command is not ("--allow-phone" or "--revoke-phone" or "--disable-user" or "--enable-user"))
            throw new ArgumentException("Unknown authentication administrative operation.", nameof(command));
        await using var tx = await AuthService.LockAsync(db, ct);
        var now = clock.GetUtcNow();
        var allowed = await db.AllowedPhones.SingleOrDefaultAsync(x => x.Phone == phone, ct);
        if (command is "--allow-phone" or "--revoke-phone")
        {
            if (allowed is null) { allowed = new AllowedPhone { Phone = phone, CreatedAt = now }; db.AllowedPhones.Add(allowed); }
            allowed.Enabled = command == "--allow-phone";
            allowed.UpdatedAt = now;
        }
        var user = await db.Users.SingleOrDefaultAsync(x => x.PhoneNumber == phone, ct);
        if (command != "--allow-phone")
        {
            var subject = crypto.Hash("phone", phone);
            await db.OtpChallenges.Where(x => x.PhoneHash == subject)
                .ExecuteUpdateAsync(set => set.SetProperty(x => x.ConsumedAt, now).SetProperty(x => x.GrantConsumedAt, now), ct);
        }
        if (user is not null && command != "--allow-phone")
        {
            if (command != "--enable-user") await db.UserPasskeys.Where(x => x.UserId == user.Id).ExecuteDeleteAsync(ct);
            if (command == "--enable-user" && allowed is { Enabled: false })
                throw new InvalidOperationException("A revoked phone cannot be enabled.");
            user.IsDisabled = command != "--enable-user";
            user.SecurityStamp = Guid.NewGuid().ToString();
            await db.AuthSessions.Where(x => x.UserId == user.Id && x.RevokedAt == null)
                .ExecuteUpdateAsync(set => set.SetProperty(x => x.RevokedAt, now), ct);
        }
        db.AuthAudits.Add(new AuthAudit { At = now, Event = command[2..], SubjectHash = crypto.Hash("phone", phone) });
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
    }
}
