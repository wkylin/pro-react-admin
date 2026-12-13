export const stages = ['discovery', 'proposal', 'negotiation', 'won', 'lost'] as const
export const methods = ['call', 'email', 'meeting', 'note'] as const
export type Stage = (typeof stages)[number]

export interface CustomerDraft {
  company: string
  contact: string
  email: string
}

export interface Customer extends CustomerDraft {
  id: string
  status: 'lead' | 'customer'
  owner: string
  ownerName: string
  nextFollowUpOn?: string
}

export interface FollowUpDraft {
  customerId: string
  kind: (typeof methods)[number]
  content: string
  nextFollowUpOn?: string
}

export interface FollowUp extends FollowUpDraft {
  id: string
  createdAt: string
}

export interface OpportunityDraft {
  customerId: string
  title: string
  amount: string
  expectedCloseOn: string
}

export interface Opportunity extends Omit<OpportunityDraft, 'amount'> {
  id: string
  customerName: string
  amountCents: number
  stage: Stage
  lostReason?: string
}

export interface Page<T> {
  items: T[]
  total: number
}

export interface Pipeline extends Page<Opportunity> {
  summary: { openCount: number; openAmountCents: number; wonAmountCents: number }
}

export const nextStage = { discovery: 'proposal', proposal: 'negotiation', negotiation: 'won' } as const
