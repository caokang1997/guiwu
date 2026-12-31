import { Fragment, useState } from 'react'
import Taro, { useDidShow, useRouter } from '@tarojs/taro'
import { api, assetUrl, type ItemDetail, type LocationNode } from '../../lib/api'
import { pickImageFiles } from '../../lib/media'
import { Icon } from '../../components/Icon'
import { LocationPicker } from '../../components/LocationPicker'
import { categoryMeta, photoZoom, scrollToTop } from '../../lib/ui'
import './index.scss'

function goBack() {
  if (Taro.getCurrentPages().length > 1) {
    Taro.navigateBack()
  } else {
    Taro.reLaunch({ url: '/pages/items/index' })
  }
}

function toast(title: string) {
  Taro.showToast({ title, icon: 'none', duration: 2000 })
}

export default function ItemDetailPage() {
  const router = useRouter()
  const id = Number(router.params.id)

  const [item, setItem] = useState<ItemDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tree, setTree] = useState<LocationNode[]>([])
  const [moveOpen, setMoveOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)

  const load = async () => {
    if (!Number.isFinite(id) || id <= 0) {
      setError('物品编号无效')
      setLoading(false)
      return
    }
    try {
      setError('')
      const detail = await api.getItem(id)
      setItem(detail)
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }

  const ensureTree = async () => {
    if (tree.length > 0) return
    try {
      const res = await api.getLocationTree()
      setTree(res.rooms)
    } catch (e) {
      toast(e instanceof Error ? e.message : '地点加载失败')
    }
  }

  useDidShow(() => {
    scrollToTop()
    load()
  })

  const openMove = async () => {
    setMoreOpen(false)
    await ensureTree()
    setMoveOpen(true)
  }

  const handleMove = async (node: LocationNode) => {
    setMoveOpen(false)
    if (!item || node.id === item.locationId) return
    setBusy(true)
    try {
      const updated = await api.moveItem(item.id, node.id)
      setItem(updated)
      toast(`已移动到「${node.name}」`)
    } catch (e) {
      toast(e instanceof Error ? e.message : '移动失败，请稍后重试')
    } finally {
      setBusy(false)
    }
  }

  const handleFavorite = async () => {
    if (!item || busy) return
    try {
      const res = await api.toggleFavorite(item.id)
      setItem({ ...item, isFavorite: res.isFavorite })
    } catch (e) {
      toast(e instanceof Error ? e.message : '操作失败，请稍后重试')
    }
  }

  const handleShare = async () => {
    if (!item) return
    const text = `归物 · ${item.name}｜存放于 ${item.locationPathText}，共 ${item.quantity} 件。`
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title: `归物 · ${item.name}`, text })
        return
      }
    } catch {
      return
    }
    try {
      await Taro.setClipboardData({ data: text })
      toast('物品信息已复制，可以分享给家人')
    } catch {
      toast('复制失败，请稍后重试')
    }
  }

  const handleDelete = async () => {
    if (!item || busy) return
    setMoreOpen(false)
    const res = await Taro.showModal({
      title: '删除物品',
      content: `确定要删除「${item.name}」吗？删除后无法恢复。`,
      confirmText: '删除',
      cancelText: '再想想',
      confirmColor: '#c96442'
    })
    if (!res.confirm) return
    setBusy(true)
    try {
      await api.deleteItem(item.id)
      await Taro.showToast({ title: '物品已删除', icon: 'none', duration: 1200 })
      setTimeout(() => goBack(), 300)
    } catch (e) {
      toast(e instanceof Error ? e.message : '删除失败，请稍后重试')
      setBusy(false)
    }
  }

  const handleAddPhoto = async () => {
    if (!item || uploading) return
    if (item.photos.length >= 6) {
      toast('最多保存 6 张照片')
      return
    }
    try {
      const files = await pickImageFiles(6 - item.photos.length)
      if (files.length === 0) return
      setUploading(true)
      const urls = item.photos.map((p) => p.url)
      for (const file of files.slice(0, 6 - urls.length)) {
        const url = await api.uploadImage(file)
        urls.push(url)
      }
      const coverUrl = item.photos[0]?.url || urls[0]
      const updated = await api.updateItem(item.id, {
        name: item.name,
        category: item.category,
        quantity: item.quantity,
        locationId: item.locationId,
        note: item.note,
        tags: item.tags,
        photos: urls,
        coverPhotoUrl: coverUrl,
        isFavorite: item.isFavorite
      })
      setItem(updated)
      toast('照片已存档')
    } catch (e) {
      toast(e instanceof Error ? e.message : '照片上传失败，请稍后重试')
    } finally {
      setUploading(false)
    }
  }

  const previewPhoto = (index: number) => {
    if (!item) return
    const urls = item.photos.map((p) => assetUrl(p.url))
    Taro.previewImage({ current: urls[index], urls })
  }

  if (loading && !item) {
    return (
      <div className='gw-page detail-page'>
        <div className='gw-state' style={{ paddingTop: 130 }}>
          <span className='gw-spinner' />
          <span>正在打开物品档案…</span>
        </div>
      </div>
    )
  }

  if (!item) {
    return (
      <div className='gw-page detail-page'>
        <div className='d-top'>
          <button type='button' className='glass-btn d-back-solid' onClick={goBack} aria-label='返回'>
            <Icon name='chevron-left' />
          </button>
        </div>
        <div className='gw-state' style={{ paddingTop: 130 }}>
          <Icon name='package-open' />
          <span>{error || '物品不存在或已被删除。'}</span>
          <button type='button' className='gw-retry' onClick={goBack}>
            返回物品清单
          </button>
        </div>
      </div>
    )
  }

  const meta = categoryMeta(item.category)
  const cover = item.photos[0]?.url || null
  const firstTag = item.tags[0]
  const secondTag = item.tags[1]
  const photoCount = item.photos.length

  return (
    <div className='gw-page detail-page' id='screen-detail'>
      <div className={`d-hero${cover ? '' : ' d-hero-ph'}`}>
        {cover ? (
          <img src={assetUrl(cover)} alt={item.name} />
        ) : (
          <div className={`thumb-ph tone-${meta.tone}`}>
            <Icon name={meta.icon} />
          </div>
        )}
      </div>

      <div className='d-top'>
        <button type='button' className='glass-btn' onClick={goBack} aria-label='返回'>
          <Icon name='chevron-left' />
        </button>
        <div className='d-top-right'>
          <button type='button' className='glass-btn' onClick={handleShare} aria-label='分享'>
            <Icon name='share-2' />
          </button>
          <div className='d-more-wrap'>
            <button type='button' className='glass-btn' onClick={() => setMoreOpen((v) => !v)} aria-label='更多操作'>
              <Icon name='ellipsis' />
            </button>
            {moreOpen && (
              <>
                <div className='d-more-mask' onClick={() => setMoreOpen(false)} />
                <div className='d-more-menu'>
                  <button
                    type='button'
                    className='d-more-item'
                    onClick={() => {
                      setMoreOpen(false)
                      Taro.navigateTo({ url: `/pages/item-form/index?id=${item.id}` })
                    }}
                  >
                    <Icon name='pencil-line' />
                    编辑物品
                  </button>
                  <button type='button' className='d-more-item' onClick={openMove}>
                    <Icon name='move-right' />
                    移动位置
                  </button>
                  <button type='button' className='d-more-item danger' onClick={handleDelete}>
                    <Icon name='trash-2' />
                    删除物品
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <main className='d-sheet'>
        <div className='d-row'>
          <div className='d-cats'>
            <span className='pill green'>
              {item.category}
              {firstTag ? ` · ${firstTag}` : ''}
            </span>
            {secondTag && <span className='pill lime'>{secondTag}</span>}
          </div>
          <button
            type='button'
            className={`icon-btn d-heart${item.isFavorite ? ' fav-on' : ''}`}
            onClick={handleFavorite}
            aria-label={item.isFavorite ? '取消收藏' : '收藏'}
          >
            <Icon name='heart' />
          </button>
        </div>

        <h1 className='d-title serif'>{item.name}</h1>
        <div className='d-en'>GUIWU ARCHIVE · NO. {String(item.id).padStart(4, '0')}</div>

        <button type='button' className='d-loc' onClick={openMove}>
          <span className='loc-ico'>
            <Icon name='map-pin' />
          </span>
          <span className='loc-main'>
            <span className='cap'>存放位置</span>
            <span className='path'>
              {item.locationPath.map((p, index) => (
                <Fragment key={p.id}>
                  {index > 0 && <i>›</i>}
                  {p.name}
                </Fragment>
              ))}
            </span>
          </span>
          <span className='loc-arrow'>
            <Icon name='chevron-right' />
          </span>
        </button>

        <div className='d-meta'>
          <div className='d-meta-item'>
            <span className='cap'>
              <Icon name='boxes' />
              数量
            </span>
            <span className='val'>
              <span className='num'>{item.quantity}</span>件
            </span>
          </div>
          <div className='d-meta-item'>
            <span className='cap'>
              <Icon name='calendar-days' />
              归档日期
            </span>
            <span className='val date'>{item.archivedDate}</span>
          </div>
        </div>

        {item.note && (
          <>
            <div className='d-sec-head d-note-head'>
              <h2>收纳备注</h2>
            </div>
            <p className='d-note'>{item.note}</p>
          </>
        )}

        <div className='d-sec-head d-photo-head'>
          <h2>
            照片存档<span className='n'>{photoCount}</span>
          </h2>
          <button type='button' className='link' onClick={handleAddPhoto}>
            {uploading ? '上传中…' : '添加照片'}
            <Icon name='chevron-right' />
          </button>
        </div>
        <div className='d-photos'>
          {item.photos.map((photo, index) => (
            <button
              key={photo.id}
              type='button'
              className='d-photo'
              onClick={() => previewPhoto(index)}
              aria-label={`查看第 ${index + 1} 张照片`}
            >
              <img
                className={photoZoom(photo.url) ? 'zoom' : ''}
                src={assetUrl(photo.url)}
                alt={`${item.name} 存档照片 ${index + 1}`}
              />
              {photo.isCover && (
                <span className='check'>
                  <Icon name='check' />
                </span>
              )}
            </button>
          ))}
          {photoCount < 6 && (
            <button type='button' className='d-photo add' onClick={handleAddPhoto} disabled={uploading}>
              <Icon name={uploading ? 'rotate-ccw' : 'camera'} />
              <span>{uploading ? '上传中' : '添加'}</span>
            </button>
          )}
        </div>
        {photoCount === 0 && <p className='d-photo-empty'>还没有存档照片，拍一张照片，之后找物会更快。</p>}
      </main>

      <div className='d-bar'>
        <button type='button' className='d-btn ghost' onClick={openMove} disabled={busy}>
          <Icon name='move-right' />
          移动位置
        </button>
        <button
          type='button'
          className='d-btn primary'
          onClick={() => Taro.navigateTo({ url: `/pages/item-form/index?id=${item.id}` })}
        >
          <Icon name='pencil-line' />
          编辑物品
        </button>
      </div>

      <LocationPicker
        visible={moveOpen}
        tree={tree}
        value={item.locationId}
        title='移动物品到'
        onClose={() => setMoveOpen(false)}
        onSelect={handleMove}
      />
    </div>
  )
}
