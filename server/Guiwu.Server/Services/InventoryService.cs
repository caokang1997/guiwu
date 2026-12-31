using Guiwu.Server.Contracts;
using Guiwu.Server.Data;
using Guiwu.Server.Models;
using Microsoft.EntityFrameworkCore;

namespace Guiwu.Server.Services;

/// <summary>物品与存放地点的核心业务逻辑，供 WebAPI 与 MVC 管理页共用。</summary>
public class InventoryService(AppDbContext db)
{
    public const int MaxLocationDepth = 3;
    public const int MaxPhotos = 6;

    private sealed record LocationRow(
        int Id, string Name, string Type, int? ParentId, string? Note, string? CoverImage,
        int SortOrder, DateTime CreatedAt, DateTime UpdatedAt);

    /// <summary>一次性载入地点树与数量统计，避免逐条查询路径。</summary>
    private sealed class Snapshot
    {
        private readonly Dictionary<int, LocationRow> _map;
        private readonly Dictionary<int, List<LocationRow>> _children;
        private readonly Dictionary<int, int> _directQty;
        private readonly Dictionary<int, (int ItemCount, int DescendantCount)> _stats = new();

        public Snapshot(IEnumerable<LocationRow> locations, IEnumerable<(int LocationId, int Quantity)> items)
        {
            var rows = locations.ToList();
            _map = rows.ToDictionary(x => x.Id);
            _children = rows.GroupBy(x => x.ParentId ?? 0)
                .ToDictionary(g => g.Key, g => g.OrderBy(x => x.SortOrder).ThenBy(x => x.Id).ToList());
            _directQty = rows.ToDictionary(x => x.Id, _ => 0);
            foreach (var (locationId, quantity) in items)
            {
                if (_directQty.ContainsKey(locationId))
                {
                    _directQty[locationId] += quantity;
                }
            }

            Roots = _children.TryGetValue(0, out var roots) ? roots : [];
        }

        public List<LocationRow> Roots { get; }

        public LocationRow? Find(int id) => _map.GetValueOrDefault(id);

        public bool Contains(int id) => _map.ContainsKey(id);

        public List<LocationRow> ChildrenOf(int id) => _children.TryGetValue(id, out var list) ? list : [];

        public int DirectQty(int id) => _directQty.GetValueOrDefault(id);

        public int Depth(int id)
        {
            var depth = 0;
            var current = Find(id);
            while (current != null && depth < 16)
            {
                depth++;
                current = current.ParentId.HasValue ? Find(current.ParentId.Value) : null;
            }
            return depth;
        }

        /// <summary>节点到根节点的完整路径（根在前）。</summary>
        public List<LocationRow> PathOf(int id)
        {
            var path = new List<LocationRow>();
            var current = Find(id);
            while (current != null && path.Count < 16)
            {
                path.Add(current);
                current = current.ParentId.HasValue ? Find(current.ParentId.Value) : null;
            }
            path.Reverse();
            return path;
        }

        public (int ItemCount, int DescendantCount) StatsOf(int id)
        {
            if (_stats.TryGetValue(id, out var cached))
            {
                return cached;
            }

            var itemCount = DirectQty(id);
            var descendants = 0;
            foreach (var child in ChildrenOf(id))
            {
                var childStats = StatsOf(child.Id);
                itemCount += childStats.ItemCount;
                descendants += 1 + childStats.DescendantCount;
            }

            var result = (itemCount, descendants);
            _stats[id] = result;
            return result;
        }

        /// <summary>自身及所有后代节点 Id。</summary>
        public HashSet<int> SubtreeIds(int id)
        {
            var ids = new HashSet<int>();
            void Walk(int current)
            {
                if (!ids.Add(current)) return;
                foreach (var child in ChildrenOf(current))
                {
                    Walk(child.Id);
                }
            }
            Walk(id);
            return ids;
        }

        /// <summary>子树高度（叶子为 0）。</summary>
        public int HeightOf(int id)
        {
            var children = ChildrenOf(id);
            var height = 0;
            foreach (var child in children)
            {
                height = Math.Max(height, 1 + HeightOf(child.Id));
            }
            return height;
        }
    }

