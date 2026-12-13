using Microsoft.Extensions.Configuration;
using Xunit;

namespace Alinea.Api.Tests;

public sealed class SecretConfigurationTests
{
    [Fact]
    public void Mounted_files_map_nested_options_and_override_nonsecret_defaults()
    {
        var path = Path.Combine(Path.GetTempPath(), "alinea-secrets-" + Guid.NewGuid());
        Directory.CreateDirectory(path);
        try
        {
            File.WriteAllText(Path.Combine(path, "Auth__OtpKey"), new string('a', 64));
            File.WriteAllText(Path.Combine(path, "Database__ConnectionString"), "synthetic-only");
            var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
                { ["Auth:OtpKey"] = "nonsecret-default" }).AddKeyPerFile(path, optional: false).Build();
            Assert.Equal(new string('a', 64), config["Auth:OtpKey"]);
            Assert.Equal("synthetic-only", config["Database:ConnectionString"]);
            Assert.Null(config["Email:ApiKey"]);
        }
        finally { Directory.Delete(path, recursive: true); }
    }

    [Fact]
    public void Missing_optional_mount_does_not_change_local_configuration()
    {
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
            { ["Auth:OtpKey"] = "synthetic-existing-local" }).AddKeyPerFile(Path.Combine(Path.GetTempPath(), Guid.NewGuid().ToString()), optional: true).Build();
        Assert.Equal("synthetic-existing-local", config["Auth:OtpKey"]);
    }
}
