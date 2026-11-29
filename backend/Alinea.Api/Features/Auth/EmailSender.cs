using System.Net;
using System.Net.Http.Json;
using System.Net.Mail;
using System.Text.Json;
using Microsoft.Extensions.Options;

namespace Alinea.Api.Features.Auth;

public sealed class EmailOptions
{
    public string Provider { get; set; } = "Disabled";
    public string DevelopmentInboxKey { get; set; } = "";
    public bool SendingEnabled { get; set; }
    public string ApiKey { get; set; } = "";
    public string SenderEmail { get; set; } = "";
    public string SenderName { get; set; } = "alinea.";
    public int TimeoutSeconds { get; set; } = 3;
    public static string? Normalize(string? email) => email is { Length: > 3 and <= 254 }
        && !email.Any(char.IsControl) && MailAddress.TryCreate(email, out var address) && address.Address == email
        ? email.ToLowerInvariant() : null;
    public static bool IsValid(EmailOptions o) => o.Provider is "Disabled" or "DevelopmentMailbox" or "Brevo"
        && o.TimeoutSeconds is >= 1 and <= 5 && o.SenderName.Length is > 0 and <= 100 && !o.SenderName.Any(char.IsControl)
        && (!o.SendingEnabled || (Normalize(o.SenderEmail) is not null && o.ApiKey.Length is > 0 and <= 1024 && o.ApiKey.All(c => c is >= '!' and <= '~')));
    public bool Available => Provider == "DevelopmentMailbox" || (Provider == "Brevo" && SendingEnabled);
}

public interface IEmailSender
{
    Task<bool> SendAsync(string recipient, string code, Guid challengeId, string deviceHash, CancellationToken ct);
}

// A separate singleton keeps the local email inbox isolated from the SMS channel.
public sealed class DevelopmentEmailSender(TimeProvider clock) : IEmailSender
{
    private readonly DevelopmentSmsSender inbox = new(clock);
    public Task<bool> SendAsync(string recipient, string code, Guid challengeId, string deviceHash, CancellationToken ct)
        => inbox.SendAsync(recipient, code, challengeId, deviceHash, ct);
    public string? Read(Guid id, string deviceHash) => inbox.Read(id, deviceHash);
}

public static class OtpEmailTemplate
{
    public static string Text(string code) => $"alinea. — Tu código de acceso es {code}. Vence en 5 minutos. No lo compartas. Si no lo solicitaste, ignora este correo.";
    public static string Html(string code) => $$"""
        <!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
        <body style="margin:0;background:#F8FAFC;color:#1C252E;font-family:'Plus Jakarta Sans',Arial,sans-serif">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
        <table role="presentation" width="100%" style="max-width:480px;background:white;border-radius:16px" cellpadding="0" cellspacing="0"><tr><td style="padding:32px">
        <div style="font-size:30px;font-weight:800;color:#078DEE">alinea.</div><h1 style="font-size:24px;line-height:1.3">Tu código para entrar</h1>
        <p style="line-height:1.6">Usa este código para continuar en AlineaApp.</p>
        <div style="background:#E8F4FD;border-radius:12px;padding:24px 8px;text-align:center;font-size:32px;letter-spacing:6px;font-weight:800;color:#0351AB">{{WebUtility.HtmlEncode(code)}}</div>
        <p style="line-height:1.6">Vence en 5 minutos y solo puedes usarlo una vez. No lo compartas.</p>
        <p style="font-size:13px;line-height:1.6;color:#637381">Si no lo solicitaste, ignora este correo. Tu teléfono sigue siendo tu identificador; este código verifica tu correo.</p>
        </td></tr></table></td></tr></table></body></html>
        """;
}

public sealed class BrevoEmailSender(IHttpClientFactory clients, IOptions<EmailOptions> options) : IEmailSender
{
    public const string ClientName = "Alinea.BrevoEmail";
    public async Task<bool> SendAsync(string recipient, string code, Guid challengeId, string deviceHash, CancellationToken ct)
    {
        var o = options.Value;
        if (o.Provider != "Brevo" || !o.SendingEnabled || !EmailOptions.IsValid(o) || EmailOptions.Normalize(recipient) is null
            || code.Length != 6 || code.Any(c => c is < '0' or > '9')) return false;
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeout.CancelAfter(TimeSpan.FromSeconds(o.TimeoutSeconds));
        try
        {
            using var client = clients.CreateClient(ClientName);
            using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.brevo.com/v3/smtp/email")
            {
                Content = JsonContent.Create(new { sender = new { email = o.SenderEmail, name = o.SenderName },
                    to = new[] { new { email = recipient } }, subject = "Tu código de acceso a alinea.",
                    htmlContent = OtpEmailTemplate.Html(code), textContent = OtpEmailTemplate.Text(code) })
            };
            request.Headers.Add("api-key", o.ApiKey);
            using var response = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, timeout.Token);
            if (response.StatusCode != HttpStatusCode.Created || response.Content.Headers.ContentLength > 4096) return false;
            await using var stream = await response.Content.ReadAsStreamAsync(timeout.Token);
            var buffer = new byte[4097];
            var size = await stream.ReadAtLeastAsync(buffer, buffer.Length, false, timeout.Token);
            if (size > 4096) return false;
            using var json = JsonDocument.Parse(buffer.AsMemory(0, size));
            return json.RootElement.ValueKind == JsonValueKind.Object && json.RootElement.TryGetProperty("messageId", out var id)
                && id.ValueKind == JsonValueKind.String && !string.IsNullOrWhiteSpace(id.GetString());
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested) { return false; }
        catch (Exception ex) when (ex is HttpRequestException or IOException or JsonException) { return false; }
    }
}