    private async Task<Snapshot> LoadSnapshotAsync()
    {
        var locations = await db.Locations.AsNoTracking()
            .OrderBy(x => x.SortOrder).ThenBy(x => x.Id)
            .Select(x => new LocationRow(x.Id, x.Name, x.Type, x.ParentId, x.Note, x.CoverImage,
                x.SortOrder, x.CreatedAt, x.UpdatedAt))
            .ToListAsync();
        var itemQuantities = await db.Items.AsNoTracking()
            .Select(x => new { x.LocationId, x.Quantity })
            .ToListAsync();
        return new Snapshot(locations, itemQuantities.Select(x => (x.LocationId, x.Quantity)));
    }

    // ---------------------------------------------------------------- 首页

    public async Task<HomeDto> GetHomeAsync()
    {
        var snapshot = await LoadSnapshotAsync();
        var items = await db.Items.AsNoTracking()
            .Include(x => x.Photos)
            .OrderByDescending(x => x.UpdatedAt).ThenByDescending(x => x.Id)
            .ToListAsync();

        var totalQuantity = items.Sum(x => x.Quantity);
        var now = DateTime.Now;
        var monthStart = new DateTime(now.Year, now.Month, 1);
        var addedThisMonth = items.Count(x => x.CreatedAt >= monthStart);

        var spaces = snapshot.Roots.Select(room =>
        {
            var stats = snapshot.StatsOf(room.Id);
            var subtree = snapshot.SubtreeIds(room.Id);
            var names = subtree.Where(id => id != room.Id)
                .Select(id => snapshot.Find(id)!)
                .OrderBy(x => x.SortOrder).ThenBy(x => x.Id)
                .Select(x => x.Name)
                .ToArray();
            return new HomeSpaceDto(room.Id, room.Name, room.Type, room.CoverImage, stats.ItemCount, stats.DescendantCount, names);
        }).ToArray();

        var recent = items.Take(3)
            .Select(item => new RecentItemDto(
                item.Id,
                item.Name,
                CoverUrlOf(item.Photos),
                PathTextOf(snapshot, item.LocationId),
                UpdatedLabel(item.UpdatedAt),
                item.UpdatedAt))
            .ToArray();

        return new HomeDto(
            GreetingName: "小满",
            HouseholdName: "小满的家",
            TotalItemQuantity: totalQuantity,
            TotalItemRecords: items.Count,
            LocationCount: CountLocations(snapshot),
            RoomCount: snapshot.Roots.Count,
            AddedThisMonth: addedThisMonth,
            Spaces: spaces,
            RecentItems: recent);
    }

    private static int CountLocations(Snapshot snapshot)
    {
        var count = 0;
        foreach (var room in snapshot.Roots)
        {
            count += snapshot.SubtreeIds(room.Id).Count;
        }
        return count;
    }

    // ---------------------------------------------------------------- 物品

