namespace Guiwu.Server.Services;

/// <summary>带 HTTP 状态码的业务异常，由 API 中间件转换为 JSON 错误响应。</summary>
public class InventoryException(int statusCode, string message) : Exception(message)
{
    public int StatusCode { get; } = statusCode;
}
