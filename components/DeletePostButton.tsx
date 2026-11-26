'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function DeletePostButton({ postId }: { postId: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  async function handleDelete() {
    if (!window.confirm('이 글을 삭제할까요? 올린 이미지도 함께 삭제되며 되돌릴 수 없습니다.')) {
      return
    }

    setBusy(true)
    try {
      const res = await fetch('/api/delete-post', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: [postId] }),
      })

      if (!res.ok) {
        console.error('삭제 실패:', res.status, await res.text())
        alert('삭제에 실패했습니다. 콘솔을 확인해주세요.')
        setBusy(false)
        return
      }

      const data = await res.json()
      if (!data.deleted || data.deleted.length === 0) {
        alert('삭제에 실패했습니다 (권한 문제로 보입니다).')
        setBusy(false)
        return
      }

      router.push('/')
      router.refresh()
    } catch (err) {
      console.error('삭제 요청 실패:', err)
      alert('삭제에 실패했습니다.')
      setBusy(false)
    }
  }

  return (
    <button
      onClick={handleDelete}
      disabled={busy}
      style={{
        fontSize: 12,
        background: 'none',
        border: 'none',
        color: 'var(--accent)',
        cursor: 'pointer',
        padding: 0,
      }}
    >
      {busy ? '삭제 중...' : '삭제하기'}
    </button>
  )
}