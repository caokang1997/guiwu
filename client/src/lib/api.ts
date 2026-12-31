// 归物 GUIWU · 后端接口封装
// 开发环境通过 TARO_APP_API_BASE 指向 http://localhost:5080；
// 生产环境同源部署在 /h5/，接口走相对路径。
import { compressImageFile } from './media'

export const API_BASE: string = (process.env.TARO_APP_API_BASE || '').replace(/\/+$/, '')

export function assetUrl(url?: string | null): string {
  if (!url) return ''
  if (/^(https?:|data:|blob:)/.test(url)) return url
  return `${API_BASE}${url}`
}

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export interface LocationBrief {
  id: number
  name: string
  type: string
}

export interface ItemPhoto {
  id: number
  url: string
  isCover: boolean
}

export interface ItemSummary {
  id: number
  name: string
  category: string
  quantity: number
  isFavorite: boolean
  locationId: number
  locationPathText: string
  locationPath: LocationBrief[]
  coverImage: string | null
  photoCount: number
  createdAt: string
  updatedAt: string
  updatedLabel: string
}

export interface ItemDetail {
  id: number
  name: string
  category: string
  quantity: number
  note: string | null
  isFavorite: boolean
  tags: string[]
  locationId: number
  locationPathText: string
  locationPath: LocationBrief[]
  photos: ItemPhoto[]
  createdAt: string
  updatedAt: string
  updatedLabel: string
  archivedDate: string
}

export interface CategoryCount {
  name: string
  count: number
}

export interface ItemListResult {
  total: number
  totalQuantity: number
  filteredQuantity: number
  categories: CategoryCount[]
  items: ItemSummary[]
  page?: number
  pageSize?: number
  hasMore?: boolean
}

export interface HomeSpace {
  id: number
  name: string
  type: string
  coverImage: string | null
  itemCount: number
  descendantCount: number
  subspaceNames: string[]
}

export interface RecentItem {
  id: number
  name: string
  coverImage: string | null
  locationPathText: string
  updatedLabel: string
  updatedAt: string
}

export interface HomeData {
  greetingName: string
  householdName: string
  totalItemQuantity: number
  totalItemRecords: number
  locationCount: number
  roomCount: number
  addedThisMonth: number
  spaces: HomeSpace[]
  recentItems: RecentItem[]
}

export interface LocationNode {
  id: number
  name: string
  type: string
  parentId: number | null
  note: string | null
  coverImage: string | null
  sortOrder: number
  directItemCount: number
  itemCount: number
  childCount: number
  descendantCount: number
  pathText: string
  path: LocationBrief[]
  createdAt: string
  updatedAt: string
  children: LocationNode[]
}

export interface Distribution {
  roomId: number
  name: string
  itemCount: number
}

export interface LocationTree {
  roomCount: number
  locationCount: number
  totalItemQuantity: number
  totalItemRecords: number
  distribution: Distribution[]
  rooms: LocationNode[]
}

export interface LocationDetail {
  id: number
  name: string
  type: string
  parentId: number | null
  note: string | null
  coverImage: string | null
  sortOrder: number
  directItemCount: number
  itemCount: number
  childCount: number
  descendantCount: number
  pathText: string
  path: LocationBrief[]
  createdAt: string
  updatedAt: string
}

export interface ItemPayload {
  name: string
  category: string
  quantity: number
  locationId: number
  note?: string | null
  tags?: string[]
  photos?: string[]
  coverPhotoUrl?: string
  isFavorite?: boolean
}

export interface LocationPayload {
  name: string
  type: string
  parentId: number | null
  note?: string | null
  coverImage?: string | null
}

export interface ItemQuery {
  q?: string
  category?: string
  locationId?: number | null
  sort?: string
  page?: number
  pageSize?: number
}

async function readError(res: Response): Promise<ApiError> {
  let message = `请求失败（${res.status}）`
  try {
    const text = await res.text()
    if (text) {
      const data = JSON.parse(text)
      if (data?.message) message = data.message
      else if (data?.errors && typeof data.errors === 'object') {
        const first = Object.values(data.errors)[0]
        if (Array.isArray(first) && first.length > 0) message = String(first[0])
      } else if (data?.title) message = data.title
    }
  } catch {
    // 非 JSON 响应时使用默认提示
  }
  return new ApiError(res.status, message)
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${API_BASE}${path}`, init)
  } catch {
    throw new ApiError(0, '网络连接失败，请确认后端服务已启动。')
  }

  if (!res.ok) throw await readError(res)
  if (res.status === 204) return undefined as T
  const text = await res.text()
  return (text ? JSON.parse(text) : undefined) as T
}

function jsonRequest<T>(method: string, path: string, body?: unknown): Promise<T> {
  return request<T>(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  })
}

function buildQuery(query: Record<string, string | number | null | undefined>): string {
  const params = new URLSearchParams()
  Object.entries(query).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return
    params.append(key, String(value))
  })
  const text = params.toString()
  return text ? `?${text}` : ''
}

export const api = {
  getHome: () => request<HomeData>('/api/home'),

  getItems: (query: ItemQuery = {}) =>
    request<ItemListResult>(
      `/api/items${buildQuery({
        q: query.q?.trim() || undefined,
        category: query.category && query.category !== '全部' ? query.category : undefined,
        locationId: query.locationId ?? undefined,
        sort: query.sort,
        page: query.page,
        pageSize: query.pageSize
      })}`
    ),

  getItem: (id: number) => request<ItemDetail>(`/api/items/${id}`),

  createItem: (payload: ItemPayload) => jsonRequest<ItemDetail>('POST', '/api/items', payload),

  updateItem: (id: number, payload: ItemPayload) => jsonRequest<ItemDetail>('PUT', `/api/items/${id}`, payload),

  deleteItem: (id: number) => request<void>(`/api/items/${id}`, { method: 'DELETE' }),

  moveItem: (id: number, locationId: number) =>
    jsonRequest<ItemDetail>('PUT', `/api/items/${id}/location`, { locationId }),

  toggleFavorite: (id: number) =>
    jsonRequest<{ isFavorite: boolean }>('PUT', `/api/items/${id}/favorite`, {}),

  getLocationTree: () => request<LocationTree>('/api/locations/tree'),

  getLocation: (id: number) => request<LocationDetail>(`/api/locations/${id}`),

  createLocation: (payload: LocationPayload) => jsonRequest<LocationDetail>('POST', '/api/locations', payload),

  updateLocation: (id: number, payload: LocationPayload) =>
    jsonRequest<LocationDetail>('PUT', `/api/locations/${id}`, payload),

  deleteLocation: (id: number) => request<void>(`/api/locations/${id}`, { method: 'DELETE' }),

  uploadImage: async (file: File): Promise<string> => {
    // 物品照片与地点图片统一在上传前压缩（1600px 内 JPEG，约 0.8 质量，控制在 1.5MB 内）
    const compressed = await compressImageFile(file)
    const form = new FormData()
    form.append('file', compressed, compressed.name || 'photo.jpg')
    let res: Response
    try {
      res = await fetch(`${API_BASE}/api/uploads/image`, { method: 'POST', body: form })
    } catch {
      throw new ApiError(0, '照片上传失败，请检查网络后重试。')
    }
    if (!res.ok) throw await readError(res)
    const data = await res.json()
    return data.url as string
  }
}
