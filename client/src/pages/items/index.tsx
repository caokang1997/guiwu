import { useEffect, useMemo, useRef, useState } from 'react'
import Taro, { useDidShow, useRouter } from '@tarojs/taro'
import { api, assetUrl, type ItemListResult, type LocationNode } from '../../lib/api'
import { AppNav } from '../../components/AppNav'
import { Icon } from '../../components/Icon'
import { LocationPicker } from '../../components/LocationPicker'
import { categoryMeta, flattenTree, scrollToTop } from '../../lib/ui'
import './index.scss'

const SORTS = [
  { value: 'recent', label: '最新收纳' },
  { value: 'name', label: '名称排序' },
  { value: 'quantity', label: '数量最多' }
]

function safeDecode(value?: string): string {
  if (!value) return ''
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

export default function ItemsPage() {
  const router = useRouter()
  const initialQ = safeDecode(router.params.q)
  const initialLocation = Number(router.params.locationId)

  const [keyword, setKeyword] = useState(initialQ)
  const [debouncedQ, setDebouncedQ] = useState(initialQ)
  const [category, setCategory] = useState('全部')
  const [locationId, setLocationId] = useState<number | null>(
    Number.isFinite(initialLocation) && initialLocation > 0 ? initialLocation : null
  )
  const [sort, setSort] = useState('recent')
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [tree, setTree] = useState<LocationNode[]>([])
  const [result, setResult] = useState<ItemListResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [pickerOpen, setPickerOpen] = useState(false)
  const [sortOpen, setSortOpen] = useState(false)

  const requestSeq = useRef(0)

  const loadItems = async (overrides?: { q?: string; category?: string; locationId?: number | null; sort?: string }) => {
    const seq = ++requestSeq.current
    const params = {
      q: overrides?.q ?? debouncedQ,
      category: overrides?.category ?? category,
      locationId: overrides?.locationId !== undefined ? overrides.locationId : locationId,
      sort: overrides?.sort ?? sort
    }
    setLoading(true)
    setError('')
    try {
      const res = await api.getItems(params)
      if (seq === requestSeq.current) setResult(res)
    } catch (e) {
      if (seq === requestSeq.current) setError(e instanceof Error ? e.message : '加载失败，请稍后重试')
    } finally {
      if (seq === requestSeq.current) setLoading(false)
    }
  }

  const refreshTree = async () => {
    try {
      const treeRes = await api.getLocationTree()
      setTree(treeRes.rooms)
    } catch {
      // 地点筛选依赖地点树，加载失败时保留上一次结果
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQ(keyword), 260)
    return () => window.clearTimeout(timer)
  }, [keyword])

  useEffect(() => {
    loadItems()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQ, category, locationId, sort])

  useDidShow(() => {
    scrollToTop()
    loadItems()
    refreshTree()
  })

  const flat = useMemo(() => flattenTree(tree), [tree])
  const locationName = useMemo(() => {
    if (!locationId) return '全部地点'
    return flat.find((x) => x.node.id === locationId)?.node.name || '全部地点'
  }, [flat, locationId])

  const sortLabel = SORTS.find((s) => s.value === sort)?.label || '最新收纳'
  const hasFilter = keyword.trim().length > 0 || category !== '全部' || locationId !== null

  const clearFilters = () => {
    setKeyword('')
    setDebouncedQ('')
    setCategory('全部')
    setLocationId(null)
    setSort('recent')
  }

  const chooseCategory = (name: string) => {
    setCategory(name)
  }

  const chooseLocation = (id: number | null) => {
    setLocationId(id)
    setPickerOpen(false)
  }

  const chooseSort = (value: string) => {
    setSort(value)
    setSortOpen(false)
  }

  const openDetail = (id: number) => {
    Taro.navigateTo({ url: `/pages/item-detail/index?id=${id}` })
  }

  const openCreate = () => {
    Taro.navigateTo({ url: '/pages/item-form/index' })
  }

  return (
    <div className='gw-page' id='screen-items'>
      <main className='it-content'>
        <div className='it-head'>
          <div>
            <div className='eyebrow'>
              <span className='live-dot' />
              Item Archive
            </div>
            <h1 className='it-title serif'>物品清单</h1>
          </div>
          <div className='it-count'>
            <b className='num'>{result ? result.totalQuantity : '—'}</b>
            <span>件在册</span>
          </div>
        </div>

        <div className='it-search'>
          <Icon name='search' />
          <input
            className='search-input'
            type='text'
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder='搜索物品名称、标签或备注'
            aria-label='搜索物品名称、标签或备注'
          />
          {keyword && (
            <button
              type='button'
              className='clear'
              aria-label='清空搜索'
              onClick={() => {
                setKeyword('')
                setDebouncedQ('')
              }}
            >
              <Icon name='x' />
            </button>
          )}
          <button type='button' className='kbd' onClick={openCreate}>
            <Icon name='camera' />
            拍照录入
          </button>
        </div>

        <div className='it-chips-clip'>
          <div className='it-chips'>
            <button
              type='button'
              className={`it-chip${category === '全部' ? ' on' : ''}`}
              onClick={() => chooseCategory('全部')}
            >
              全部 <span className='n'>{result ? result.totalQuantity : 0}</span>
            </button>
            {(result?.categories || []).map((c) => (
              <button
                key={c.name}
                type='button'
                className={`it-chip${category === c.name ? ' on' : ''}`}
                onClick={() => chooseCategory(c.name)}
              >
                {c.name} <span className='n'>{c.count}</span>
              </button>
            ))}
          </div>
        </div>

        <div className='it-filter'>
          <button
            type='button'
            className={`it-select${locationId ? ' active' : ''}`}
            onClick={() => setPickerOpen(true)}
          >
            <Icon name='map-pin' />
            <span className='txt'>{locationName}</span>
            <Icon name='chevron-down' className='down' />
          </button>

          <div className='it-sort-wrap'>
            <button type='button' className='it-select' onClick={() => setSortOpen((v) => !v)}>
              <span className='txt'>{sortLabel}</span>
              <Icon name='chevron-down' className='down' />
            </button>
            {sortOpen && (
              <>
                <div className='it-sort-mask' onClick={() => setSortOpen(false)} />
                <div className='it-sort-menu'>
                  {SORTS.map((s) => (
                    <button
                      key={s.value}
                      type='button'
                      className={`it-sort-option${sort === s.value ? ' on' : ''}`}
                      onClick={() => chooseSort(s.value)}
                    >
                      <span>{s.label}</span>
                      {sort === s.value && <Icon name='check' />}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          <span className='it-view'>
            <button
              type='button'
              className={`it-view-btn${view === 'grid' ? ' on' : ''}`}
              aria-label='网格视图'
              onClick={() => setView('grid')}
            >
              <Icon name='layout-grid' />
            </button>
            <button
              type='button'
              className={`it-view-btn${view === 'list' ? ' on' : ''}`}
              aria-label='列表视图'
              onClick={() => setView('list')}
            >
              <Icon name='list' />
            </button>
          </span>
        </div>

        {hasFilter && result && (
          <div className='it-result-note'>
            <span>
              找到 <b className='num'>{result.total}</b> 条 · 共 <b className='num'>{result.filteredQuantity}</b> 件
            </span>
            <button type='button' className='it-clear-btn' onClick={clearFilters}>
              清除筛选
            </button>
          </div>
        )}

        {loading && !result && (
          <div className='gw-state compact'>
            <span className='gw-spinner' />
            <span>正在翻找物品清单…</span>
          </div>
        )}

        {!loading && error && !result && (
          <div className='gw-state compact'>
            <Icon name='sprout' />
            <span>{error}</span>
            <button type='button' className='gw-retry' onClick={() => loadItems()}>
              重新加载
            </button>
          </div>
        )}

        {result && result.items.length === 0 && (
          <div className='gw-state'>
            <Icon name='package-open' />
            <span>
              {hasFilter ? '没有找到符合条件的物品，换个关键词或筛选条件试试。' : '还没有录入任何物品，点击下方“录入”开始整理吧。'}
            </span>
            {hasFilter ? (
              <button type='button' className='gw-retry' onClick={clearFilters}>
                清除全部筛选
              </button>
            ) : (
              <button type='button' className='gw-retry' onClick={openCreate}>
                录入第一件物品
              </button>
            )}
          </div>
        )}

        {result && result.items.length > 0 && view === 'grid' && (
          <div className='it-grid'>
            {result.items.map((item) => {
              const meta = categoryMeta(item.category)
              return (
                <button key={item.id} type='button' className='it-card' onClick={() => openDetail(item.id)}>
                  <div className='it-thumb'>
                    {item.coverImage ? (
                      <img src={assetUrl(item.coverImage)} alt={item.name} />
                    ) : (
                      <div className={`thumb-ph tone-${meta.tone}`}>
                        <Icon name={meta.icon} />
                      </div>
                    )}
                    <span className='cat'>{item.category}</span>
                    {item.quantity > 1 && <span className='qty num'>× {item.quantity}</span>}
                  </div>
                  <div className='it-body'>
                    <div className='it-name'>{item.name}</div>
                    <div className='it-loc'>
                      <Icon name='map-pin' />
                      <span>{item.locationPathText}</span>
                    </div>
                  </div>
                </button>
              )
            })}
          </div>
        )}

        {result && result.items.length > 0 && view === 'list' && (
          <div className='it-list'>
            {result.items.map((item) => {
              const meta = categoryMeta(item.category)
              return (
                <button key={item.id} type='button' className='it-row' onClick={() => openDetail(item.id)}>
                  <div className='it-row-thumb'>
                    {item.coverImage ? (
                      <img src={assetUrl(item.coverImage)} alt={item.name} />
                    ) : (
                      <div className={`thumb-ph tone-${meta.tone}`}>
                        <Icon name={meta.icon} />
                      </div>
                    )}
                    {item.quantity > 1 && <span className='qty num'>× {item.quantity}</span>}
                  </div>
                  <div className='it-row-main'>
                    <div className='it-row-top'>
                      <b>{item.name}</b>
                      <span className='it-row-cat'>{item.category}</span>
                    </div>
                    <div className='it-loc'>
                      <Icon name='map-pin' />
                      <span>{item.locationPathText}</span>
                    </div>
                    <div className='it-row-meta'>最近整理 · {item.updatedLabel}</div>
                  </div>
                  <Icon name='chevron-right' className='it-row-arrow' />
                </button>
              )
            })}
          </div>
        )}
      </main>

      <div className='it-fade' />

      <AppNav active='items' />

      <LocationPicker
        visible={pickerOpen}
        tree={tree}
        value={locationId}
        title='按存放地点筛选'
        allLabel='全部地点'
        onSelectAll={() => chooseLocation(null)}
        onClose={() => setPickerOpen(false)}
        onSelect={(node) => chooseLocation(node.id)}
      />
    </div>
  )
}
