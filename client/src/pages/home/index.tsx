import { useState } from 'react'
import Taro, { useDidShow } from '@tarojs/taro'
import { api, assetUrl, type HomeData } from '../../lib/api'
import { AppNav } from '../../components/AppNav'
import { Icon } from '../../components/Icon'
import { categoryMeta, formatToday, greetingByHour, scrollToTop } from '../../lib/ui'
import './index.scss'

export default function HomePage() {
  const [data, setData] = useState<HomeData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [keyword, setKeyword] = useState('')

  const load = async () => {
    try {
      setError('')
      const res = await api.getHome()
      setData(res)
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

  const openItems = (query = '') => {
    Taro.reLaunch({ url: `/pages/items/index${query}` })
  }

  const submitSearch = () => {
    const q = keyword.trim()
    openItems(q ? `?q=${encodeURIComponent(q)}` : '')
  }

  const openDetail = (id: number) => {
    Taro.navigateTo({ url: `/pages/item-detail/index?id=${id}` })
  }

  const greeting = `${greetingByHour(new Date().getHours())}，${data?.greetingName || '小满'}`

  return (
    <div className='gw-page' id='screen-home'>
      <main className='home-content'>
        <div className='h-greet'>
          <span className='live-dot' />
          <span className='hi'>{greeting}</span>
          <span className='date num'>{formatToday()}</span>
        </div>

        <div className='h-headline'>
          <h1 className='serif'>
            家里的一切，
            <br />
            都在原位。
          </h1>
          <div className='h-actions'>
            <button
              type='button'
              className='icon-btn h-bell'
              aria-label='提醒'
              onClick={() => Taro.showToast({ title: '暂时没有新的提醒', icon: 'none' })}
            >
              <Icon name='bell' />
            </button>
            <button
              type='button'
              className='avatar h-avatar'
              aria-label='我的'
              onClick={() => Taro.reLaunch({ url: '/pages/profile/index' })}
            >
              满
            </button>
          </div>
        </div>

        <div className='h-search'>
          <Icon name='search' />
          <input
            className='search-input'
            type='search'
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submitSearch()
            }}
            placeholder='搜索物品、存放地点或标签'
            aria-label='搜索物品、存放地点或标签'
          />
          <button type='button' className='h-filter' aria-label='筛选物品' onClick={() => openItems()}>
            <Icon name='sliders-horizontal' />
          </button>
        </div>

        {loading && !data && (
          <div className='gw-state compact'>
            <span className='gw-spinner' />
            <span>正在整理全屋收纳数据…</span>
          </div>
        )}

        {!loading && error && !data && (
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

        {data && (
          <>
            <section className='h-hero' onClick={() => openItems()}>
              <span className='h-hero-arc' />
              <div className='h-hero-top'>
                <span className='h-hero-label'>
                  <Icon name='sparkles' />
                  全屋收纳概览
                </span>
                <span className='h-hero-arrow'>
                  <Icon name='arrow-up-right' />
                </span>
              </div>
              <div className='h-stats'>
                <div className='h-stat'>
                  <div className='row'>
                    <span className='val num'>{data.totalItemQuantity}</span>
                    <span className='unit'>件</span>
                  </div>
                  <div className='cap'>在册物品</div>
                </div>
                <div className='h-stat'>
                  <div className='row'>
                    <span className='val num'>{data.locationCount}</span>
                    <span className='unit'>个</span>
                  </div>
                  <div className='cap'>存放地点</div>
                </div>
                <div className='h-stat'>
                  <div className='row'>
                    <span className='val num'>
                      <span className='plus'>+</span>
                      {data.addedThisMonth}
                    </span>
                    <span className='unit'>件</span>
                  </div>
                  <div className='cap'>本月新增</div>
                </div>
              </div>
            </section>

            <section className='h-sec-spaces'>
              <div className='section-head'>
                <h2>常用空间</h2>
                <button type='button' className='link' onClick={() => Taro.reLaunch({ url: '/pages/locations/index' })}>
                  管理全部
                  <Icon name='chevron-right' />
                </button>
              </div>
              <div className='h-spaces-clip'>
                <div className='h-spaces'>
                  {data.spaces.map((space) => (
                    <button
                      key={space.id}
                      type='button'
                      className='h-space'
                      onClick={() => openItems(`?locationId=${space.id}`)}
                    >
                      {space.coverImage ? (
                        <img src={assetUrl(space.coverImage)} alt={space.name} />
                      ) : (
                        <span className='thumb-ph'>
                          <Icon name='house' />
                        </span>
                      )}
                      <span className='pill glass cnt'>{space.itemCount} 件</span>
                      <span className='info'>
                        <b>{space.name}</b>
                        <span>{space.descendantCount} 个子空间</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </section>

            <section className='h-sec-recent'>
              <div className='section-head'>
                <h2>最近收纳</h2>
                <button type='button' className='link' onClick={() => openItems()}>
                  全部 {data.totalItemQuantity} 件
                  <Icon name='chevron-right' />
                </button>
              </div>
              <div className='h-recent card'>
                {data.recentItems.length === 0 && (
                  <div className='gw-state compact'>
                    <Icon name='package-open' />
                    <span>还没有收纳记录，点击下方“录入”开始整理吧。</span>
                  </div>
                )}
                {data.recentItems.map((item) => {
                  const meta = categoryMeta('其他')
                  return (
                    <button key={item.id} type='button' className='h-recent-row' onClick={() => openDetail(item.id)}>
                      {item.coverImage ? (
                        <img src={assetUrl(item.coverImage)} alt={item.name} />
                      ) : (
                        <span className='h-recent-ph'>
                          <Icon name={meta.icon} />
                        </span>
                      )}
                      <span className='main'>
                        <span className='name'>{item.name}</span>
                        <span className='loc'>
                          <Icon name='map-pin' />
                          {item.locationPathText}
                        </span>
                      </span>
                      <span className={`when num${item.updatedLabel === '今天' ? ' today' : ''}`}>{item.updatedLabel}</span>
                    </button>
                  )
                })}
              </div>
            </section>
          </>
        )}
      </main>

      <AppNav active='home' />
    </div>
  )
}
