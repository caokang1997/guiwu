using Guiwu.Server.Contracts;
using Guiwu.Server.Services;
using Microsoft.AspNetCore.Mvc;

namespace Guiwu.Server.Controllers.Api;

[ApiController]
[Route("api/items")]
public class ItemsApiController(InventoryService inventory) : ControllerBase
{
    /// <summary>物品清单，支持关键词、分类、地点（含子空间）筛选、排序与分页（page / pageSize）。</summary>
    [HttpGet]
    public async Task<IActionResult> List(
        [FromQuery] string? q,
        [FromQuery] string? category,
        [FromQuery] int? locationId,
        [FromQuery] string? sort,
        [FromQuery] int? page,
        [FromQuery] int? pageSize)
        => Ok(await inventory.GetItemsAsync(q, category, locationId, sort, page, pageSize));

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Get(int id)
    {
        var item = await inventory.GetItemAsync(id);
        return item == null ? NotFound(new { message = "物品不存在或已被删除。" }) : Ok(item);
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] SaveItemRequest request)
    {
        var created = await inventory.CreateItemAsync(request);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, [FromBody] SaveItemRequest request)
        => Ok(await inventory.UpdateItemAsync(id, request));

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        await inventory.DeleteItemAsync(id);
        return NoContent();
    }

    /// <summary>移动物品到新的存放地点。</summary>
    [HttpPut("{id:int}/location")]
    public async Task<IActionResult> Move(int id, [FromBody] MoveItemRequest request)
        => Ok(await inventory.MoveItemAsync(id, request.LocationId));

    /// <summary>设置或切换收藏状态；不传 isFavorite 时表示切换。</summary>
    [HttpPut("{id:int}/favorite")]
    public async Task<IActionResult> Favorite(int id, [FromBody] FavoriteRequest? request)
    {
        var isFavorite = await inventory.ToggleFavoriteAsync(id, request?.IsFavorite);
        return Ok(new { isFavorite });
    }
}
