import type { CSSProperties } from 'react'

interface IconProps {
  name: string
  className?: string
  style?: CSSProperties
}

/** 引用全局注入的 Lucide symbol sprite。 */
export function Icon({ name, className, style }: IconProps) {
  return (
    <svg className={className ? `ic ${className}` : 'ic'} style={style} aria-hidden='true'>
      <use href={`#i-${name}`} />
    </svg>
  )
}
