using System.Net;
using System.Text.Json;
using Alinea.Api.Features.Auth;
using Microsoft.Extensions.Options;
using Xunit;

namespace Alinea.Api.Tests;

public sealed class OtpEmailTemplateTests
{
    [Fact]
    public async Task Provider_uses_configured_public_assets_and_contiguous_synthetic_code_without_network()
    {
        var options = new EmailOptions { Provider = "Brevo", SendingEnabled = true, ApiKey = "synthetic",
            SenderEmail = "access@example.invalid", LogoUrl = "https://assets.example.invalid/logo.png?v=1&x=2",
            SecurityIllustrationUrl = "https://assets.example.invalid/security.png" };
        using var handler = new Capture();
        Assert.True(await new BrevoEmailSender(new Clients(handler), Options.Create(options))
            .SendAsync("pilot@example.invalid", "423605", Guid.NewGuid(), "device", default));
        using var json = JsonDocument.Parse(handler.Payload!);
        var html = json.RootElement.GetProperty("htmlContent").GetString()!;
        Assert.Contains("logo.png?v=1&amp;x=2", html);
        Assert.Contains("https://assets.example.invalid/security.png", html);
        Assert.Contains("alt=\"AlineaApp\"", html);
        Assert.DoesNotContain("localhost", html);
        Assert.DoesNotContain("<script", html);
        Assert.DoesNotContain("alinea.</div>", html);
        Assert.Contains("5 minutos", html);
        Assert.Contains("este código verifica tu correo", html);
        Assert.Contains("423605", json.RootElement.GetProperty("textContent").GetString());
        Assert.Contains(">4</span><span", html);
        Assert.Contains(">5</span>", html);
        Assert.Equal(1, handler.Calls);
    }

    [Fact]
    public void Missing_images_preserve_brand_code_expiry_and_security_text()
    {
        var html = OtpEmailTemplate.Html("423605");
        Assert.Contains("AlineaApp", html); Assert.DoesNotContain("<img", html);
        Assert.Contains("No lo compartas", html); Assert.Contains("5 minutos", html);
        Assert.Contains(">4</span><span", html);
    }

    [Theory]
    [InlineData("https://assets.example.invalid/logo.png", true)]
    [InlineData("", true)]
    [InlineData("http://localhost:8080/logo.png", false)]
    [InlineData("https://127.0.0.1/logo.png", false)]
    [InlineData("data:image/png;base64,example", false)]
    [InlineData("javascript:alert(1)", false)]
    public void Image_configuration_requires_public_https(string url, bool expected)
        => Assert.Equal(expected, EmailOptions.IsValid(new EmailOptions { LogoUrl = url }));

    private sealed class Clients(HttpMessageHandler handler) : IHttpClientFactory
    { public HttpClient CreateClient(string name) => new(handler, false); }
    private sealed class Capture : HttpMessageHandler
    {
        public string? Payload { get; private set; }
        public int Calls { get; private set; }
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            Calls++; Payload = await request.Content!.ReadAsStringAsync(ct);
            return new(HttpStatusCode.Created) { Content = new StringContent("{\"messageId\":\"synthetic-accepted\"}") };
        }
    }
}
