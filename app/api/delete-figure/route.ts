import { NextRequest, NextResponse } from 'next/server'
import { DeleteObjectCommand, ListObjectsV2Command } from '@aws-sdk/client-s3'
import { createClient } from '@/lib/supabase/server'
import { s3, BUCKET, keyFromUrl } from '@/lib/storage/s3'

export const dynamic = 'force-dynamic'

async function deleteKeys(keys: string[]): Promise<number> {
  let deleted = 0
  for (const key of keys) {
    try {
      await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }))
      deleted++
    } catch (err) {
      console.error('저장소 파일 삭제 실패:', key, err)
    }
  }
  return deleted
}

export async function POST(request: NextRequest) {
  try {
    // 1) 로그인한 사람만 지울 수 있다
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const urls: string[] = Array.isArray(body.urls) ? body.urls : []
    const prefix: string | undefined = body.prefix
    const keepUrls: string[] = Array.isArray(body.keepUrls) ? body.keepUrls : []

    // 2) 크롭 figure 삭제: 데이터베이스(figures 표)에 더 이상 없는 그림만 지운다
    //    (편집 화면이 표에서 먼저 지운 뒤 이 요청을 보낸다.
    //     아직 표에 남아 있는 그림은 다른 글이 쓰고 있을 수 있으니 건드리지 않는다)
    const requested = urls.map((u) => String(u))
    let explicitKeys: string[] = []
    if (requested.length > 0) {
      const { data: stillUsed } = await supabase
        .from('figures')
        .select('image_url')
        .in('image_url', requested)
      const used = new Set((stillUsed ?? []).map((r) => r.image_url as string))
      explicitKeys = requested
        .filter((u) => !used.has(u))
        .map((u) => keyFromUrl(u))
        .filter((k): k is string => !!k && k.startsWith('figures/'))
    }

    let deleted = await deleteKeys(explicitKeys)

    // 3) 본문 이미지 정리: "내 글"의 폴더에서 본문에 없는 파일만 지운다
    const prefixMatch = typeof prefix === 'string' ? prefix.match(/^uploads\/([A-Za-z0-9-]+)\/$/) : null
    if (prefixMatch) {
      const { data: post } = await supabase
        .from('posts')
        .select('id')
        .eq('id', prefixMatch[1])
        .eq('author_id', user.id)
        .maybeSingle()

      if (post) {
        const keepKeys = new Set(
          keepUrls.map((u) => keyFromUrl(String(u))).filter((k): k is string => !!k)
        )

        const listed = await s3.send(
          new ListObjectsV2Command({ Bucket: BUCKET, Prefix: prefix })
        )

        const orphans = (listed.Contents ?? [])
          .map((o) => o.Key)
          .filter((k): k is string => !!k)
          .filter((k) => !keepKeys.has(k))

        deleted += await deleteKeys(orphans)
      }
    }

    return NextResponse.json({ deleted })
  } catch (err) {
    console.error('삭제 요청 처리 실패:', err)
    return NextResponse.json({ error: 'delete failed' }, { status: 500 })
  }
}