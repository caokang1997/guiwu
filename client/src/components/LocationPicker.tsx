import { useEffect, useMemo, useState } from 'react'
import type { LocationNode } from '../lib/api'
import { flattenTree, locationTypeMeta } from '../lib/ui'
import { Icon } from './Icon'

interface LocationPickerProps {
  visible: boolean
  tree: LocationNode[]
  value?: number | null
  title?: string
  /** 传入后在第一行提供“全部地点 / 不限地点”选项 */
  allLabel?: string
  /** 第一行“全部”选项的副标题 */
  allSubtitle?: string
  /** 过滤可选地点（例如选择上级地点时排除自身、后代或超出三级深度的节点） */
  filter?: (node: LocationNode, depth: number) => boolean
  onSelectAll?: () => void
  onClose: () => void
  onSelect: (node: LocationNode) => void
}

/** 底部抽屉式地点选择器：按 房间 › 子空间 缩进展示，支持关键词搜索。 */
export function LocationPicker({
  visible,
  tree,
  value,
  title = '选择存放地点',
  allLabel,
  allSubtitle = '不限房间与子空间',
  filter,
  onSelectAll,
  onClose,
  onSelect
}: LocationPickerProps) {
  const [keyword, setKeyword] = useState('')

  useEffect(() => {
    if (visible) setKeyword('')
  }, [visible])

  const flat = useMemo(() => {
    const all = flattenTree(tree)
    return filter ? all.filter(({ node, depth }) => filter(node, depth)) : all
  }, [tree, filter])

  const rows = useMemo(() => {
    const key = keyword.trim().toLowerCase()
    if (!key) return flat
    return flat.filter(({ node }) => {
      const path = node.path.map((p) => p.name).join(' ')
      return node.name.toLowerCase().includes(key) || path.toLowerCase().includes(key) || node.pathText.toLowerCase().includes(key)
    })
  }, [flat, keyword])

  return (
    <div className={`gw-picker-mask${visible ? ' show' : ''}`} onClick={onClose}>
      <div className="gw-picker-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="gw-picker-grab" />
        <div className="gw-picker-head">
          <div>
            <div className="eyebrow">
              <span className="live-dot" />
              Choose Location
            </div>
            <h3>{title}</h3>
          </div>
          <button type="button" className="icon-btn sm" onClick={onClose} aria-label="关闭">
            <Icon name="x" />
          </button>
        </div>

        <div className="gw-picker-search">
          <Icon name="search" />
          <input
            className="gw-picker-input"
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="搜索房间、柜子或收纳箱"
            aria-label="搜索存放地点"
          />
          {keyword && (
            <button type="button" className="gw-picker-clear" onClick={() => setKeyword('')} aria-label="清空搜索">
              <Icon name="x" />
            </button>
          )}
        </div>

        <div className="gw-picker-list">
          {allLabel && !keyword.trim() && (
            <button
              type="button"
              className={`gw-picker-row gw-picker-all${value == null ? ' on' : ''}`}
              onClick={() => onSelectAll?.()}
            >
              <span className="gw-picker-ico">
                <Icon name="map-pin" />
              </span>
              <span className="gw-picker-main">
                <b>{allLabel}</b>
                <span>{allSubtitle}</span>
              </span>
              {value == null && (
                <span className="gw-picker-check">
                  <Icon name="check" />
                </span>
              )}
            </button>
          )}
          {rows.length === 0 && <div className="gw-picker-empty">没有找到匹配的地点，换个关键词试试。</div>}
          {rows.map(({ node, depth }) => {
            const meta = locationTypeMeta(node.type)
            const selected = value === node.id
            const tone = node.type === 'fridge' || node.type === 'drawer' ? 'tone-b' : node.type === 'box' || node.type === 'other' ? 'tone-c' : ''
            const subtitle = depth === 0
              ? `房间 · ${node.descendantCount} 个子空间`
              : node.path.map((p) => p.name).join(' › ')
            return (
              <button
                key={node.id}
                type="button"
                className={`gw-picker-row depth-${Math.min(depth, 2)}${selected ? ' on' : ''} ${tone}`}
                onClick={() => onSelect(node)}
              >
                <span className="gw-picker-ico">
                  <Icon name={meta.icon} />
                </span>
                <span className="gw-picker-main">
                  <b>{node.name}</b>
                  <span>{subtitle}</span>
                </span>
                <span className="gw-picker-count">
                  <b>{node.itemCount}</b>件
                </span>
                {selected && (
                  <span className="gw-picker-check">
                    <Icon name="check" />
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
