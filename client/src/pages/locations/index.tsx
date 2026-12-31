import { useMemo, useState } from 'react'
import Taro, { useDidShow } from '@tarojs/taro'
import { api, assetUrl, type LocationNode, type LocationTree } from '../../lib/api'
import { AppNav } from '../../components/AppNav'
import { Icon } from '../../components/Icon'
import { DIST_COLORS, flattenTree, locationTypeMeta, scrollToTop } from '../../lib/ui'
import './index.scss'

function subTone(type: string): string {
  if (type === 'drawer' || type === 'fridge') return 'b'
  if (type === 'box' || type === 'other') return 'c'
  return 'a'
}

export default function LocationsPage() {
  const [tree, setTree] = useState<LocationTree | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [expandedId, setExpandedId] = useState<number | null>(null)

  const load = async () => {
    try {
      setError('')
      const res = await api.getLocationTree()
      setTree(res)
      setExpandedId((current) => {
        if (current == null) return res.rooms[0]?.id ?? null
        return res.rooms.some((r) => r.id === current) ? current : res.rooms[0]?.id ?? null
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }

  useDidShow(() => {
    scrollToTop()
    load()
  })

  const totalQty = Math.max(tree?.totalItemQuantity || 0, 1)

  const subRowsByRoom = useMemo(() => {
    const map: Record<number, Array<{ node: LocationNode; depth: number }>> = {}
    tree?.rooms.forEach((room) => {
      map[room.id] = flattenTree(room.children || [])
    })
    return map
  }, [tree])

  const goEdit = (id?: number, parentId?: number) => {
    let url = '/pages/location-edit/index'
    if (id) url += `?id=${id}`
    else if (parentId) url += `?parentId=${parentId}`
    Taro.navigateTo({ url })
  }

  return (
    <div className='gw-page' id='screen-locations'>
      <main className='lc-content'>
        <div className='lc-head'>
          <div>
            <div className='eyebrow'>
              <span className='live-dot' />
              Space Manager
            </div>
            <h1 className='lc-title serif'>存放地点</h1>
          </div>
          <button type='button' className='lc-new' onClick={() => goEdit()}>
            <Icon name='plus' />
            新建
          </button>
        </div>

        {loading && !tree && (
          <div className='gw-state compact'>
            <span className='gw-spinner' />
            <span>正在整理房间与子空间…</span>
          </div>
        )}

        {!loading && error && !tree && (
          <div className='gw-state compact'>
            <Icon name='sprout' />
            <span>{error}</span>
            <button
              type='button'
              className='gw-retry'
              onClick={() => {
                setLoading(true)
                load()
              }}
            >
              重新加载
            </button>
          </div>
        )}

        {tree && (
          <>
            <div className='lc-sub'>
              <span>
                <b>{tree.roomCount}</b> 个房间
              </span>
              <i>·</i>
              <span>
                <b>{tree.locationCount}</b> 个存放地点
              </span>
              <i>·</i>
              <span>
                <b>{tree.totalItemQuantity}</b> 件物品
              </span>
            </div>

            <section className='lc-overview'>
              <div className='lc-ov-top'>
                <div>
                  <div className='cap'>全屋收纳分布</div>
                  <div className='big'>
                    <span className='num'>{tree.totalItemQuantity}</span>
                    <span className='unit'>件物品，各有归处</span>
                  </div>
                </div>
                <span className='lc-ov-pill'>
                  <Icon name='map-pin' />
                  {tree.locationCount} 个地点
                </span>
              </div>
              <div className='lc-bar'>
                {tree.distribution.map((d, index) => (
                  <span
                    key={d.roomId}
                    style={{
                      width: `${(d.itemCount / totalQty) * 100}%`,
                      background: DIST_COLORS[index % DIST_COLORS.length]
                    }}
                  />
                ))}
              </div>
              <div className='lc-legend'>
                {tree.distribution.map((d, index) => (
                  <span key={d.roomId} className='li'>
                    <i className='dot' style={{ background: DIST_COLORS[index % DIST_COLORS.length] }} />
                    {d.name}
                    <span className='n'>{d.itemCount}</span>
                  </span>
                ))}
              </div>
            </section>

            <div className='lc-sec-head'>
              <h2>房间与子空间</h2>
              <span className='r'>点击展开查看</span>
            </div>

            <div className='lc-rooms'>
              {tree.rooms.length === 0 && (
                <div className='gw-state'>
                  <Icon name='house' />
                  <span>还没有创建房间，点击右上角“新建”添加第一个房间吧。</span>
                  <button type='button' className='gw-retry' onClick={() => goEdit()}>
                    新建房间
                  </button>
                </div>
              )}

              {tree.rooms.map((room) => {
                const open = expandedId === room.id
                const rows = subRowsByRoom[room.id] || []
                const cover = room.coverImage ? (
                  <img src={assetUrl(room.coverImage)} alt={room.name} loading='lazy' decoding='async' />
                ) : (
                  <span className='lc-room-ph'>
                    <Icon name='house' />
                  </span>
                )

                if (!open) {
                  return (
                    <div
                      key={room.id}
                      className='lc-room collapsed'
                      role='button'
                      tabIndex={0}
                      onClick={() => setExpandedId(room.id)}
                    >
                      <div className='lc-room-top'>
                        {cover}
                        <div className='lc-room-main'>
                          <div className='name'>{room.name}</div>
                          <div className='meta'>
                            {room.descendantCount} 个子空间 · <b>{room.itemCount}</b> 件物品
                          </div>
                        </div>
                        <span className='lc-toggle'>
                          <Icon name='chevron-right' />
                        </span>
                      </div>
                    </div>
                  )
                }

                return (
                  <div key={room.id} className='lc-room open'>
                    <div className='lc-room-top'>
                      {cover}
                      <div className='lc-room-main'>
                        <div className='name'>{room.name}</div>
                        <div className='meta'>
                          {room.descendantCount} 个子空间 · <b>{room.itemCount}</b> 件物品
                        </div>
                      </div>
                      <button
                        type='button'
                        className='lc-edit'
                        aria-label={`编辑${room.name}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          goEdit(room.id)
                        }}
                      >
                        <Icon name='pencil-line' />
                      </button>
                      <button
                        type='button'
                        className='lc-toggle up'
                        aria-label={`收起${room.name}`}
                        onClick={() => setExpandedId(null)}
                      >
                        <Icon name='chevron-down' />
                      </button>
                    </div>

                    <div className='lc-subpanel'>
                      {rows.length === 0 && <div className='lc-sub-empty'>这个房间还没有子空间，点击下方“添加子空间”开始整理。</div>}
                      {rows.map(({ node, depth }) => {
                        const meta = locationTypeMeta(node.type)
                        return (
                          <div
                            key={node.id}
                            className={`lc-sub-row${depth > 0 ? ' nested' : ''}`}
                            role='button'
                            tabIndex={0}
                            onClick={() => goEdit(node.id)}
                          >
                            {depth > 0 && (
                              <span className='lc-sub-branch'>
                                <Icon name='corner-down-right' />
                              </span>
                            )}
                            {node.coverImage ? (
                              <img
                                className='lc-ico lc-ico-img'
                                src={assetUrl(node.coverImage)}
                                alt={node.name}
                                loading='lazy'
                                decoding='async'
                              />
                            ) : (
                              <span className={`lc-ico ${subTone(node.type)}`}>
                                <Icon name={meta.icon} />
                              </span>
                            )}
                            <span className='sub-main'>
                              <span className='sub-name'>{node.name}</span>
                              {depth > 0 && <span className='sub-path'>{node.path.slice(-2, -1)[0]?.name || ''} 内</span>}
                            </span>
                            <span className='sub-cnt'>
                              <b>{node.itemCount}</b>件
                            </span>
                            <span className='dots'>
                              <Icon name='ellipsis' />
                            </span>
                          </div>
                        )
                      })}
                      <button type='button' className='lc-add-sub' onClick={() => goEdit(undefined, room.id)}>
                        <Icon name='plus' />
                        添加子空间
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </>
        )}
      </main>

      <AppNav active='locations' />
    </div>
  )
}