    public async Task<ItemListDto> GetItemsAsync(
        string? q, string? category, int? locationId, string? sort, int? page = null, int? pageSize = null)
    {
        var snapshot = await LoadSnapshotAsync();
        var items = await db.Items.AsNoTracking()
            .Include(x => x.Photos)
            .ToListAsync();

        var totalQuantity = items.Sum(x => x.Quantity);
        var categoryTotals = ItemCategories.All.ToDictionary(name => name, _ => 0);
        foreach (var item in items)
        {
            categoryTotals[item.Category] = categoryTotals.GetValueOrDefault(item.Category) + item.Quantity;
        }
        var categories = ItemCategories.All
            .Select(name => new CategoryCountDto(name, categoryTotals.GetValueOrDefault(name)))
            .ToArray();

        IEnumerable<Item> filtered = items;
        var keyword = (q ?? string.Empty).Trim();
        if (keyword.Length > 0)
        {
            filtered = filtered.Where(item =>
                Contains(item.Name, keyword)
                || Contains(item.Category, keyword)
                || Contains(item.Note, keyword)
                || Contains(item.Tags, keyword)
                || Contains(PathTextOf(snapshot, item.LocationId), keyword));
        }

        var categoryFilter = (category ?? string.Empty).Trim();
        if (categoryFilter.Length > 0 && categoryFilter != "全部")
        {
            filtered = filtered.Where(item => item.Category == categoryFilter);
        }

        if (locationId.HasValue && locationId.Value > 0)
        {
            var allowed = snapshot.Contains(locationId.Value)
                ? snapshot.SubtreeIds(locationId.Value)
                : [];
            filtered = filtered.Where(item => allowed.Contains(item.LocationId));
        }

        var list = filtered.ToList();
        var filteredQuantity = list.Sum(x => x.Quantity);
        list = (sort ?? "recent").ToLowerInvariant() switch
        {
            "name" => list.OrderBy(x => x.Name, StringComparer.Create(System.Globalization.CultureInfo.GetCultureInfo("zh-CN"), false)).ThenByDescending(x => x.UpdatedAt).ToList(),
            "quantity" => list.OrderByDescending(x => x.Quantity).ThenByDescending(x => x.UpdatedAt).ToList(),
            _ => list.OrderByDescending(x => x.UpdatedAt).ThenByDescending(x => x.Id).ToList()
        };

        var total = list.Count;
        var usePaging = pageSize.HasValue && pageSize.Value > 0;
        var currentPage = usePaging ? Math.Max(1, page ?? 1) : 1;
        var currentPageSize = usePaging ? Math.Clamp(pageSize!.Value, 1, 100) : total;
        var pagedItems = usePaging
            ? list.Skip((currentPage - 1) * currentPageSize).Take(currentPageSize).ToList()
            : list;
        var hasMore = usePaging && currentPage * currentPageSize < total;

        return new ItemListDto(
            Total: total,
            TotalQuantity: totalQuantity,
            FilteredQuantity: filteredQuantity,
            Categories: categories,
            Items: pagedItems.Select(item => ToSummary(item, snapshot)).ToArray(),
            Page: currentPage,
            PageSize: currentPageSize,
            HasMore: hasMore);
    }

    public async Task<ItemDetailDto?> GetItemAsync(int id)
    {
        var item = await db.Items.AsNoTracking()
            .Include(x => x.Photos)
            .FirstOrDefaultAsync(x => x.Id == id);
        if (item == null) return null;

        var snapshot = await LoadSnapshotAsync();
        var path = snapshot.PathOf(item.LocationId);
        var photos = item.Photos.OrderByDescending(x => x.IsCover).ThenBy(x => x.SortOrder).ThenBy(x => x.Id)
            .Select(x => new ItemPhotoDto(x.Id, x.Url, x.IsCover))
            .ToArray();
        return new ItemDetailDto(
            item.Id,
            item.Name,
            item.Category,
            item.Quantity,
            item.Note,
            item.IsFavorite,
            SplitTags(item.Tags),
            item.LocationId,
            string.Join(" · ", path.Select(x => x.Name)),
            path.Select(x => new LocationBriefDto(x.Id, x.Name, x.Type)).ToArray(),
            photos,
            item.CreatedAt,
            item.UpdatedAt,
            UpdatedLabel(item.UpdatedAt),
            item.CreatedAt.ToString("yyyy.MM.dd"));
    }

    public async Task<ItemDetailDto> CreateItemAsync(SaveItemRequest request)
    {
        var snapshot = await LoadSnapshotAsync();
        var (name, category, quantity, locationId, note, tags) = ValidateItemFields(request, snapshot);
        var photos = NormalizePhotos(request.Photos, request.CoverPhotoUrl, []);

        var now = DateTime.Now;
        var item = new Item
        {
            Name = name,
            Category = category,
            Quantity = quantity,
            LocationId = locationId,
            Note = note,
            Tags = tags,
            IsFavorite = request.IsFavorite ?? false,
            CreatedAt = now,
            UpdatedAt = now,
            Photos = BuildPhotoEntities(photos, now)
        };
        db.Items.Add(item);
        await db.SaveChangesAsync();
        return (await GetItemAsync(item.Id))!;
    }

