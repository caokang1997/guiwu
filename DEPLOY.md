# 归物 GUIWU 部署说明

本文档说明如何把「归物 GUIWU 家庭杂物收纳管理」部署到服务器 / 飞牛 NAS。

项目结构：

- `client/`：Taro 4 H5 前端
- `server/Guiwu.Server/`：.NET 10 后端，同时提供 WebAPI、MVC 管理台和 H5 静态托管
- `Dockerfile`：多阶段构建，把 H5 和后端打成一个镜像
- `docker-compose.yml`：容器编排（端口 5080、时区、数据卷）
- `.dockerignore`：排除依赖、构建产物、本地数据库与上传照片

部署后的访问地址：

| 功能 | 地址 |
|---|---|
| H5 应用 | `http://服务器IP:5080/h5/` |
| MVC 管理台 | `http://服务器IP:5080/manage` |
| WebAPI | `http://服务器IP:5080/api/...` |
| OpenAPI（仅 Development） | `http://服务器IP:5080/openapi/v1.json` |

---

## 一、Docker 镜像说明

`Dockerfile` 分三个阶段：

1. **构建 H5**：`mcr.microsoft.com/devcontainers/javascript-node:20-bookworm`
   - `npm ci`
   - `npm run build:h5`（生产构建，接口走同源相对路径）
2. **发布后端**：`mcr.microsoft.com/dotnet/sdk:10.0`
   - `dotnet restore`
   - 把 H5 产物复制进 `wwwroot/h5/`
   - `dotnet publish -c Release`
3. **运行环境**：`mcr.microsoft.com/dotnet/aspnet:10.0`
   - 端口：`5080`
   - 时区：`Asia/Shanghai`
   - 数据卷：`/app/App_Data`、`/app/wwwroot/uploads`

说明：

- 三个基础镜像都来自 `mcr.microsoft.com`，不依赖 Docker Hub，因此不会被 `docker.1panel.live` 等 Docker Hub 加速源的 403 影响。
- 不要在 Dockerfile 第一行加回 `# syntax=docker/dockerfile:1`，它会访问 Docker Hub 导致构建失败。
- 镜像内不包含开发时的数据库和上传照片，首次启动会自动创建。

---

## 二、方式一：电脑构建镜像，导入飞牛 NAS（推荐）

适合 NAS 性能有限、NAS 拉取 MCR 较慢或无法在 NAS 上构建的情况。

### 1. 在电脑上构建镜像

先启动 Docker Desktop，在项目根目录执行：

```bash
docker build -t guiwu-h5:latest .
```

构建成功后查看镜像：

```bash
docker images guiwu-h5:latest
```

### 2. 导出镜像

建议使用绝对路径，避免不知道导出到哪里：

```bash
docker save -o C:\Users\CAOKANG\guiwu-h5.tar guiwu-h5:latest
```

如果写的是 `-o guiwu-h5.tar`，文件会生成在当前执行命令的目录。

### 3. 导入飞牛 NAS

把 `guiwu-h5.tar` 上传到 NAS，然后：

- 方式 A：飞牛「Docker」→「镜像」→「导入」，选择 `guiwu-h5.tar`
- 方式 B：SSH 登录 NAS 执行

```bash
docker load -i /vol1/1000/guiwuImages/guiwu-h5.tar
```

### 4. 在 NAS 上准备目录

**注意数据库和上传目录要分开，且不要挂载包含 `db` 的父目录到 uploads。**

```bash
mkdir -p /vol1/1000/guiwuImages/db
mkdir -p /vol1/1000/guiwuImages/uploads
```

### 5. 创建并启动容器

#### 写法 A：使用 Compose（推荐）

在 NAS 上创建目录，例如 `/vol1/1000/docker/guiwu`，放入 `compose.yml`：

```yaml
services:
  guiwu:
    image: guiwu-h5:latest
    container_name: guiwu
    restart: unless-stopped
    ports:
      - "5080:5080"
    environment:
      TZ: Asia/Shanghai
      ASPNETCORE_ENVIRONMENT: Production
      ASPNETCORE_URLS: http://+:5080
    volumes:
      - /vol1/1000/guiwuImages/db:/app/App_Data
      - /vol1/1000/guiwuImages/uploads:/app/wwwroot/uploads
```

启动：

```bash
cd /vol1/1000/docker/guiwu
docker compose up -d
```

也可以在飞牛「Docker」→「Compose」→「新增项目」中粘贴上面的 YAML 并启动。

> 如果飞牛 Compose 页面只有“重新构建并启动”之类的入口，导入镜像方式请直接启动或改用下面的 `docker run`，避免重新构建。

#### 写法 B：直接 docker run

