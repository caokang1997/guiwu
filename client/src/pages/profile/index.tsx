import { useState } from 'react'
import Taro, { useDidShow } from '@tarojs/taro'
import { API_BASE, api, type HomeData, type ItemListResult } from '../../lib/api'
import { AppNav } from '../../components/AppNav'
import { Icon } from '../../components/Icon'
import { DIST_COLORS, scrollToTop } from '../../lib/ui'
import './index.scss'

export default function ProfilePage() {
  const [home, setHome] = useState<HomeData | null>(null)
  const [items, setItems] = useState<ItemListResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = async () => {
    try {
      setError('')
      const [homeRes, itemsRes] = await Promise.all([api.getHome(), api.getItems({ sort: 'recent' })])
      setHome(homeRes)
      setItems(itemsRes)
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

  const categories = (items?.categories || []).filter((c) => c.count > 0)
  const totalQty = Math.max(items?.totalQuantity || 1, 1)
  const favorites = (items?.items || []).filter((i) => i.isFavorite)
  const manageUrl = `${API_BASE}/manage`

  return (
    <div className='gw-page' id='screen-profile'>
      <main className='pf-content'>
        <div className='pf-head'>
          <div className='eyebrow'>
            <span className='live-dot' />
            My Space
          </div>
          <h1 className='pf-title serif'>我的</h1>
        </div>

        {loading && !home && (
          <div className='gw-state compact'>
            <span className='gw-spinner' />
            <span>正在读取家庭档案…</span>
          </div>
        )}

        {!loading && error && !home && (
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

        {home && (
          <>
            <section className='pf-hero'>
              <span className='pf-hero-arc' />
              <div className='pf-user'>
                <span className='pf-avatar'>满</span>
                <div className='pf-user-main'>
                  <b className='serif'>{home.householdName}</b>
                  <span>家庭收纳档案 · 小满整理</span>
                </div>
                <span className='pf-badge'>已同步</span>
              </div>
              <div className='pf-stats'>
                <div className='pf-stat'>
                  <b className='num'>{home.totalItemQuantity}</b>
                  <span>在册物品 / 件</span>
                </div>
                <div className='pf-stat'>
                  <b className='num'>{home.locationCount}</b>
                  <span>存放地点 / 个</span>
                </div>
                <div className='pf-stat'>
                  <b className='num'>{home.totalItemRecords}</b>
                  <span>物品记录 / 条</span>
                </div>
              </div>
            </section>

            <section className='pf-card'>
              <div className='pf-card-head'>
                <h2>快捷操作</h2>
              </div>
              <div className='pf-actions'>
                <button type='button' className='pf-action' onClick={() => Taro.navigateTo({ url: '/pages/item-form/index' })}>
                  <span className='pf-action-ico a'>
                    <Icon name='plus' />
                  </span>
                  <span className='pf-action-main'>
                    <b>录入新物品</b>
                    <em>拍照存档，记录存放位置</em>
                  </span>
                  <Icon name='chevron-right' className='pf-arrow' />
                </button>
                <button type='button' className='pf-action' onClick={() => Taro.reLaunch({ url: '/pages/locations/index' })}>
                  <span className='pf-action-ico b'>
                    <Icon name='map-pin' />
                  </span>
                  <span className='pf-action-main'>
                    <b>管理存放地点</b>
                    <em>维护房间、柜子与收纳箱</em>
                  </span>
                  <Icon name='chevron-right' className='pf-arrow' />
                </button>
                <button type='button' className='pf-action' onClick={() => Taro.reLaunch({ url: '/pages/items/index' })}>
                  <span className='pf-action-ico c'>
                    <Icon name='package' />
                  </span>
                  <span className='pf-action-main'>
                    <b>浏览物品清单</b>
                    <em>搜索、筛选与查看归档</em>
                  </span>
                  <Icon name='chevron-right' className='pf-arrow' />
                </button>
              </div>
            </section>

            <section className='pf-card'>
              <div className='pf-card-head'>
                <h2>分类占比</h2>
                <span>共 {items?.totalQuantity ?? home.totalItemQuantity} 件</span>
              </div>
              {categories.length === 0 ? (
                <div className='pf-empty'>还没有物品数据。</div>
              ) : (
                <div className='pf-cats'>
                  {categories.map((c, index) => (
                    <div key={c.name} className='pf-cat-row'>
                      <span className='pf-cat-name'>{c.name}</span>
                      <span className='pf-cat-bar'>
                        <b
                          style={{
                            width: `${Math.max((c.count / totalQty) * 100, 2)}%`,
                            background: DIST_COLORS[index % DIST_COLORS.length]
                          }}
                        />
                      </span>
                      <span className='pf-cat-num num'>{c.count} 件</span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className='pf-card'>
              <div className='pf-card-head'>
                <h2>我的收藏</h2>
                <span>{favorites.length} 件</span>
              </div>
              {favorites.length === 0 ? (
                <div className='pf-empty'>
                  <Icon name='heart' />
                  <span>还没有收藏的物品。在物品详情页点击爱心，常找的东西会出现在这里。</span>
                </div>
              ) : (
                <div className='pf-favs'>
                  {favorites.map((item) => (
                    <button
                      key={item.id}
                      type='button'
                      className='pf-fav'
                      onClick={() => Taro.navigateTo({ url: `/pages/item-detail/index?id=${item.id}` })}
                    >
                      <span className='pf-fav-main'>
                        <b>{item.name}</b>
                        <em>{item.locationPathText}</em>
                      </span>
                      <span className='pf-fav-qty num'>× {item.quantity}</span>
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section className='pf-card pf-about'>
              <div className='pf-card-head'>
                <h2>关于归物</h2>
                <span>v1.0.0</span>
              </div>
              <p>归物 GUIWU 是一个家庭杂物收纳管理应用：录入物品、拍照存档、维护存放地点，让家里的一切都在原位。</p>
              <div className='pf-about-actions'>
                <a className='pf-link' href={manageUrl} target='_blank' rel='noopener noreferrer'>
                  <Icon name='layers' />
                  打开管理台（MVC）
                  <Icon name='arrow-up-right' />
                </a>
                <span className='pf-tech'>Taro H5 · ASP.NET Core 10 WebAPI</span>
              </div>
            </section>
          </>
        )}
      </main>

      <AppNav active='profile' />
    </div>
  )
}