    public async Task<ItemDetailDto> UpdateItemAsync(int id, SaveItemRequest request)
    {
        var item = await db.Items.Include(x => x.Photos).FirstOrDefaultAsync(x => x.Id == id);
        if (item == null) throw new InventoryException(404, "物品不存在或已被删除。");

        var snapshot = await LoadSnapshotAsync();
        var (name, category, quantity, locationId, note, tags) = ValidateItemFields(request, snapshot);

        var existingUrls = item.Photos.OrderByDescending(x => x.IsCover).ThenBy(x => x.SortOrder)
            .Select(x => x.Url).ToList();
        // Photos 为 null 表示本次不修改照片；空数组表示清空照片。
        var photos = request.Photos == null
            ? NormalizePhotos(existingUrls, request.CoverPhotoUrl, existingUrls)
            : NormalizePhotos(request.Photos, request.CoverPhotoUrl, existingUrls);

        item.Name = name;
        item.Category = category;
        item.Quantity = quantity;
        item.LocationId = locationId;
        item.Note = note;
        item.Tags = tags;
        if (request.IsFavorite.HasValue) item.IsFavorite = request.IsFavorite.Value;
        item.UpdatedAt = DateTime.Now;

        db.ItemPhotos.RemoveRange(item.Photos);
        item.Photos.Clear();
        foreach (var p in photos)
        {
            item.Photos.Add(new ItemPhoto
            {
                ItemId = item.Id,
                Url = p.Url,
                IsCover = p.IsCover,
                SortOrder = p.SortOrder,
                CreatedAt = item.UpdatedAt
            });
        }

        await db.SaveChangesAsync();
        return (await GetItemAsync(item.Id))!;
    }

    public async Task DeleteItemAsync(int id)
    {
        var item = await db.Items.FirstOrDefaultAsync(x => x.Id == id);
        if (item == null) throw new InventoryException(404, "物品不存在或已被删除。");
        db.Items.Remove(item);
        await db.SaveChangesAsync();
    }

    public async Task<ItemDetailDto> MoveItemAsync(int id, int locationId)
    {
        var item = await db.Items.FirstOrDefaultAsync(x => x.Id == id);
        if (item == null) throw new InventoryException(404, "物品不存在或已被删除。");
        var snapshot = await LoadSnapshotAsync();
        if (locationId <= 0) throw new InventoryException(400, "请选择要移动到的存放地点。");
        if (!snapshot.Contains(locationId)) throw new InventoryException(400, "目标存放地点不存在。");

        item.LocationId = locationId;
        item.UpdatedAt = DateTime.Now;
        await db.SaveChangesAsync();
        return (await GetItemAsync(id))!;
    }

    public async Task<bool> ToggleFavoriteAsync(int id, bool? isFavorite)
    {
        var item = await db.Items.FirstOrDefaultAsync(x => x.Id == id);
        if (item == null) throw new InventoryException(404, "物品不存在或已被删除。");
        item.IsFavorite = isFavorite ?? !item.IsFavorite;
        // 收藏仅改变标记，不刷新“最近收纳”的时间。
        await db.SaveChangesAsync();
        return item.IsFavorite;
    }

    private static (string Name, string Category, int Quantity, int LocationId, string? Note, string? Tags)
        ValidateItemFields(SaveItemRequest request, Snapshot snapshot)
    {
        var name = (request.Name ?? string.Empty).Trim();
        if (name.Length == 0) throw new InventoryException(400, "请填写物品名称。");
        if (name.Length > 60) throw new InventoryException(400, "物品名称最多 60 个字。");

        if (request.Quantity < 1 || request.Quantity > 999)
            throw new InventoryException(400, "数量需要在 1 到 999 之间。");

        if (request.LocationId <= 0) throw new InventoryException(400, "请选择存放地点。");
        if (!snapshot.Contains(request.LocationId)) throw new InventoryException(400, "存放地点不存在，请重新选择。");

        var rawCategory = (request.Category ?? string.Empty).Trim();
        var category = ItemCategories.All.Contains(rawCategory) ? rawCategory : ItemCategories.Other;

        var note = (request.Note ?? string.Empty).Trim();
        if (note.Length > 300) throw new InventoryException(400, "收纳备注最多 300 个字。");
        if (note.Length == 0) note = null;

        string? tags = null;
        if (request.Tags is { Length: > 0 })
        {
            var cleaned = request.Tags
                .Select(t => (t ?? string.Empty).Trim())
                .Where(t => t.Length > 0)
                .Distinct()
                .Take(6)
                .ToList();
            if (cleaned.Any(t => t.Length > 12)) throw new InventoryException(400, "单个标签最多 12 个字。");
            var joined = string.Join(",", cleaned);
            if (joined.Length > 120) throw new InventoryException(400, "标签总长度不能超过 120 个字。");
            tags = joined.Length == 0 ? null : joined;
        }

        return (name, category, request.Quantity, request.LocationId, note, tags);
    }

