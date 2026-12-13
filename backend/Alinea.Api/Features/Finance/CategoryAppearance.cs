namespace Alinea.Api.Features.Finance;

// Stable identifiers only. Extend the catalog without changing stored categories.
public static class CategoryAppearance
{
    public static readonly HashSet<string> Icons = new(StringComparer.Ordinal)
    { "food", "cart", "car", "fuel", "home", "services", "health", "education", "technology", "entertainment", "shopping", "travel", "gift", "pets", "sports", "salary", "business", "investment", "more" };
    public static readonly HashSet<string> Colors = new(StringComparer.Ordinal)
    { "blue", "violet", "pink", "red", "orange", "amber", "green", "teal", "slate" };
    public static bool Valid(string? icon, string? color) => (icon is null || Icons.Contains(icon)) && (color is null || Colors.Contains(color));
}
