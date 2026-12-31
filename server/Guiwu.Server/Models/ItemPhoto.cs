using System.ComponentModel.DataAnnotations;

namespace Guiwu.Server.Models;

/// <summary>物品的存档照片，保存可访问的相对地址。</summary>
public class ItemPhoto
{
    public int Id { get; set; }

    public int ItemId { get; set; }
    public Item? Item { get; set; }

    [MaxLength(300)]
    public string Url { get; set; } = string.Empty;

    public bool IsCover { get; set; }
    public int SortOrder { get; set; }
    public DateTime CreatedAt { get; set; }
}