    private static List<(string Url, bool IsCover, int SortOrder)> NormalizePhotos(
        List<string>? photos, string? coverPhotoUrl, List<string> fallbackCoverOrder)
    {
        var list = new List<string>();
        foreach (var raw in photos ?? [])
        {
            var url = (raw ?? string.Empty).Trim();
            if (url.Length == 0) continue;
            if (!IsAllowedPhotoUrl(url)) throw new InventoryException(400, "照片地址不合法。");
            if (!list.Contains(url)) list.Add(url);
        }
        if (list.Count > MaxPhotos) throw new InventoryException(400, $"最多保存 {MaxPhotos} 张照片。");

        var cover = (coverPhotoUrl ?? string.Empty).Trim();
        var coverIndex = list.IndexOf(cover);
        if (coverIndex < 0)
        {
            // 未指定封面（或封面已被移除）时，优先沿用原有封面，否则用第一张。
            coverIndex = 0;
            foreach (var old in fallbackCoverOrder)
            {
                var idx = list.IndexOf(old);
                if (idx >= 0)
                {
                    coverIndex = idx;
                    break;
                }
            }
        }

        return list.Select((url, index) => (url, index == coverIndex, index)).ToList();
    }

    private static bool IsAllowedPhotoUrl(string url)
    {
        if (url.Length > 250 || !url.StartsWith('/') || url.StartsWith("//")) return false;
        return url.StartsWith("/uploads/", StringComparison.Ordinal)
            || url.StartsWith("/images/", StringComparison.Ordinal);
    }

    private static List<ItemPhoto> BuildPhotoEntities(List<(string Url, bool IsCover, int SortOrder)> photos, DateTime now)
        => photos.Select(p => new ItemPhoto
        {
            Url = p.Url,
            IsCover = p.IsCover,
            SortOrder = p.SortOrder,
            CreatedAt = now
        }).ToList();

    private static ItemSummaryDto ToSummary(Item item, Snapshot snapshot)
    {
        var path = snapshot.PathOf(item.LocationId);
        return new ItemSummaryDto(
            item.Id,
            item.Name,
            item.Category,
            item.Quantity,
            item.IsFavorite,
            item.LocationId,
            string.Join(" · ", path.Select(x => x.Name)),
            path.Select(x => new LocationBriefDto(x.Id, x.Name, x.Type)).ToArray(),
            CoverUrlOf(item.Photos),
            item.Photos.Count,
            item.CreatedAt,
            item.UpdatedAt,
            UpdatedLabel(item.UpdatedAt));
    }

    private static string? CoverUrlOf(IEnumerable<ItemPhoto> photos)
        => photos.OrderByDescending(x => x.IsCover).ThenBy(x => x.SortOrder).ThenBy(x => x.Id)
            .Select(x => x.Url).FirstOrDefault();

    private static string[] SplitTags(string? tags)
        => string.IsNullOrWhiteSpace(tags)
            ? []
            : tags.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

    private static bool Contains(string? source, string keyword)
        => !string.IsNullOrEmpty(source) && source.Contains(keyword, StringComparison.OrdinalIgnoreCase);

    private static string PathTextOf(Snapshot snapshot, int locationId)
        => string.Join(" · ", snapshot.PathOf(locationId).Select(x => x.Name));

    private static string UpdatedLabel(DateTime value)
    {
        var today = DateTime.Today;
        var date = value.Date;
        if (date == today) return "今天";
        if (date == today.AddDays(-1)) return "昨天";
        return date.Year == today.Year ? date.ToString("MM.dd") : date.ToString("yyyy.MM.dd");
    }

