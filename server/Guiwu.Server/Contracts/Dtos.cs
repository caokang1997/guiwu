namespace Guiwu.Server.Contracts;

public record LocationBriefDto(int Id, string Name, string Type);

public record ItemPhotoDto(int Id, string Url, bool IsCover);

public record ItemSummaryDto(
    int Id,
    string Name,
    string Category,
    int Quantity,
    bool IsFavorite,
    int LocationId,
    string LocationPathText,
    LocationBriefDto[] LocationPath,
    string? CoverImage,
    int PhotoCount,
    DateTime CreatedAt,
    DateTime UpdatedAt,
    string UpdatedLabel);

public record ItemDetailDto(
    int Id,
    string Name,
    string Category,
    int Quantity,
    string? Note,
    bool IsFavorite,
    string[] Tags,
    int LocationId,
    string LocationPathText,
    LocationBriefDto[] LocationPath,
    ItemPhotoDto[] Photos,
    DateTime CreatedAt,
    DateTime UpdatedAt,
    string UpdatedLabel,
    string ArchivedDate);

public record CategoryCountDto(string Name, int Count);

public record ItemListDto(
    int Total,
    int TotalQuantity,
    int FilteredQuantity,
    CategoryCountDto[] Categories,
    ItemSummaryDto[] Items,
    int Page,
    int PageSize,
    bool HasMore);

public record HomeSpaceDto(
    int Id,
    string Name,
    string Type,
    string? CoverImage,
    int ItemCount,
    int DescendantCount,
    string[] SubspaceNames);

public record RecentItemDto(
    int Id,
    string Name,
    string? CoverImage,
    string LocationPathText,
    string UpdatedLabel,
    DateTime UpdatedAt);

public record HomeDto(
    string GreetingName,
    string HouseholdName,
    int TotalItemQuantity,
    int TotalItemRecords,
    int LocationCount,
    int RoomCount,
    int AddedThisMonth,
    HomeSpaceDto[] Spaces,
    RecentItemDto[] RecentItems);

public record LocationNodeDto(
    int Id,
    string Name,
    string Type,
    int? ParentId,
    string? Note,
    string? CoverImage,
    int SortOrder,
    int DirectItemCount,
    int ItemCount,
    int ChildCount,
    int DescendantCount,
    string PathText,
    LocationBriefDto[] Path,
    DateTime CreatedAt,
    DateTime UpdatedAt,
    LocationNodeDto[] Children);

public record DistributionDto(int RoomId, string Name, int ItemCount);

public record LocationTreeDto(
    int RoomCount,
    int LocationCount,
    int TotalItemQuantity,
    int TotalItemRecords,
    DistributionDto[] Distribution,
    LocationNodeDto[] Rooms);

public record LocationDetailDto(
    int Id,
    string Name,
    string Type,
    int? ParentId,
    string? Note,
    string? CoverImage,
    int SortOrder,
    int DirectItemCount,
    int ItemCount,
    int ChildCount,
    int DescendantCount,
    string PathText,
    LocationBriefDto[] Path,
    DateTime CreatedAt,
    DateTime UpdatedAt);

/// <summary>物品新增 / 编辑请求。Photos 为照片地址列表，第一张或 CoverPhotoUrl 指定的作为封面。</summary>
public class SaveItemRequest
{
    public string? Name { get; set; }
    public string? Category { get; set; }
    public int Quantity { get; set; } = 1;
    public int LocationId { get; set; }
    public string? Note { get; set; }
    public string[]? Tags { get; set; }
    public List<string>? Photos { get; set; }
    public string? CoverPhotoUrl { get; set; }
    public bool? IsFavorite { get; set; }
}

public class MoveItemRequest
{
    public int LocationId { get; set; }
}

public class FavoriteRequest
{
    public bool? IsFavorite { get; set; }
}

public class SaveLocationRequest
{
    public string? Name { get; set; }
    public string? Type { get; set; }
    public int? ParentId { get; set; }
    public string? Note { get; set; }
    /// <summary>地点图片地址；传空或 null 表示不设置 / 移除图片。</summary>
    public string? CoverImage { get; set; }
}
