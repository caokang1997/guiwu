import { PropsWithChildren } from 'react'
import { useLaunch } from '@tarojs/taro'
import { SPRITE_SYMBOLS } from './assets/sprite'
import './app.scss'

function injectSprite() {
  if (typeof document === 'undefined') return
  if (document.getElementById('gw-sprite')) return
  const holder = document.createElement('div')
  holder.id = 'gw-sprite'
  holder.setAttribute('aria-hidden', 'true')
  holder.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none'
  holder.innerHTML = SPRITE_SYMBOLS
  document.body.insertBefore(holder, document.body.firstChild)
}

function App({ children }: PropsWithChildren<any>) {
  useLaunch(() => {
    injectSprite()
  })

  return children
}

export default App