```bash
docker run -d \
  --name guiwu \
  --restart unless-stopped \
  -p 5080:5080 \
  -e TZ=Asia/Shanghai \
  -e ASPNETCORE_ENVIRONMENT=Production \
  -e ASPNETCORE_URLS=http://+:5080 \
  -v /vol1/1000/guiwuImages/db:/app/App_Data \
  -v /vol1/1000/guiwuImages/uploads:/app/wwwroot/uploads \
  guiwu-h5:latest
```

### 6. 挂载路径对照（飞牛界面手动添加时）

| 本地路径（NAS） | 装载路径（容器） | 权限 |
|---|---|---|
| `/vol1/1000/guiwuImages/db` | `/app/App_Data` | 读写 |
| `/vol1/1000/guiwuImages/uploads` | `/app/wwwroot/uploads` | 读写 |

> **特别注意**：容器内路径是 `/app/App_Data`，有下划线且 `A`、`D` 大写，不是 `/app/AppData`。Linux 区分大小写，写错会导致：
>
> - 程序仍然写入 `/app/App_Data`
> - Docker 自动创建一个匿名卷，例如 `/vol2/docker/volumes/7f7537.../_data`
> - 你指定的 `db` 目录里看不到数据库
>
> 如果界面里出现一条指向 `/app/App_Data`、本地路径是 `/vol2/docker/volumes/.../_data` 的自动卷，删掉它，改成上面的 `db` 映射即可。

### 7. 验证

```bash
docker ps --filter name=guiwu
docker logs -f guiwu
```

浏览器访问：

- `http://NAS的IP:5080/h5/`
- `http://NAS的IP:5080/manage`

首次启动后检查：

- `/vol1/1000/guiwuImages/db/guiwu.db` 自动生成
- 上传一张物品照片后，`/vol1/1000/guiwuImages/uploads/items/` 下出现图片文件
- 首页统计正常（初始演示数据：4 个房间、15 个地点、64 条记录 / 128 件物品）

---

## 三、方式二：在飞牛 NAS 上直接构建

适合 NAS 能访问 `mcr.microsoft.com`、且 CPU / 内存足够（建议至少 2GB 可用内存）。

### 1. 拷贝源码到 NAS

把以下内容复制到 NAS，例如 `/vol1/1000/docker/guiwu`：

- `Dockerfile`
- `.dockerignore`
- `docker-compose.yml`
- `client/`（可不含 `node_modules`、`dist`、`.swc`）
- `server/`（可不含 `bin`、`obj`、`App_Data`、`wwwroot/h5`、`wwwroot/uploads`）

即使把整个项目复制过去也可以，`.dockerignore` 会自动排除无关目录。

### 2. 构建并启动

```bash
cd /vol1/1000/docker/guiwu
docker compose up -d --build
```

也可以在飞牛「Docker」→「Compose」→「新增项目」中选择该目录的 `docker-compose.yml` 构建启动。

### 3. 默认参数

`docker-compose.yml` 默认：

- 端口：`5080:5080`
- 环境变量：`TZ=Asia/Shanghai`、`ASPNETCORE_ENVIRONMENT=Production`
- 数据卷：`./data/App_Data`、`./data/uploads`（相对 compose 文件所在目录）

如果飞牛需要绝对路径，把 `volumes` 改成：

```yaml
volumes:
  - /vol1/1000/guiwuImages/db:/app/App_Data
  - /vol1/1000/guiwuImages/uploads:/app/wwwroot/uploads
```

---

## 四、数据持久化与迁移

| 容器内路径 | 用途 | 建议 NAS 路径 |
|---|---|---|
| `/app/App_Data` | SQLite 数据库 `guiwu.db` | `/vol1/1000/guiwuImages/db` |
| `/app/wwwroot/uploads` | 上传的物品照片 | `/vol1/1000/guiwuImages/uploads` |

### 从当前电脑迁移数据到 NAS

1. 停止 NAS 上的容器
2. 复制数据库：电脑的 `server/Guiwu.Server/App_Data/guiwu.db` → NAS 的 `/vol1/1000/guiwuImages/db/guiwu.db`
3. 复制照片：电脑的 `server/Guiwu.Server/wwwroot/uploads/items/` → NAS 的 `/vol1/1000/guiwuImages/uploads/items/`
4. 启动容器

### 备份

只需要备份两个目录：

```bash
/vol1/1000/guiwuImages/db
/vol1/1000/guiwuImages/uploads
```

### 重置为初始演示数据

停止并删除容器，删除数据库后重新启动：

```bash
rm -f /vol1/1000/guiwuImages/db/guiwu.db*
```

容器重新启动后会自动建库并写入演示数据。

---

