import { createClient } from '@/lib/supabase/server'
import { fetchPosts } from './query'
import { fetchMonthlyWinCount } from './ranking'

export type ProfileStats = {
  displayName: string
  publishedCount: number
  monthlyWins: number
  topJournals: [string, number][]
}

export async function fetchProfileStats(authorId: string): Promise<ProfileStats | null> {
  const supabase = await createClient()

  // 이름, 글 목록, 다독왕 횟수를 동시에 가져온다
  const [{ data: profile, error }, { posts: published, total }, monthlyWins] = await Promise.all([
    supabase.from('profiles').select('display_name').eq('id', authorId).single(),
    fetchPosts({ authorId, sort: 'recent', perPage: 200 }),
    fetchMonthlyWinCount(authorId),
  ])

  if (error || !profile) {
    console.error('프로필 조회 실패:', error?.message, error?.code, error?.details)
    return null
  }

  const journalCounts = new Map<string, number>()
  for (const p of published) {
    if (!p.journal) continue
    journalCounts.set(p.journal, (journalCounts.get(p.journal) ?? 0) + 1)
  }
  const topJournals = [...journalCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)

  return {
    displayName: profile.display_name,
    publishedCount: total,
    monthlyWins,
    topJournals,
  }
}