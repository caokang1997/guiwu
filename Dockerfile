# ============================================================
# 归物 GUIWU · 一体化镜像
# 阶段 1：用 Node 构建 Taro H5
# 阶段 2：发布 .NET 10 后端，并把 H5 放进 wwwroot/h5
# 阶段 3：ASP.NET Core 运行时镜像（同时提供 H5、WebAPI、MVC 管理台）
# ============================================================

# ---------- 1. 构建 H5 ----------
# 基础镜像统一使用 mcr.microsoft.com（微软镜像仓库），不依赖 Docker Hub / 国内加速源
FROM mcr.microsoft.com/devcontainers/javascript-node:20-bookworm AS h5-builder
WORKDIR /src/client

# 先拷贝依赖清单，利用 Docker 层缓存
COPY client/package.json client/package-lock.json ./
RUN npm ci --no-audit --no-fund

# 拷贝前端源码并执行生产构建（.env.production 中 API 地址为空，走同源 /api）
COPY client/ ./
RUN npm run build:h5

# ---------- 2. 发布 .NET 10 后端 ----------
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS api-builder
WORKDIR /src

COPY server/Guiwu.Server/Guiwu.Server.csproj server/Guiwu.Server/
RUN dotnet restore server/Guiwu.Server/Guiwu.Server.csproj

COPY server/Guiwu.Server/ server/Guiwu.Server/
COPY --from=h5-builder /src/client/dist/ server/Guiwu.Server/wwwroot/h5/

RUN dotnet publish server/Guiwu.Server/Guiwu.Server.csproj \
    -c Release -o /app/publish --no-restore /p:UseAppHost=false

# ---------- 3. 运行时 ----------
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app

ENV ASPNETCORE_ENVIRONMENT=Production \
    ASPNETCORE_URLS=http://+:5080 \
    TZ=Asia/Shanghai \
    DOTNET_RUNNING_IN_CONTAINER=true

# 数据库目录与上传照片目录，运行时通过 Volume 挂载持久化
RUN mkdir -p /app/App_Data /app/wwwroot/uploads/items

COPY --from=api-builder /app/publish/ ./

EXPOSE 5080
VOLUME ["/app/App_Data", "/app/wwwroot/uploads"]

ENTRYPOINT ["dotnet", "Guiwu.Server.dll"]