## 五、更新版本

### 导入镜像方式

电脑上重新构建并导出：

```bash
docker build -t guiwu-h5:latest .
docker save -o C:\Users\CAOKANG\guiwu-h5.tar guiwu-h5:latest
```

把新 tar 上传到 NAS，重新导入镜像，然后重建容器：

```bash
docker rm -f guiwu
docker load -i /vol1/1000/guiwuImages/guiwu-h5.tar
cd /vol1/1000/docker/guiwu
docker compose up -d
```

数据目录（`db`、`uploads`）不会被覆盖。

### NAS 直接构建方式

更新源码后执行：

```bash
cd /vol1/1000/docker/guiwu
docker compose up -d --build
```

---

## 六、常见问题

### 1. 构建时报 403 Forbidden

报错类似：

```
ERROR resolve image config for docker-image://docker.io/docker/dockerfile:1 ... 403 Forbidden
```

原因：Dockerfile 使用了 Docker Hub 上的资源，而 Docker 镜像加速源 `docker.1panel.live` 返回 403。

处理：

- 确认 Dockerfile 第一行不是 `# syntax=docker/dockerfile:1`
- 确认 Node 构建镜像为 `mcr.microsoft.com/devcontainers/javascript-node:20-bookworm`
- 本项目的三个基础镜像均应来自 `mcr.microsoft.com`

### 2. 数据库文件找不到 / 出现 `/vol2/docker/volumes/.../_data`

原因：容器路径写成 `/app/AppData`。

处理：改为 `/app/App_Data`，删除指向 `/app/App_Data` 的自动匿名卷映射。

### 3. 上传的照片找不到

确认 `/vol1/1000/guiwuImages/uploads` 挂载到 `/app/wwwroot/uploads`，并重新上传测试。

不要这样挂载：

```yaml
# 错误示例：父目录里包含 db，会被暴露到 /uploads/db
- /vol1/1000/guiwuImages:/app/wwwroot/uploads
```

### 4. 端口 5080 被占用

修改映射左侧端口即可：

```yaml
ports:
  - "5088:5080"
```

之后访问 `http://NAS的IP:5088/h5/`。

### 5. 部分功能还是旧版本

- 电脑本地：重启后端，手机强制刷新 / 重新打开标签页
- NAS Docker：确认已重新构建或重新导入新镜像，并重建了容器
- 如果使用反向代理 / CDN，清理缓存

### 6. 外网访问

建议通过飞牛反代、Lucky 或 Nginx 配置 HTTPS 后代理到 `127.0.0.1:5080`。反向代理需要放宽上传体积：

```nginx
client_max_body_size 12m;
```

---

## 七、本地运行（非 Docker）

### 后端

```bash
cd server/Guiwu.Server

# 仅本机访问
dotnet run --launch-profile http

# 局域网 / 手机热点访问（监听 0.0.0.0:5080）
dotnet run --launch-profile lan
```

默认数据：

- 数据库：`server/Guiwu.Server/App_Data/guiwu.db`
- 上传照片：`server/Guiwu.Server/wwwroot/uploads/items/`

### 前端开发模式

```bash
cd client
npm ci
npm run dev:h5
```

访问 `http://127.0.0.1:10086`，接口地址由 `client/.env.development` 指定为 `http://localhost:5080`。

### 前端生产构建（部署到后端 wwwroot）

```bash
cd client
npm run build:h5
```

把 `client/dist/` 下全部文件复制到 `server/Guiwu.Server/wwwroot/h5/` 后重启后端。

### 电脑热点 + 手机访问

1. 电脑开启移动热点，记下热点网卡 IPv4（Windows 常见为 `192.168.137.1`）
2. 用 `lan` 配置启动后端（监听 `0.0.0.0:5080`）
3. 需要时放行防火墙 5080 端口（管理员终端）：

```bash
netsh advfirewall firewall add rule name="Guiwu H5 5080" dir=in action=allow protocol=TCP localport=5080
```

4. 手机连接热点后访问 `http://热点IP:5080/h5/`

---

## 八、上线检查清单

- [ ] `docker ps` 中 `guiwu` 容器状态为 Up
- [ ] `http://NAS_IP:5080/h5/` 首页正常打开，手机可上下滚动
- [ ] `http://NAS_IP:5080/manage` 管理台正常
- [ ] 录入 / 编辑 / 删除物品正常
- [ ] 拍照或相册上传成功，照片可预览
- [ ] 重启容器后数据仍在（确认 `db`、`uploads` 挂载正确）
- [ ] 物品清单懒加载正常（每次加载 12 条，滚动自动加载）
- [ ] 若配置域名或外网，HTTPS 正常且反代上传限制足够
