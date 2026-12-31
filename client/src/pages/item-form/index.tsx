import { Fragment, useMemo, useRef, useState } from 'react'
import Taro, { useDidShow, useRouter } from '@tarojs/taro'
import { api, assetUrl, type ItemDetail, type LocationNode } from '../../lib/api'
import { pickImageFiles } from '../../lib/media'
import { Icon } from '../../components/Icon'
import { LocationPicker } from '../../components/LocationPicker'
import {
  CATEGORY_OPTIONS,
  ITEM_DRAFT_KEY,
  ITEM_FORM_SNAPSHOT_KEY,
  PENDING_LOCATION_KEY,
  flattenTree,
  scrollToTop
} from '../../lib/ui'
import './index.scss'

const DRAFT_KEY = ITEM_DRAFT_KEY

interface FormSnapshot {
  name: string
  category: string
  quantity: number
  locationId: number | null
  note: string
  photos: string[]
  tags: string[]
  isFavorite: boolean
  at: number
}

function readSnapshot(): FormSnapshot | null {
  try {
    const raw = Taro.getStorageSync(ITEM_FORM_SNAPSHOT_KEY) as FormSnapshot | ''
    if (!raw || typeof raw !== 'object') return null
    if (Date.now() - Number(raw.at || 0) > 1000 * 60 * 10) {
      Taro.removeStorageSync(ITEM_FORM_SNAPSHOT_KEY)
      return null
    }
    Taro.removeStorageSync(ITEM_FORM_SNAPSHOT_KEY)
    return raw
  } catch {
    return null
  }
}

interface ItemDraft {
  name: string
  category: string
  quantity: number
  locationId: number | null
  note: string
  photos: string[]
  savedAt: number
}

function toast(title: string) {
  Taro.showToast({ title, icon: 'none', duration: 2000 })
}

function goBack(fallback = '/pages/items/index') {
  if (Taro.getCurrentPages().length > 1) {
    Taro.navigateBack()
  } else {
    Taro.reLaunch({ url: fallback })
  }
}

function readDraft(): ItemDraft | null {
  try {
    const raw = Taro.getStorageSync(DRAFT_KEY)
    if (!raw) return null
    const draft = raw as ItemDraft
    if (!draft || typeof draft !== 'object') return null
    if (Date.now() - Number(draft.savedAt || 0) > 1000 * 60 * 60 * 24 * 7) return null
    return {
      name: typeof draft.name === 'string' ? draft.name.slice(0, 60) : '',
      category: CATEGORY_OPTIONS.includes(draft.category) ? draft.category : '衣物',
      quantity: Math.max(1, Math.min(999, Number(draft.quantity) || 1)),
      locationId: typeof draft.locationId === 'number' ? draft.locationId : null,
      note: typeof draft.note === 'string' ? draft.note.slice(0, 100) : '',
      photos: Array.isArray(draft.photos) ? draft.photos.filter((x) => typeof x === 'string').slice(0, 6) : [],
      savedAt: Number(draft.savedAt) || 0
    }
  } catch {
    return null
  }
}

