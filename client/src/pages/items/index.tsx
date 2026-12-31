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

// 每次加载 12 条（网格视图 6 行），滚动到底部附近自动加载下一页
const PAGE_SIZE = 12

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
  const initialLocationId = Number.isFinite(initialLocation) && initialLocation > 0 ? initialLocation : null

  const [keyword, setKeyword] = useState(initialQ)
  const [debouncedQ, setDebouncedQ] = useState(initialQ)
  const [category, setCategory] = useState('全部')
  const [locationId, setLocationId] = useState<number | null>(initialLocationId)
  const [sort, setSort] = useState('recent')
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [tree, setTree] = useState<LocationNode[]>([])
  const [result, setResult] = useState<ItemListResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [pickerOpen, setPickerOpen] = useState(false)
  const [sortOpen, setSortOpen] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [loadMoreError, setLoadMoreError] = useState('')

  const requestSeq = useRef(0)
  const pageRef = useRef(1)
  const hasMoreRef = useRef(false)
  const loadingMoreRef = useRef(false)
  const queryRef = useRef({
    q: initialQ,
    category: '全部',
    locationId: initialLocationId as number | null,
    sort: 'recent'
  })
  const sentinelRef = useRef<HTMLDivElement | null>(null)
  const loadMoreRef = useRef<() => void>(() => {})
  const hasShownRef = useRef(false)

  const loadItems = async (overrides?: { q?: string; category?: string; locationId?: number | null; sort?: string }) => {
    const seq = ++requestSeq.current
    const params = {
      q: (overrides?.q ?? debouncedQ).trim(),
      category: overrides?.category ?? category,
      locationId: overrides?.locationId !== undefined ? overrides.locationId : locationId,
      sort: overrides?.sort ?? sort
    }
    queryRef.current = params
    pageRef.current = 1
    hasMoreRef.current = false
    loadingMoreRef.current = false
    // 筛选/搜索/排序变化后从顶部重新开始看第一页
    scrollToTop()
    setHasMore(false)
    setLoadingMore(false)
    setLoadMoreError('')
    setLoading(true)
    setError('')
    try {
      const res = await api.getItems({ ...params, page: 1, pageSize: PAGE_SIZE })
      if (seq === requestSeq.current) {
        setResult(res)
        pageRef.current = res.page ?? 1
        hasMoreRef.current = !!res.hasMore
        setHasMore(!!res.hasMore)
      }
    } catch (e) {
      if (seq === requestSeq.current) setError(e instanceof Error ? e.message : '加载失败，请稍后重试')
    } finally {
      if (seq === requestSeq.current) setLoading(false)
    }
  }

  const loadMore = async () => {
    if (loadingMoreRef.current || !hasMoreRef.current) return
    const seq = requestSeq.current
    const nextPage = pageRef.current + 1
    loadingMoreRef.current = true
    setLoadingMore(true)
    setLoadMoreError('')
    try {
      const res = await api.getItems({ ...queryRef.current, page: nextPage, pageSize: PAGE_SIZE })
      if (seq !== requestSeq.current) return
      setResult((prev) => {
        if (!prev) return res
        const seen = new Set(prev.items.map((item) => item.id))
        const appended = res.items.filter((item) => !seen.has(item.id))
        return { ...res, items: [...prev.items, ...appended] }
      })
      pageRef.current = res.page ?? nextPage
      hasMoreRef.current = !!res.hasMore
      setHasMore(!!res.hasMore)
    } catch (e) {
      if (seq === requestSeq.current) {
        setLoadMoreError(e instanceof Error ? e.message : '加载更多失败，请稍后重试')
      }
    } finally {
      if (seq === requestSeq.current) {
        loadingMoreRef.current = false
        setLoadingMore(false)
      }
    }
  }
  loadMoreRef.current = loadMore

  // 滚动到列表底部附近时自动加载下一页（窗口滚动，root 为视口）
  useEffect(() => {
    const el = sentinelRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting) && !loadMoreError) {
          loadMoreRef.current()
        }
      },
      { root: null, rootMargin: '0px 0px 280px 0px', threshold: 0 }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [result, view, loading, loadingMore, loadMoreError])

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
    // 首次进入由上面的 useEffect 负责加载，避免首屏重复请求第一页；
    // 从详情页返回等再次显示时刷新第一页。
    if (hasShownRef.current) {
      loadItems()
    } else {
      hasShownRef.current = true
    }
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
                      <img src={assetUrl(item.coverImage)} alt={item.name} loading='lazy' decoding='async' />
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
                      <img src={assetUrl(item.coverImage)} alt={item.name} loading='lazy' decoding='async' />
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

        {result && result.items.length > 0 && !loading && (
          <div className='it-tail'>
            {loadingMore && (
              <div className='it-tail-loading'>
                <span className='gw-spinner' />
                <span>正在加载更多…</span>
              </div>
            )}
            {!loadingMore && loadMoreError && (
              <div className='it-tail-error'>
                <span>{loadMoreError}</span>
                <button type='button' className='it-more-btn' onClick={loadMore}>
                  重试
                </button>
              </div>
            )}
            {!loadingMore && !loadMoreError && hasMore && (
              <button type='button' className='it-more-btn' onClick={loadMore}>
                加载更多 · 已显示 {result.items.length} / {result.total} 条
              </button>
            )}
            {!loadingMore && !loadMoreError && !hasMore && (
              <div className='it-tail-end'>已显示全部 {result.items.length} 条</div>
            )}
            {hasMore && <div ref={sentinelRef} className='it-sentinel' aria-hidden='true' />}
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
