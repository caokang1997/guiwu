using System.ComponentModel.DataAnnotations;

namespace Guiwu.Server.Models;

/// <summary>存放地点。顶层节点是房间，其余节点是房间内的子空间（最多三级）。</summary>
public class Location
{
    public int Id { get; set; }

    [MaxLength(40)]
    public string Name { get; set; } = string.Empty;

    /// <summary>room / wardrobe / drawer / box / shelf / fridge / other</summary>
    [MaxLength(20)]
    public string Type { get; set; } = LocationTypes.Other;

    public int? ParentId { get; set; }
    public Location? Parent { get; set; }
    public List<Location> Children { get; set; } = new();

    [MaxLength(120)]
    public string? Note { get; set; }

    [MaxLength(200)]
    public string? CoverImage { get; set; }

    public int SortOrder { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }

    public List<Item> Items { get; set; } = new();
}
