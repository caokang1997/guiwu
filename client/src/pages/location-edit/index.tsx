import { useEffect, useMemo, useRef, useState } from 'react'
import Taro, { useDidShow, useRouter } from '@tarojs/taro'
import { api, type LocationNode } from '../../lib/api'
import { Icon } from '../../components/Icon'
import {
  EDITABLE_TYPES,
  LOCATION_FORM_SNAPSHOT_KEY,
  PENDING_LOCATION_KEY,
  flattenTree,
  locationTypeMeta,
  scrollToTop
} from '../../lib/ui'
import './index.scss'

function toast(title: string) {
  Taro.showToast({ title, icon: 'none', duration: 2600 })
}

interface LocationSnapshot {
  name: string
  note: string
  parentId: number | null
  type: string
  itemCount: number
  originalDepth: number
  at: number
}

function readSnapshot(): LocationSnapshot | null {
  try {
    const raw = Taro.getStorageSync(LOCATION_FORM_SNAPSHOT_KEY) as LocationSnapshot | ''
    if (!raw || typeof raw !== 'object') return null
    if (Date.now() - Number(raw.at || 0) > 1000 * 60 * 10) {
      Taro.removeStorageSync(LOCATION_FORM_SNAPSHOT_KEY)
      return null
    }
    Taro.removeStorageSync(LOCATION_FORM_SNAPSHOT_KEY)
    return raw
  } catch {
    return null
  }
}

function collectSubtreeIds(nodes: LocationNode[], targetId: number): Set<number> | null {
  for (const node of nodes) {
    if (node.id === targetId) {
      return new Set(flattenTree([node]).map((x) => x.node.id))
    }
    const found = collectSubtreeIds(node.children || [], targetId)
    if (found) return found
  }
  return null
}

