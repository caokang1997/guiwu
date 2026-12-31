namespace Guiwu.Server.Models;

public static class LocationTypes
{
    public const string Room = "room";
    public const string Wardrobe = "wardrobe";
    public const string Drawer = "drawer";
    public const string Box = "box";
    public const string Shelf = "shelf";
    public const string Fridge = "fridge";
    public const string Other = "other";

    public static readonly string[] All = [Room, Wardrobe, Drawer, Box, Shelf, Fridge, Other];

    public static string Normalize(string? value)
    {
        var type = (value ?? string.Empty).Trim().ToLowerInvariant();
        return All.Contains(type) ? type : Other;
    }

    public static string DisplayName(string type) => type switch
    {
        Room => "房间",
        Wardrobe => "衣柜类收纳",
        Drawer => "抽屉类收纳",
        Box => "收纳箱类收纳",
        Shelf => "货架类收纳",
        Fridge => "冰箱类收纳",
        _ => "其他收纳"
    };
}

public static class ItemCategories
{
    public const string Other = "其他";

    /// <summary>分类目录顺序，也是界面筛选标签的展示顺序。</summary>
    public static readonly string[] All =
    [
        "衣物", "药品", "数码", "工具", "书籍", "日用", "食品", "出行", "儿童", Other
    ];

    public static string Normalize(string? value)
    {
        var category = (value ?? string.Empty).Trim();
        return category.Length == 0 ? Other : category;
    }
}