    // ---------------------------------------------------------------- 存放地点

    public async Task<LocationTreeDto> GetLocationTreeAsync()
    {
        var snapshot = await LoadSnapshotAsync();
        var totalRecords = await db.Items.CountAsync();
        var rooms = snapshot.Roots.Select(room => ToNode(room, snapshot)).ToArray();
        var totalQuantity = rooms.Sum(x => x.ItemCount);
        var locationCount = rooms.Sum(room => snapshot.SubtreeIds(room.Id).Count);

        return new LocationTreeDto(
            RoomCount: rooms.Length,
            LocationCount: locationCount,
            TotalItemQuantity: totalQuantity,
            TotalItemRecords: totalRecords,
            Distribution: rooms.Select(room => new DistributionDto(room.Id, room.Name, room.ItemCount)).ToArray(),
            Rooms: rooms);
    }

    public async Task<LocationDetailDto?> GetLocationAsync(int id)
    {
        var snapshot = await LoadSnapshotAsync();
        var row = snapshot.Find(id);
        return row == null ? null : ToDetail(row, snapshot);
    }

    public async Task<LocationDetailDto> CreateLocationAsync(SaveLocationRequest request)
    {
        var snapshot = await LoadSnapshotAsync();
        var (name, note) = ValidateLocationText(request);
        var (parentId, type) = ResolveParentAndType(request, snapshot);
        var coverImage = NormalizeCoverImage(request.CoverImage);
        var sortOrder = snapshot.ChildrenOf(parentId ?? 0).Select(x => x.SortOrder).DefaultIfEmpty(0).Max() + 1;

        var now = DateTime.Now;
        var location = new Location
        {
            Name = name,
            Type = type,
            ParentId = parentId,
            Note = note,
            CoverImage = coverImage,
            SortOrder = sortOrder,
            CreatedAt = now,
            UpdatedAt = now
        };
        db.Locations.Add(location);
        await db.SaveChangesAsync();
        return (await GetLocationAsync(location.Id))!;
    }

    public async Task<LocationDetailDto> UpdateLocationAsync(int id, SaveLocationRequest request)
    {
        var locations = await db.Locations.ToListAsync();
        var location = locations.FirstOrDefault(x => x.Id == id);
        if (location == null) throw new InventoryException(404, "存放地点不存在或已被删除。");

        var rows = locations.Select(x => new LocationRow(x.Id, x.Name, x.Type, x.ParentId, x.Note, x.CoverImage,
            x.SortOrder, x.CreatedAt, x.UpdatedAt)).ToList();
        var snapshot = new Snapshot(rows, []);

        var (name, note) = ValidateLocationText(request);
        var (newParentId, requestedType) = ResolveParentAndType(request, snapshot);
        var coverImage = NormalizeCoverImage(request.CoverImage);

        if (newParentId.HasValue)
        {
            if (newParentId.Value == id) throw new InventoryException(400, "上级地点不能选择它自己。");
            var forbidden = snapshot.SubtreeIds(id);
            if (forbidden.Contains(newParentId.Value))
                throw new InventoryException(400, "不能把地点移动到它自己的子空间下。");

            var newDepth = snapshot.Depth(newParentId.Value) + 1;
            var height = snapshot.HeightOf(id);
            if (newDepth + height > MaxLocationDepth)
                throw new InventoryException(400, "存放地点最多三级（例如：卧室 › 衣柜 › 顶层收纳箱），请先调整子空间。");
        }

        var parentChanged = location.ParentId != newParentId;
        location.Name = name;
        location.Note = note;
        location.CoverImage = coverImage;
        location.ParentId = newParentId;
        location.Type = newParentId.HasValue ? requestedType : LocationTypes.Room;
        if (parentChanged)
        {
            location.SortOrder = snapshot.ChildrenOf(newParentId ?? 0)
                .Where(x => x.Id != id).Select(x => x.SortOrder).DefaultIfEmpty(0).Max() + 1;
        }
        location.UpdatedAt = DateTime.Now;
        await db.SaveChangesAsync();
        return (await GetLocationAsync(location.Id))!;
    }

