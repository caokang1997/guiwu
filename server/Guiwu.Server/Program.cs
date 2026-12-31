using Guiwu.Server.Data;
using Guiwu.Server.Services;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllersWithViews();
builder.Services.AddOpenApi();

var dataDirectory = Path.Combine(builder.Environment.ContentRootPath, "App_Data");
Directory.CreateDirectory(dataDirectory);
var dbPath = builder.Configuration["Database:Path"] ?? Path.Combine(dataDirectory, "guiwu.db");
builder.Services.AddDbContext<AppDbContext>(options => options.UseSqlite($"Data Source={dbPath}"));
builder.Services.AddScoped<InventoryService>();
builder.Services.AddCors(options => options.AddPolicy("h5-dev", policy =>
    policy.AllowAnyOrigin().AllowAnyHeader().AllowAnyMethod()));

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    await db.Database.EnsureCreatedAsync();
    await DbSeeder.SeedAsync(db);
    Directory.CreateDirectory(Path.Combine(app.Environment.WebRootPath ?? Path.Combine(app.Environment.ContentRootPath, "wwwroot"), "uploads", "items"));
}

// /api 下的业务异常与未知异常统一输出 JSON，便于 H5 端提示。
app.Use(async (context, next) =>
{
    if (!context.Request.Path.StartsWithSegments("/api"))
    {
        await next();
        return;
    }

    try
    {
        await next();
    }
    catch (InventoryException ex)
    {
        context.Response.StatusCode = ex.StatusCode;
        await context.Response.WriteAsJsonAsync(new { message = ex.Message });
    }
    catch (Exception ex) when (!context.Response.HasStarted)
    {
        app.Logger.LogError(ex, "API 请求处理失败：{Path}", context.Request.Path);
        context.Response.StatusCode = StatusCodes.Status500InternalServerError;
        var message = app.Environment.IsDevelopment() ? ex.Message : "服务器开小差了，请稍后再试。";
        await context.Response.WriteAsJsonAsync(new { message });
    }
});

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}
else
{
    app.UseExceptionHandler("/manage/error");
}

app.UseDefaultFiles();
app.UseStaticFiles();
app.UseRouting();
if (app.Environment.IsDevelopment())
{
    app.UseCors("h5-dev");
}

app.MapControllers();

// 根路径：优先进入 H5 应用，其次进入 MVC 管理概览。
app.MapGet("/", (IWebHostEnvironment environment) =>
{
    var hasH5 = environment.WebRootFileProvider.GetFileInfo("h5/index.html").Exists;
    return Results.Redirect(hasH5 ? "/h5/" : "/manage");
});

app.Run();
