import type { LocationBrief, LocationNode } from './api'

/** 本地存储键：录入物品时新建地点后回传选中的地点 */
export const PENDING_LOCATION_KEY = 'gw:newLocation'
/** 本地存储键：录入物品草稿 */
export const ITEM_DRAFT_KEY = 'gw:itemDraft'
/** 本地存储键：录入表单跳转去新建地点时的临时快照 */
export const ITEM_FORM_SNAPSHOT_KEY = 'gw:itemFormNav'
/** 本地存储键：地点编辑页跳转去添加子空间时的临时快照 */
export const LOCATION_FORM_SNAPSHOT_KEY = 'gw:locationFormNav'

export interface TypeMeta {
  value: string
  label: string
  icon: string
  tone: 'a' | 'b' | 'c'
  desc: string
}

export const LOCATION_TYPES: TypeMeta[] = [
  { value: 'room', label: '房间', icon: 'house', tone: 'a', desc: '顶层空间' },
  { value: 'wardrobe', label: '衣柜', icon: 'wardrobe', tone: 'a', desc: '衣柜类收纳' },
  { value: 'drawer', label: '抽屉', icon: 'archive', tone: 'b', desc: '抽屉类收纳' },
  { value: 'box', label: '收纳箱', icon: 'package', tone: 'c', desc: '收纳箱类收纳' },
  { value: 'shelf', label: '货架', icon: 'layers', tone: 'a', desc: '货架类收纳' },
  { value: 'fridge', label: '冰箱', icon: 'refrigerator', tone: 'b', desc: '冰箱类收纳' },
  { value: 'other', label: '其他', icon: 'ellipsis', tone: 'c', desc: '其他收纳' }
]

/** 新建 / 编辑地点时可选的 6 个空间类型（顶层空间单独用“顶层空间”表示） */
export const EDITABLE_TYPES = LOCATION_TYPES.filter((t) => t.value !== 'room')

export function locationTypeMeta(type: string): TypeMeta {
  return LOCATION_TYPES.find((t) => t.value === type) || LOCATION_TYPES[LOCATION_TYPES.length - 1]
}

export interface CategoryMeta {
  icon: string
  tone: 'a' | 'b' | 'c' | 'd'
}

export const CATEGORY_META: Record<string, CategoryMeta> = {
  衣物: { icon: 'wardrobe', tone: 'a' },
  药品: { icon: 'heart', tone: 'b' },
  数码: { icon: 'layers', tone: 'c' },
  工具: { icon: 'boxes', tone: 'd' },
  书籍: { icon: 'folder-open', tone: 'a' },
  日用: { icon: 'lamp', tone: 'c' },
  食品: { icon: 'cooking-pot', tone: 'b' },
  出行: { icon: 'package', tone: 'd' },
  儿童: { icon: 'sparkles', tone: 'c' },
  其他: { icon: 'ellipsis', tone: 'd' }
}

export function categoryMeta(category: string): CategoryMeta {
  return CATEGORY_META[category] || CATEGORY_META['其他']
}

export const CATEGORY_OPTIONS = Object.keys(CATEGORY_META)

export const DIST_COLORS = ['#2f6b4f', '#e8a778', '#7ea78b', '#c7dc88', '#c96442', '#98a29b']

export interface FlatLocation {
  node: LocationNode
  depth: number
}

export function flattenTree(nodes: LocationNode[], depth = 0, out: FlatLocation[] = []): FlatLocation[] {
  nodes.forEach((node) => {
    out.push({ node, depth })
    if (node.children && node.children.length > 0) {
      flattenTree(node.children, depth + 1, out)
    }
  })
  return out
}

/** 地点路径的展示文案：客厅 › 电视柜 */
export function breadcrumbNames(path: LocationBrief[]): string {
  return path.map((p) => p.name).join(' › ')
}

export function greetingByHour(hour: number): string {
  if (hour < 5) return '夜深了'
  if (hour < 11) return '早上好'
  if (hour < 13) return '中午好'
  if (hour < 18) return '下午好'
  return '晚上好'
}

/** 页面显示时回到顶部（改用窗口滚动后由各页面自行控制滚动位置） */
export function scrollToTop(): void {
  if (typeof window !== 'undefined') {
    window.scrollTo(0, 0)
  }
}

export function formatToday(): string {
  const now = new Date()
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  return `${mm}.${dd} · ${weekdays[now.getDay()]}`
}

/** 编辑/新建地点预览卡里的日期或说明 */
export function photoZoom(url: string): boolean {
  return /-detail\.(jpe?g|png|webp)$/i.test(url)
}