    public async Task DeleteLocationAsync(int id)
    {
        var location = await db.Locations.FirstOrDefaultAsync(x => x.Id == id);
        if (location == null) throw new InventoryException(404, "存放地点不存在或已被删除。");

        var hasChildren = await db.Locations.AnyAsync(x => x.ParentId == id);
        if (hasChildren) throw new InventoryException(409, "请先删除或移动它的子空间，再删除这个地点。");

        var quantities = await db.Items.Where(x => x.LocationId == id).Select(x => x.Quantity).ToListAsync();
        if (quantities.Count > 0)
        {
            throw new InventoryException(409, $"这个地点里还有 {quantities.Sum()} 件物品，请先把它们移到别处。");
        }

        db.Locations.Remove(location);
        await db.SaveChangesAsync();
    }

    private static (string Name, string? Note) ValidateLocationText(SaveLocationRequest request)
    {
        var name = (request.Name ?? string.Empty).Trim();
        if (name.Length == 0) throw new InventoryException(400, "请填写地点名称。");
        if (name.Length > 40) throw new InventoryException(400, "地点名称最多 40 个字。");
        var note = (request.Note ?? string.Empty).Trim();
        if (note.Length > 120) throw new InventoryException(400, "备注说明最多 120 个字。");
        return (name, note.Length == 0 ? null : note);
    }

    /// <summary>校验并规范地点图片地址；空白表示移除图片。</summary>
    private static string? NormalizeCoverImage(string? raw)
    {
        var url = (raw ?? string.Empty).Trim();
        if (url.Length == 0) return null;
        if (url.Length > MaxCoverImageLength || !IsAllowedPhotoUrl(url))
            throw new InventoryException(400, "地点图片地址不合法。");
        return url;
    }

    private const int MaxCoverImageLength = 200;

    private static (int? ParentId, string Type) ResolveParentAndType(SaveLocationRequest request, Snapshot snapshot)
    {
        if (!request.ParentId.HasValue)
        {
            return (null, LocationTypes.Room);
        }

        var parentId = request.ParentId.Value;
        var parent = snapshot.Find(parentId);
        if (parent == null) throw new InventoryException(400, "上级地点不存在，请重新选择。");

        if (snapshot.Depth(parentId) + 1 > MaxLocationDepth)
            throw new InventoryException(400, "存放地点最多三级（例如：卧室 › 衣柜 › 顶层收纳箱）。");

        var type = LocationTypes.Normalize(request.Type);
        if (type == LocationTypes.Room) type = LocationTypes.Other;
        return (parentId, type);
    }

    private static LocationNodeDto ToNode(LocationRow row, Snapshot snapshot)
    {
        var stats = snapshot.StatsOf(row.Id);
        var path = snapshot.PathOf(row.Id);
        var children = snapshot.ChildrenOf(row.Id).Select(child => ToNode(child, snapshot)).ToArray();
        return new LocationNodeDto(
            row.Id,
            row.Name,
            row.Type,
            row.ParentId,
            row.Note,
            row.CoverImage,
            row.SortOrder,
            snapshot.DirectQty(row.Id),
            stats.ItemCount,
            children.Length,
            stats.DescendantCount,
            string.Join(" · ", path.Select(x => x.Name)),
            path.Select(x => new LocationBriefDto(x.Id, x.Name, x.Type)).ToArray(),
            row.CreatedAt,
            row.UpdatedAt,
            children);
    }

    private static LocationDetailDto ToDetail(LocationRow row, Snapshot snapshot)
    {
        var stats = snapshot.StatsOf(row.Id);
        var path = snapshot.PathOf(row.Id);
        return new LocationDetailDto(
            row.Id,
            row.Name,
            row.Type,
            row.ParentId,
            row.Note,
            row.CoverImage,
            row.SortOrder,
            snapshot.DirectQty(row.Id),
            stats.ItemCount,
            snapshot.ChildrenOf(row.Id).Count,
            stats.DescendantCount,
            string.Join(" · ", path.Select(x => x.Name)),
            path.Select(x => new LocationBriefDto(x.Id, x.Name, x.Type)).ToArray(),
            row.CreatedAt,
            row.UpdatedAt);
    }
}
