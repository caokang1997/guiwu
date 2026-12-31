using Guiwu.Server.Services;
using Microsoft.AspNetCore.Mvc;

namespace Guiwu.Server.Controllers.Api;

[ApiController]
[Route("api/home")]
public class HomeApiController(InventoryService inventory) : ControllerBase
{
    /// <summary>首页概览：统计数字、常用空间与最近收纳。</summary>
    [HttpGet]
    public async Task<IActionResult> Get() => Ok(await inventory.GetHomeAsync());
}
