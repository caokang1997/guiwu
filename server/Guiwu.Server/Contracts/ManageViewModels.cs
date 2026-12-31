namespace Guiwu.Server.Contracts;

public record ManageHomeVm(HomeDto Home, LocationTreeDto Tree, ItemSummaryDto[] Recent);

public record ManageItemsVm(
    ItemListDto Result,
    LocationTreeDto Tree,
    string? Q,
    string? Category,
    int? LocationId,
    string? Sort);

public record LocationFlatRow(
    int Id,
    string Name,
    string Type,
    string PathText,
    int Depth,
    int DirectItemCount,
    int ItemCount,
    int DescendantCount,
    string? Note);

public record ManageLocationsVm(LocationTreeDto Tree, LocationFlatRow[] Rows);
