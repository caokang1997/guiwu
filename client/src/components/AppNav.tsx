import Taro from '@tarojs/taro'
import { Icon } from './Icon'

export type NavKey = 'home' | 'items' | 'locations' | 'profile'

interface AppNavProps {
  active: NavKey
}

const ITEMS: Array<{ key: NavKey; label: string; icon: string; url: string }> = [
  { key: 'home', label: '首页', icon: 'house', url: '/pages/home/index' },
  { key: 'items', label: '物品', icon: 'package', url: '/pages/items/index' },
  { key: 'locations', label: '地点', icon: 'map-pin', url: '/pages/locations/index' },
  { key: 'profile', label: '我的', icon: 'user-round', url: '/pages/profile/index' }
]

/** 自定义底部导航：与设计稿一致，中间为凸起的录入按钮。 */
export function AppNav({ active }: AppNavProps) {
  const go = (url: string) => {
    Taro.reLaunch({ url })
  }

  return (
    <nav className='gw-nav'>
      {ITEMS.slice(0, 2).map((item) => (
        <div
          key={item.key}
          className={`nav-item${active === item.key ? ' on' : ''}`}
          onClick={() => active !== item.key && go(item.url)}
        >
          <span className='nav-ico'>
            <Icon name={item.icon} />
          </span>
          <span>{item.label}</span>
        </div>
      ))}

      <div className='nav-fab-wrap' onClick={() => go('/pages/item-form/index')}>
        <span className='nav-fab'>
          <Icon name='plus' />
        </span>
        <span>录入</span>
      </div>

      {ITEMS.slice(2).map((item) => (
        <div
          key={item.key}
          className={`nav-item${active === item.key ? ' on' : ''}`}
          onClick={() => active !== item.key && go(item.url)}
        >
          <span className='nav-ico'>
            <Icon name={item.icon} />
          </span>
          <span>{item.label}</span>
        </div>
      ))}
    </nav>
  )
}
