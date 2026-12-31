using Guiwu.Server.Contracts;
using Guiwu.Server.Services;
using Microsoft.AspNetCore.Mvc;

namespace Guiwu.Server.Controllers.Api;

[ApiController]
[Route("api/locations")]
public class LocationsApiController(InventoryService inventory) : ControllerBase
{
    /// <summary>完整地点树：房间、子空间、各层物品数量与全屋分布。</summary>
    [HttpGet("tree")]
    public async Task<IActionResult> Tree() => Ok(await inventory.GetLocationTreeAsync());

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Get(int id)
    {
        var location = await inventory.GetLocationAsync(id);
        return location == null ? NotFound(new { message = "存放地点不存在或已被删除。" }) : Ok(location);
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] SaveLocationRequest request)
    {
        var created = await inventory.CreateLocationAsync(request);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, [FromBody] SaveLocationRequest request)
        => Ok(await inventory.UpdateLocationAsync(id, request));

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        await inventory.DeleteLocationAsync(id);
        return NoContent();
    }
}
