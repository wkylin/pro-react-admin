export const stages = ['discovery', 'proposal', 'negotiation', 'won', 'lost'] as const
export const methods = ['call', 'email', 'meeting', 'note'] as const
export type Stage = (typeof stages)[number]

export interface CustomerDraft {
  company: string
  contact: string
  email: string
  phone?: string
}

export interface Customer extends CustomerDraft {
  id: string
  status: 'lead' | 'customer'
  owner: string
  ownerName: string
  nextFollowUpOn?: string
}

export const relationKinds = ['partner', 'subsidiary', 'referral', 'other'] as const
export type RelationKind = (typeof relationKinds)[number]

export interface Contact {
  id: string
  customerId: string
  name: string
  email: string
  phone: string
  title: string
  primaryContact: boolean
  createdAt: string
}

export interface ContactDraft {
  name: string
  email: string
  phone?: string
  title?: string
}

export interface FollowUpTask {
  id: string
  customerId: string
  title: string
  dueOn: string | null
  status: 'open' | 'done'
  ownerId: string
  createdAt: string
}

export interface TaskDraft {
  title: string
  dueOn?: string
}

export interface CustomerRelation {
  id: string
  relatedCustomerId: string
  relatedCompany: string
  kind: RelationKind
  createdAt: string
}

export interface RelationDraft {
  relatedCustomerId: string
  kind: RelationKind
}

export interface CustomerExportRow {
  id: string
  company: string
  contact: string
  email: string
  phone: string
  status: string
  owner: string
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
