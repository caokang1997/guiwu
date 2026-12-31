using Microsoft.AspNetCore.Mvc;

namespace Guiwu.Server.Controllers.Api;

[ApiController]
[Route("api/uploads")]
public class UploadsApiController(IWebHostEnvironment env) : ControllerBase
{
    private const long MaxFileBytes = 10 * 1024 * 1024;
    private static readonly Dictionary<string, string> AllowedTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        [".jpg"] = "image/jpeg",
        [".jpeg"] = "image/jpeg",
        [".png"] = "image/png",
        [".webp"] = "image/webp",
        [".gif"] = "image/gif"
    };

    /// <summary>上传一张照片（物品照片与地点图片通用；multipart/form-data，字段名 file），返回可直接保存的地址。</summary>
    [HttpPost("image")]
    [RequestSizeLimit(MaxFileBytes + 1024 * 1024)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxFileBytes + 1024 * 1024)]
    public async Task<IActionResult> UploadImage()
    {
        if (!Request.HasFormContentType)
            throw new Services.InventoryException(400, "请使用表单方式上传图片。");

        var form = await Request.ReadFormAsync();
        var file = form.Files.GetFile("file") ?? form.Files.FirstOrDefault();
        if (file == null || file.Length == 0)
            throw new Services.InventoryException(400, "请选择要上传的照片。");
        if (file.Length > MaxFileBytes)
            throw new Services.InventoryException(400, "单张照片不能超过 10MB。");

        var extension = Path.GetExtension(file.FileName).ToLowerInvariant();
        if (!AllowedTypes.TryGetValue(extension, out var expectedType))
            throw new Services.InventoryException(400, "仅支持 JPG、PNG、WebP、GIF 格式的照片。");
        if (!string.Equals(file.ContentType, expectedType, StringComparison.OrdinalIgnoreCase)
            && !(expectedType == "image/jpeg" && file.ContentType.Equals("image/jpg", StringComparison.OrdinalIgnoreCase)))
            throw new Services.InventoryException(400, "照片格式与文件类型不匹配。");

        await using var buffer = new MemoryStream();
        await file.CopyToAsync(buffer);
        buffer.Position = 0;
        if (!LooksLikeImage(buffer.GetBuffer().AsSpan(0, (int)Math.Min(buffer.Length, 12)), extension))
            throw new Services.InventoryException(400, "文件内容不是有效的图片。");
        buffer.Position = 0;

        var folder = Path.Combine("uploads", "items", DateTime.Now.ToString("yyyyMM"));
        var webRoot = env.WebRootPath ?? Path.Combine(env.ContentRootPath, "wwwroot");
        var physicalFolder = Path.Combine(webRoot, folder);
        Directory.CreateDirectory(physicalFolder);

        var fileName = $"{Guid.NewGuid():N}{extension}";
        var physicalPath = Path.Combine(physicalFolder, fileName);
        await using (var stream = System.IO.File.Create(physicalPath))
        {
            await buffer.CopyToAsync(stream);
        }

        var url = "/" + folder.Replace('\\', '/') + "/" + fileName;
        return StatusCode(StatusCodes.Status201Created, new { url });
    }

    private static bool LooksLikeImage(ReadOnlySpan<byte> header, string extension) => extension switch
    {
        ".jpg" or ".jpeg" => header.Length >= 3 && header[0] == 0xFF && header[1] == 0xD8 && header[2] == 0xFF,
        ".png" => header.Length >= 8 && header[0] == 0x89 && header[1] == 0x50 && header[2] == 0x4E && header[3] == 0x47,
        ".gif" => header.Length >= 6 && header[0] == 0x47 && header[1] == 0x49 && header[2] == 0x46,
        ".webp" => header.Length >= 12 && header[0] == 0x52 && header[1] == 0x49 && header[2] == 0x46 && header[3] == 0x46
                   && header[8] == 0x57 && header[9] == 0x45 && header[10] == 0x42 && header[11] == 0x50,
        _ => false
    };
}