export default function LocationEditPage() {
  const router = useRouter()
  const editId = Number(router.params.id)
  const isEdit = Number.isFinite(editId) && editId > 0
  const parentParam = router.params.parentId ? Number(router.params.parentId) : null
  const selectForItem = router.params.select === '1'

  const [name, setName] = useState('')
  const [note, setNote] = useState('')
  const [parentId, setParentId] = useState<number | null>(
    !isEdit && parentParam && Number.isFinite(parentParam) && parentParam > 0 ? parentParam : null
  )
  const [type, setType] = useState('wardrobe')
  const [itemCount, setItemCount] = useState(0)
  const [originalDepth, setOriginalDepth] = useState(1)
  const [tree, setTree] = useState<LocationNode[]>([])
  const [loading, setLoading] = useState(isEdit)
  const [loadError, setLoadError] = useState('')
  const [saving, setSaving] = useState(false)

  const loadedRef = useRef(false)
  const chipsRef = useRef<HTMLDivElement | null>(null)

  const refreshTree = async () => {
    try {
      const res = await api.getLocationTree()
      setTree(res.rooms)
      return res.rooms
    } catch {
      return tree
    }
  }

  const loadDetail = async () => {
    try {
      setLoadError('')
      const detail = await api.getLocation(editId)
      loadedRef.current = true
      setName(detail.name)
      setNote((detail.note || '').slice(0, 60))
      setParentId(detail.parentId)
      setType(detail.type === 'room' ? 'other' : detail.type)
      setItemCount(detail.itemCount)
      setOriginalDepth(detail.path.length)
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : '地点加载失败')
    } finally {
      setLoading(false)
    }
  }

  const saveSnapshot = () => {
    if (!isEdit) return
    const snapshot: LocationSnapshot = { name, note, parentId, type, itemCount, originalDepth, at: Date.now() }
    try {
      Taro.setStorageSync(LOCATION_FORM_SNAPSHOT_KEY, snapshot)
    } catch {
      // 存储不可用时忽略，不影响跳转添加子空间
    }
  }

  useDidShow(() => {
    scrollToTop()
    // 从“添加子空间”返回时恢复编辑中的内容
    if (isEdit) {
      const snapshot = readSnapshot()
      if (snapshot) {
        setName(typeof snapshot.name === 'string' ? snapshot.name.slice(0, 40) : '')
        setNote(typeof snapshot.note === 'string' ? snapshot.note.slice(0, 60) : '')
        setParentId(typeof snapshot.parentId === 'number' ? snapshot.parentId : null)
        setType(typeof snapshot.type === 'string' && snapshot.type ? snapshot.type : 'other')
        setItemCount(Number(snapshot.itemCount) || 0)
        setOriginalDepth(Math.max(1, Math.min(3, Number(snapshot.originalDepth) || 1)))
        loadedRef.current = true
        setLoading(false)
      }
    }

    refreshTree()
    if (isEdit && !loadedRef.current) {
      loadDetail()
    }
  })

  const flat = useMemo(() => flattenTree(tree), [tree])

  const excludedIds = useMemo(() => {
    if (!isEdit) return new Set<number>()
    return collectSubtreeIds(tree, editId) || new Set<number>([editId])
  }, [tree, editId, isEdit])

  // 可选上级：排除自己与自己的所有后代，避免形成环
  const parentOptions = useMemo(
    () => flat.filter(({ node }) => !excludedIds.has(node.id)),
    [flat, excludedIds]
  )

  const selectedParent = useMemo(
    () => (parentId != null ? parentOptions.find((x) => x.node.id === parentId)?.node || null : null),
    [parentOptions, parentId]
  )

  // 让当前选中的上级地点 chip 自动滚动到可见区域中间
  useEffect(() => {
    const box = chipsRef.current
    if (!box) return
    const active = box.querySelector('.le-chip.on') as HTMLElement | null
    if (!active) return
    const boxRect = box.getBoundingClientRect()
    const activeRect = active.getBoundingClientRect()
    box.scrollLeft += activeRect.left - boxRect.left - (boxRect.width - activeRect.width) / 2
  }, [parentId, parentOptions, loading])

  const effectiveType = parentId === null ? 'room' : type === 'room' || !type ? 'other' : type
  const meta = locationTypeMeta(effectiveType)
  const previewName = name.trim() || (isEdit ? '未命名地点' : '新地点')
  const previewChain = parentId === null ? [] : selectedParent ? selectedParent.path.map((p) => p.name) : ['未知地点']
  const previewMeta = effectiveType === 'room'
    ? '顶层空间 · 房间'
    : `${meta.desc} · ${isEdit ? `已归档 ${itemCount} 件物品` : '新地点，暂无物品'}`

  const chooseParent = (next: number | null) => {
    setParentId(next)
    if (next !== null) {
      setType((prev) => (prev === 'room' || !prev ? 'other' : prev))
    }
  }

  const goBack = () => {
    if (Taro.getCurrentPages().length > 1) {
      Taro.navigateBack()
    } else {
      Taro.reLaunch({ url: '/pages/locations/index' })
    }
  }

  const finishAndLeave = (fallback: string) => {
    const pages = Taro.getCurrentPages()
    if (pages.length > 1) {
      // 返回上一页：从录入表单而来会回到表单，从地点列表而来会回到地点页
      Taro.navigateBack()
    } else if (selectForItem && !isEdit) {
      // 直接打开新建地点页（没有上一页）时，替换为录入表单
      Taro.redirectTo({ url: '/pages/item-form/index' })
    } else {
      Taro.reLaunch({ url: fallback })
    }
  }

  const handleSave = async () => {
    if (saving) return
    const trimmedName = name.trim()
    if (!trimmedName) {
      toast('请填写地点名称')
      return
    }
    if (trimmedName.length > 40) {
      toast('地点名称最多 40 个字')
      return
    }
    if (parentId !== null && !parentOptions.some((x) => x.node.id === parentId)) {
      toast('上级地点不可用，请重新选择')
      return
    }

    setSaving(true)
    const payload = {
      name: trimmedName,
      type: effectiveType,
      parentId,
      note: note.trim() || null
    }
    try {
      if (isEdit) {
        await api.updateLocation(editId, payload)
        await Taro.showToast({ title: '修改已保存', icon: 'none', duration: 1200 })
        setTimeout(() => finishAndLeave('/pages/locations/index'), 280)
      } else {
        const created = await api.createLocation(payload)
        if (selectForItem) {
          Taro.setStorageSync(PENDING_LOCATION_KEY, { id: created.id, name: created.name, at: Date.now() })
        }
        await Taro.showToast({ title: '地点已创建', icon: 'none', duration: 1200 })
        setTimeout(() => finishAndLeave('/pages/locations/index'), 280)
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : '保存失败，请稍后重试')
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (saving || !isEdit) return
    const res = await Taro.showModal({
      title: '删除地点',
      content: `确定要删除「${name.trim() || '这个地点'}」吗？删除后无法恢复。`,
      confirmText: '删除',
      cancelText: '再想想',
      confirmColor: '#c96442'
    })
    if (!res.confirm) return
    setSaving(true)
    try {
      await api.deleteLocation(editId)
      await Taro.showToast({ title: '地点已删除', icon: 'none', duration: 1200 })
      setTimeout(() => finishAndLeave('/pages/locations/index'), 280)
    } catch (e) {
      toast(e instanceof Error ? e.message : '删除失败，请稍后重试')
      setSaving(false)
    }
  }

  if (isEdit && loading) {
    return (
      <div className='gw-page locedit-page'>
        <div className='gw-state' style={{ paddingTop: 120 }}>
          <span className='gw-spinner' />
          <span>正在读取地点信息…</span>
        </div>
      </div>
    )
  }

  if (isEdit && loadError && !loadedRef.current) {
    return (
      <div className='gw-page locedit-page'>
        <div className='gw-state' style={{ paddingTop: 120 }}>
          <Icon name='map-pin' />
          <span>{loadError}</span>
          <button type='button' className='gw-retry' onClick={goBack}>
            返回存放地点
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className='gw-page locedit-page' id='screen-loc-edit'>
      <main className='le-content'>
        <div className='le-top'>
          <button type='button' className='icon-btn le-back' onClick={goBack} aria-label='返回'>
            <Icon name='chevron-left' />
          </button>
          <div className='le-top-title'>
            <div className='eyebrow'>{isEdit ? 'Edit Location' : 'New Location'}</div>
            <h1>{isEdit ? '编辑地点' : '新建地点'}</h1>
          </div>
          <span className='le-mode'>
            <Icon name={isEdit ? 'pencil-line' : 'plus'} />
            {isEdit ? '编辑中' : '新建中'}
          </span>
        </div>

        <section className='le-preview'>
          <span className='le-pv-tag'>实时预览</span>
          <span className='le-pv-ico'>
            <Icon name={meta.icon} />
          </span>
          <div className='le-pv-main'>
            <div className='le-pv-path'>
              <Icon name='house' />
              全屋空间
              {previewChain.map((part, index) => (
                <span key={`${part}-${index}`} className='le-pv-crumb'>
                  <i>›</i>
                  {part}
                </span>
              ))}
            </div>
            <div className='le-pv-name'>{previewName}</div>
            <div className='le-pv-meta'>{previewMeta}</div>
          </div>
        </section>

        <section className='le-field'>
          <div className='le-label-row'>
            <span className='le-label'>
              上级地点 <i>*</i>
            </span>
            <span className='le-hint'>决定它在哪一层</span>
          </div>
          <div className='le-chips-clip' ref={chipsRef}>
            <div className='le-chips'>
              <button
                type='button'
                className={`le-chip${parentId === null ? ' on' : ''}`}
                onClick={() => chooseParent(null)}
              >
                <Icon name='house' />
                顶层空间
              </button>
              {parentOptions.map(({ node, depth }) => (
                <button
                  key={node.id}
                  type='button'
                  className={`le-chip${parentId === node.id ? ' on' : ''}`}
                  onClick={() => chooseParent(node.id)}
                >
                  {depth > 0 ? `└ ${node.name}` : node.name}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className='le-field'>
          <div className='le-label-row'>
            <span className='le-label'>
              地点名称 <i>*</i>
            </span>
            <span className='le-hint num'>{name.length} / 40</span>
          </div>
          <div className='le-input'>
            <input
              className='val'
              type='text'
              value={name}
              maxLength={40}
              onChange={(e) => setName(e.target.value.slice(0, 40))}
              placeholder='例如：衣柜 · 顶层'
              aria-label='地点名称'
            />
            {name && (
              <button type='button' className='clear' onClick={() => setName('')} aria-label='清空名称'>
                <Icon name='x' />
              </button>
            )}
          </div>
        </section>

        <section className='le-field'>
          <div className='le-label-row'>
            <span className='le-label'>空间类型</span>
            {isEdit && originalDepth < 3 && (
              <button
                type='button'
                className='le-addchild'
                onClick={() => {
                  saveSnapshot()
                  Taro.navigateTo({ url: `/pages/location-edit/index?parentId=${editId}` })
                }}
              >
                <Icon name='plus' />
                添加子空间
              </button>
            )}
            {parentId === null && !(isEdit && originalDepth < 3) && (
              <span className='le-hint'>顶层空间无需选择类型</span>
            )}
          </div>
          <div className={`le-types${parentId === null ? ' disabled' : ''}`}>
            {EDITABLE_TYPES.map((t) => {
              const on = parentId !== null && effectiveType === t.value
              return (
                <button
                  key={t.value}
                  type='button'
                  className={`le-type${on ? ' on' : ''}`}
                  disabled={parentId === null}
                  onClick={() => setType(t.value)}
                >
                  {on && (
                    <span className='tick'>
                      <Icon name='check' />
                    </span>
                  )}
                  <Icon name={t.icon} />
                  <span>{t.label}</span>
                </button>
              )
            })}
          </div>
        </section>

        <section className='le-field'>
          <div className='le-label-row'>
            <span className='le-label'>
              备注说明 <span className='opt'>选填</span>
            </span>
            <span className='le-hint'>说明里面放了什么，之后更好找</span>
          </div>
          <div className='le-textarea'>
            <textarea
              className='le-textarea-el'
              value={note}
              maxLength={60}
              onChange={(e) => setNote(e.target.value.slice(0, 60))}
              placeholder='例如：左侧放羽绒服，右侧放床品四件套。'
              aria-label='备注说明'
            />
            <span className='count num'>{note.length} / 60</span>
          </div>
        </section>

        <div className='le-tip'>
          <Icon name='sparkles' />
          <span>{isEdit ? '修改名称或上级地点后，关联物品的位置路径会同步更新。' : '保存后即可在录入物品时选择这个地点。'}</span>
        </div>
      </main>

      <div className='le-bar'>
        {isEdit && (
          <button type='button' className='le-del' onClick={handleDelete} disabled={saving}>
            <Icon name='trash-2' />
            删除
          </button>
        )}
        <button type='button' className='le-save' onClick={handleSave} disabled={saving}>
          <Icon name={saving ? 'rotate-ccw' : 'check'} />
          {saving ? '保存中…' : isEdit ? '保存修改' : '创建地点'}
        </button>
      </div>
    </div>
  )
}
