import { unstable_cache } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createPublicClient } from '@/lib/supabase/public'
import type { Tag } from './match'

/** 승인된 태그 목록을 DB에서 읽는다 (실패하면 오류를 던져서 캐시에 남지 않게 한다) */
const loadApprovedTags = unstable_cache(
  async (): Promise<Tag[]> => {
    const supabase = createPublicClient()
    const { data, error } = await supabase
      .from('tags')
      .select('id, canonical_name, category, synonyms, status')
      .eq('status', 'approved')
      .order('canonical_name')

    if (error) throw new Error(`${error.message} (${error.code})`)
    return data ?? []
  },
  ['all-tags'],
  { revalidate: 300 } // 캐시 저장 시간 5분으로 설정
)

export async function fetchAllTags(): Promise<Tag[]> {
  try {
    return await loadApprovedTags()
  } catch (err) {
    console.error('태그 목록 조회 실패:', err)
    return []
  }
}

export async function fetchPostTagIds(postId: string): Promise<string[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('post_tags')
    .select('tag_id')
    .eq('post_id', postId)

  if (error) {
    console.error('게시물 태그 조회 실패:', error.message, error.code, error.details)
    return []
  }
  return (data ?? []).map((r) => r.tag_id)
}