export default function ItemFormPage() {
  const router = useRouter()
  const editId = Number(router.params.id)
  const isEdit = Number.isFinite(editId) && editId > 0
  const paramLocationId = Number(router.params.locationId)

  const draft = useMemo(() => (isEdit ? null : readDraft()), [isEdit])

  const [name, setName] = useState(draft?.name || '')
  const [category, setCategory] = useState(draft?.category || '衣物')
  const [quantity, setQuantity] = useState(draft?.quantity || 1)
  const [locationId, setLocationId] = useState<number | null>(
    draft?.locationId ?? (Number.isFinite(paramLocationId) && paramLocationId > 0 ? paramLocationId : null)
  )
  const [note, setNote] = useState(draft?.note || '')
  const [photos, setPhotos] = useState<string[]>(draft?.photos || [])
  const [tags, setTags] = useState<string[]>([])
  const [isFavorite, setIsFavorite] = useState(false)

  const [tree, setTree] = useState<LocationNode[]>([])
  const [pickerOpen, setPickerOpen] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(isEdit)
  const [loadError, setLoadError] = useState('')

  const loadedRef = useRef(false)
  const draftToastRef = useRef(false)

  const refreshTree = async () => {
    try {
      const res = await api.getLocationTree()
      setTree(res.rooms)
      return res.rooms
    } catch {
      return tree
    }
  }

  const loadItem = async () => {
    try {
      setLoadError('')
      const detail: ItemDetail = await api.getItem(editId)
      loadedRef.current = true
      setName(detail.name)
      setCategory(detail.category)
      setQuantity(detail.quantity)
      setLocationId(detail.locationId)
      setNote((detail.note || '').slice(0, 100))
      setPhotos(detail.photos.map((p) => p.url))
      setTags(detail.tags || [])
      setIsFavorite(detail.isFavorite)
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : '物品加载失败')
    } finally {
      setLoading(false)
    }
  }

  const saveSnapshot = () => {
    const snapshot: FormSnapshot = { name, category, quantity, locationId, note, photos, tags, isFavorite, at: Date.now() }
    try {
      Taro.setStorageSync(ITEM_FORM_SNAPSHOT_KEY, snapshot)
    } catch {
      // 存储不可用时只影响返回后的内容恢复，不阻塞新建地点
    }
  }

  useDidShow(() => {
    scrollToTop()
    // 从“新建地点”返回时优先恢复刚才填写的表单内容（Taro H5 返回后页面组件可能重新挂载）
    const snapshot = readSnapshot()
    if (snapshot) {
      setName(typeof snapshot.name === 'string' ? snapshot.name.slice(0, 60) : '')
      setCategory(CATEGORY_OPTIONS.includes(snapshot.category) ? snapshot.category : '衣物')
      setQuantity(Math.max(1, Math.min(999, Number(snapshot.quantity) || 1)))
      setLocationId(typeof snapshot.locationId === 'number' ? snapshot.locationId : null)
      setNote(typeof snapshot.note === 'string' ? snapshot.note.slice(0, 100) : '')
      setPhotos(Array.isArray(snapshot.photos) ? snapshot.photos.slice(0, 6) : [])
      setTags(Array.isArray(snapshot.tags) ? snapshot.tags : [])
      setIsFavorite(!!snapshot.isFavorite)
      draftToastRef.current = true
      if (isEdit) {
        loadedRef.current = true
        setLoading(false)
      }
    }

    refreshTree().then(() => {
      const pending = Taro.getStorageSync(PENDING_LOCATION_KEY) as { id?: number; name?: string; at?: number } | ''
      if (pending && typeof pending === 'object' && pending.id && Date.now() - Number(pending.at || 0) < 10 * 60 * 1000) {
        setLocationId(pending.id)
        Taro.removeStorageSync(PENDING_LOCATION_KEY)
        toast(`已选择新建地点「${pending.name || ''}」`)
      }
    })

    if (isEdit && !loadedRef.current) {
      loadItem()
    }
    if (!isEdit && draft && !draftToastRef.current) {
      draftToastRef.current = true
      setTimeout(() => toast('已恢复上次保存的草稿'), 300)
    }
  })

  const flat = useMemo(() => flattenTree(tree), [tree])
  const selectedNode = useMemo(() => (locationId ? flat.find((x) => x.node.id === locationId)?.node || null : null), [flat, locationId])

  const handlePick = async (source: 'camera' | 'album') => {
    if (uploading || saving) return
    const remain = 6 - photos.length
    if (remain <= 0) {
      toast('最多保存 6 张照片')
      return
    }
    setUploading(true)
    try {
      const files = await pickImageFiles(remain, [source === 'camera' ? 'camera' : 'album'])
      if (files.length === 0) return
      const urls = [...photos]
      for (const file of files) {
        if (urls.length >= 6) break
        const url = await api.uploadImage(file)
        urls.push(url)
        setPhotos([...urls])
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : '照片上传失败，请稍后重试')
    } finally {
      setUploading(false)
    }
  }

  const removePhoto = (index: number) => {
    if (uploading) return
    setPhotos(photos.filter((_, i) => i !== index))
  }

  const saveDraft = () => {
    const payload: ItemDraft = { name, category, quantity, locationId, note, photos, savedAt: Date.now() }
    try {
      Taro.setStorageSync(DRAFT_KEY, payload)
      toast('草稿已保存，下次进入会自动恢复')
    } catch {
      toast('草稿保存失败，请检查浏览器存储权限')
    }
  }

  const handleSave = async () => {
    if (saving || uploading) return
    const trimmedName = name.trim()
    if (!trimmedName) {
      toast('请填写物品名称')
      return
    }
    if (!locationId) {
      toast('请选择存放地点')
      return
    }
    setSaving(true)
    const payload = {
      name: trimmedName,
      category,
      quantity,
      locationId,
      note: note.trim() || null,
      tags,
      photos,
      coverPhotoUrl: photos[0] || undefined,
      isFavorite
    }
    try {
      if (isEdit) {
        await api.updateItem(editId, payload)
        await Taro.showToast({ title: '修改已保存', icon: 'none', duration: 1200 })
        setTimeout(() => goBack(`/pages/item-detail/index?id=${editId}`), 260)
      } else {
        const created = await api.createItem(payload)
        Taro.removeStorageSync(DRAFT_KEY)
        await Taro.showToast({ title: '物品已归档', icon: 'none', duration: 1200 })
        setTimeout(() => {
          Taro.redirectTo({ url: `/pages/item-detail/index?id=${created.id}` })
        }, 260)
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : '保存失败，请稍后重试')
      setSaving(false)
    }
  }

  if (isEdit && loading) {
    return (
      <div className='gw-page form-page'>
        <div className='gw-state' style={{ paddingTop: 120 }}>
          <span className='gw-spinner' />
          <span>正在读取物品信息…</span>
        </div>
      </div>
    )
  }

  if (isEdit && loadError && !loadedRef.current) {
    return (
      <div className='gw-page form-page'>
        <div className='gw-state' style={{ paddingTop: 120 }}>
          <Icon name='package-open' />
          <span>{loadError}</span>
          <button type='button' className='gw-retry' onClick={() => goBack()}>
            返回
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className='gw-page form-page' id='screen-add'>
      <main className='af-content'>
        <div className='af-top'>
          <button type='button' className='icon-btn af-back' onClick={() => goBack()} aria-label='返回'>
            <Icon name='chevron-left' />
          </button>
          <div className='af-top-title'>
            <div className='eyebrow'>{isEdit ? 'Edit Item' : 'New Item'}</div>
            <h1>{isEdit ? '编辑物品' : '录入物品'}</h1>
          </div>
          {isEdit ? (
            <span className='af-mode'>
              <Icon name='pencil-line' />
              编辑中
            </span>
          ) : (
            <button type='button' className='af-draft' onClick={saveDraft}>
              存草稿
            </button>
          )}
        </div>

        <section className='af-photos-sec'>
          <div className='af-label-row'>
            <span className='af-label'>
              照片存档 <span className='opt'>选填</span>
            </span>
            <span className='af-hint'>
              已存 <b>{photos.length}</b> / 6 张
            </span>
          </div>
          <div className='af-photos'>
            {photos.map((url, index) => (
              <div className='af-photo' key={`${url}-${index}`}>
                <img src={assetUrl(url)} alt={`存档照片 ${index + 1}`} />
                <span className='ok'>
                  <Icon name='check' />
                </span>
                <button type='button' className='rm' onClick={() => removePhoto(index)} aria-label='移除照片'>
                  <Icon name='x' />
                </button>
                {index === 0 && (
                  <span className='cover'>
                    <Icon name='camera' />
                    封面
                  </span>
                )}
              </div>
            ))}
            {photos.length < 6 && (
              <>
                <button type='button' className='af-add' onClick={() => handlePick('camera')} disabled={uploading}>
                  <span className='ring'>
                    {uploading ? <span className='gw-spinner' /> : <Icon name='camera' />}
                  </span>
                  <span>{uploading ? '上传中' : '拍照'}</span>
                </button>
                <button type='button' className='af-add' onClick={() => handlePick('album')} disabled={uploading}>
                  <span className='ring'>
                    <Icon name='images' />
                  </span>
                  <span>相册</span>
                </button>
              </>
            )}
          </div>
        </section>

        <section className='af-field'>
          <div className='af-label-row'>
            <span className='af-label'>
              物品名称 <i>*</i>
            </span>
            <span className='af-count num'>{name.length} / 60</span>
          </div>
          <div className='af-input'>
            <input
              className='val'
              type='text'
              value={name}
              maxLength={60}
              onChange={(e) => setName(e.target.value.slice(0, 60))}
              placeholder='例如：鹅绒羽绒服'
              aria-label='物品名称'
            />
            {name && (
              <button type='button' className='clear' onClick={() => setName('')} aria-label='清空名称'>
                <Icon name='x' />
              </button>
            )}
          </div>
        </section>

        <section className='af-field' style={{ marginTop: 12 }}>
          <div className='af-label-row'>
            <span className='af-label'>
              存放地点 <i>*</i>
            </span>
            <button
              type='button'
              className='af-newloc'
              onClick={() => {
                saveSnapshot()
                Taro.navigateTo({ url: '/pages/location-edit/index?select=1' })
              }}
            >
              <Icon name='plus' />
              新建地点
            </button>
          </div>
          <button type='button' className={`af-loc${selectedNode ? '' : ' empty'}`} onClick={() => setPickerOpen(true)}>
            <span className='pin'>
              <Icon name='map-pin' />
            </span>
            <span className={`path${selectedNode ? '' : ' ph'}`}>
              {selectedNode
                ? selectedNode.path.map((p, index) => (
                    <Fragment key={p.id}>
                      {index > 0 && <i>›</i>}
                      {p.name}
                    </Fragment>
                  ))
                : '请选择存放地点'}
            </span>
            <span className='chev'>
              <Icon name='chevron-down' />
            </span>
          </button>
        </section>

        <section className='af-field' style={{ marginTop: 12 }}>
          <div className='af-label-row'>
            <span className='af-label'>物品分类</span>
          </div>
          <div className='af-cats-clip'>
            <div className='af-cats'>
              {CATEGORY_OPTIONS.map((c) => (
                <button
                  key={c}
                  type='button'
                  className={`af-cat${category === c ? ' on' : ''}`}
                  onClick={() => setCategory(c)}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className='af-note-field'>
          <div className='af-label-row'>
            <span className='af-label'>
              收纳备注 <span className='opt'>选填</span>
            </span>
            <div className='af-stepper-wrap'>
              <span className='q-label'>数量</span>
              <div className='af-stepper'>
                <button
                  type='button'
                  className='sbtn'
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label='减少数量'
                >
                  <Icon name='minus' />
                </button>
                <span className='num'>{quantity}</span>
                <button
                  type='button'
                  className='sbtn plus'
                  onClick={() => setQuantity((q) => Math.min(999, q + 1))}
                  aria-label='增加数量'
                >
                  <Icon name='plus' />
                </button>
              </div>
            </div>
          </div>
          <div className='af-textarea'>
            <textarea
              className='af-textarea-el'
              value={note}
              maxLength={100}
              onChange={(e) => setNote(e.target.value.slice(0, 100))}
              placeholder='例如：放在顶层左侧，旁边放了干燥剂。'
              aria-label='收纳备注'
            />
            <span className='count num'>{note.length} / 100</span>
          </div>
        </section>

        <div className='af-tip'>
          <Icon name='sparkles' />
          <span>拍摄建议：光线充足、主体清晰，之后找物会更快。</span>
        </div>
      </main>

      <div className='af-bar'>
        <button type='button' className='af-save' onClick={handleSave} disabled={saving || uploading}>
          <Icon name={saving ? 'rotate-ccw' : 'check'} />
          {saving ? '保存中…' : uploading ? '照片上传中…' : isEdit ? '保存修改' : '保存物品'}
        </button>
      </div>

      <LocationPicker
        visible={pickerOpen}
        tree={tree}
        value={locationId}
        title='选择存放地点'
        onClose={() => setPickerOpen(false)}
        onSelect={(node) => {
          setLocationId(node.id)
          setPickerOpen(false)
        }}
      />
    </div>
  )
}
