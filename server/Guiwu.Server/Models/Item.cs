using System.ComponentModel.DataAnnotations;

namespace Guiwu.Server.Models;

/// <summary>家庭物品。数量按“件”累计，照片单独存放在 ItemPhoto 中。</summary>
public class Item
{
    public int Id { get; set; }

    [MaxLength(60)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(20)]
    public string Category { get; set; } = ItemCategories.Other;

    public int Quantity { get; set; } = 1;

    public int LocationId { get; set; }
    public Location? Location { get; set; }

    [MaxLength(300)]
    public string? Note { get; set; }

    /// <summary>逗号分隔的标签，例如“冬装,换季收纳”。</summary>
    [MaxLength(120)]
    public string? Tags { get; set; }

    public bool IsFavorite { get; set; }

    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }

    public List<ItemPhoto> Photos { get; set; } = new();
}
