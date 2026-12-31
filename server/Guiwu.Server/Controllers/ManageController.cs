using Guiwu.Server.Contracts;
using Guiwu.Server.Services;
using Microsoft.AspNetCore.Mvc;

namespace Guiwu.Server.Controllers;

/// <summary>服务端渲染的 MVC 管理概览，方便在桌面端查看全屋收纳情况。</summary>
[Route("manage")]
public class ManageController(InventoryService inventory) : Controller
{
    [HttpGet("")]
    public async Task<IActionResult> Index()
    {
        var home = await inventory.GetHomeAsync();
        var tree = await inventory.GetLocationTreeAsync();
        var items = await inventory.GetItemsAsync(null, null, null, "recent");
        return View(new ManageHomeVm(home, tree, items.Items.Take(8).ToArray()));
    }

    [HttpGet("items")]
    public async Task<IActionResult> Items(string? q, string? category, int? locationId, string? sort)
    {
        var result = await inventory.GetItemsAsync(q, category, locationId, sort);
        var tree = await inventory.GetLocationTreeAsync();
        return View(new ManageItemsVm(result, tree, q, category, locationId, sort));
    }

    [HttpGet("locations")]
    public async Task<IActionResult> Locations()
    {
        var tree = await inventory.GetLocationTreeAsync();
        var rows = new List<LocationFlatRow>();
        void Walk(LocationNodeDto node, int depth)
        {
            rows.Add(new LocationFlatRow(node.Id, node.Name, node.Type, node.PathText, depth,
                node.DirectItemCount, node.ItemCount, node.DescendantCount, node.Note));
            foreach (var child in node.Children)
            {
                Walk(child, depth + 1);
            }
        }
        foreach (var room in tree.Rooms)
        {
            Walk(room, 0);
        }
        return View(new ManageLocationsVm(tree, rows.ToArray()));
    }

    [HttpGet("error")]
    [ResponseCache(Duration = 0, Location = ResponseCacheLocation.None, NoStore = true)]
    public IActionResult Error() => View();
}
