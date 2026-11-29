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
    public string LogoUrl { get; set; } = "";
    public string SecurityIllustrationUrl { get; set; } = "";
    public int TimeoutSeconds { get; set; } = 3;
    public static string? Normalize(string? email) => email is { Length: > 3 and <= 254 }
        && !email.Any(char.IsControl) && MailAddress.TryCreate(email, out var address) && address.Address == email
        ? email.ToLowerInvariant() : null;
    public static bool IsValid(EmailOptions o) => o.Provider is "Disabled" or "DevelopmentMailbox" or "Brevo"
        && o.TimeoutSeconds is >= 1 and <= 5 && o.SenderName.Length is > 0 and <= 100 && !o.SenderName.Any(char.IsControl)
        && IsPublicImageUrl(o.LogoUrl) && IsPublicImageUrl(o.SecurityIllustrationUrl)
        && (!o.SendingEnabled || (Normalize(o.SenderEmail) is not null && o.ApiKey.Length is > 0 and <= 1024 && o.ApiKey.All(c => c is >= '!' and <= '~')));
    public bool Available => Provider == "DevelopmentMailbox" || (Provider == "Brevo" && SendingEnabled);
    private static bool IsPublicImageUrl(string value) => value == "" || (value.Length <= 2048
        && !value.Any(char.IsControl) && Uri.TryCreate(value, UriKind.Absolute, out var uri)
        && uri.Scheme == Uri.UriSchemeHttps && uri.HostNameType == UriHostNameType.Dns
        && uri.Host.Contains('.') && !uri.IsLoopback && uri.UserInfo == "");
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
    public static string Text(string code) => $"AlineaApp — Tu código de acceso es {code}. Vence en 5 minutos y solo puedes usarlo una vez. No lo compartas. Si no lo solicitaste, ignora este correo. Tu teléfono sigue siendo tu identificador; este código verifica tu correo.";
    public static string Html(string code, string logoUrl = "", string securityIllustrationUrl = "")
    {
        var logo = string.IsNullOrEmpty(logoUrl) ? "<span style=\"font-size:28px;font-weight:800;color:#081B43\">AlineaApp</span>"
            : $"<img src=\"{WebUtility.HtmlEncode(logoUrl)}\" alt=\"AlineaApp\" width=\"208\" height=\"43\" style=\"display:inline-block;width:208px;max-width:100%;height:auto;border:0;color:#081B43;font-size:28px;font-weight:bold\">";
        var illustration = string.IsNullOrEmpty(securityIllustrationUrl) ? ""
            : $"<img src=\"{WebUtility.HtmlEncode(securityIllustrationUrl)}\" alt=\"Un correo protegido para tu acceso\" width=\"200\" height=\"153\" style=\"display:inline-block;width:200px;max-width:100%;height:auto;border:0;color:#637381;font-size:14px\">";
        // Adjacent inline spans keep the six characters contiguous when copied.
        var digits = string.Concat(code.Select(digit => $"<span style=\"display:inline-block;width:14%;margin:0 1%;padding:16px 0;border-radius:16px;background:#E8F4FD;color:#0351AB;font-size:32px;line-height:1.4;font-weight:800;text-align:center\">{WebUtility.HtmlEncode(digit.ToString())}</span>"));
        return $$"""
        <!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
        <body style="margin:0;padding:0;background:#F0F7FF;color:#1C252E;font-family:'Plus Jakarta Sans',Arial,sans-serif;-webkit-text-size-adjust:100%">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F0F7FF"><tr><td align="center" style="padding:32px 12px">
        <!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFFFF" style="max-width:600px;background:#FFFFFF;border:1px solid #E4EEFA;border-radius:28px"><tr><td align="center" style="padding:36px 20px 24px">{{logo}}</td></tr>
        <tr><td align="center" style="padding:0 20px 12px">{{illustration}}</td></tr>
        <tr><td align="center" style="padding:0 20px 20px"><h1 style="margin:0 0 14px;font-size:28px;line-height:1.3;letter-spacing:-0.7px;color:#1C252E">Tu código para entrar</h1>
        <p style="margin:0;font-size:17px;line-height:1.6;color:#637381">Usa este código para continuar en <strong>AlineaApp.</strong></p></td></tr>
        <tr><td align="center" style="padding:12px 12px 28px"><div dir="ltr" style="white-space:nowrap;font-size:0;line-height:1;user-select:all">{{digits}}</div></td></tr>
        <tr><td style="padding:0 20px 24px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#EDF5FE" style="border-radius:16px;background:#EDF5FE"><tr><td style="padding:18px;text-align:center;font-size:15px;line-height:1.6;color:#17375F">Vence en <strong style="color:#0351AB">5 minutos</strong> y solo puedes usarlo una vez. <strong>No lo compartas.</strong></td></tr></table></td></tr>
        <tr><td align="center" style="padding:0 24px 32px"><p style="border-top:1px solid #E4E9EF;padding-top:20px;margin:0;font-size:14px;line-height:1.7;color:#637381">Si no lo solicitaste, ignora este correo. Tu teléfono sigue siendo tu identificador; este código verifica tu correo.</p>
        </td></tr></table><!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>
        """;
    }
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
                    to = new[] { new { email = recipient } }, subject = "Tu código de acceso a AlineaApp",
                    htmlContent = OtpEmailTemplate.Html(code, o.LogoUrl, o.SecurityIllustrationUrl), textContent = OtpEmailTemplate.Text(code) })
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

