import { describe, it, expect, vi, beforeEach } from 'vitest'

const aggregateMock = vi.fn()
const createMock = vi.fn()

vi.mock('@/lib/db', () => ({
  prisma: {
    aiUsageLog: {
      aggregate: (...args: unknown[]) => aggregateMock(...args),
      create: (...args: unknown[]) => createMock(...args),
    },
  },
}))

import { AI_CREDIT_COSTS, getAccountAiCredits } from './ai-credits'

describe('ai-credits', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('defines positive credit costs per AI feature', () => {
    expect(AI_CREDIT_COSTS.chatbot).toBe(1)
    expect(AI_CREDIT_COSTS.autofill).toBe(2)
    expect(AI_CREDIT_COSTS.photo_classify).toBe(2)
    expect(AI_CREDIT_COSTS.website_ai).toBe(5)
  })

  it('computes used and remaining credits against monthly limit', async () => {
    aggregateMock.mockResolvedValueOnce({ _sum: { credits: 42 } })
    const summary = await getAccountAiCredits('user_1', 100, new Date('2026-11-30T10:00:00Z'))
    expect(summary).toEqual({ used: 42, limit: 100, remaining: 58 })
  })

  it('returns null remaining when monthly limit is unlimited (-1)', async () => {
    aggregateMock.mockResolvedValueOnce({ _sum: { credits: 250 } })
    const summary = await getAccountAiCredits('user_1', -1, new Date('2026-11-30T10:00:00Z'))
    expect(summary).toEqual({ used: 250, limit: -1, remaining: null })
  })
})
