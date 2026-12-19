import type { Meta, StoryObj } from '@storybook/react'
import Component from './index'

const demoItems = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta']

const meta = {
  title: 'Components/Stateless/FixCarouse',
  component: Component,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <div style={{ position: 'relative', minHeight: 360, padding: 24, overflow: 'hidden' }}>
        <Story />
      </div>
    ),
  ],
  args: {
    items: demoItems,
    itemsPerPage: 3,
    renderItem: (item) => (
      <div
        style={{
          minHeight: 88,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          border: '1px solid var(--wui-border, #e5e7eb)',
          borderRadius: 8,
          background: 'var(--wui-bg-surface, #fff)',
          color: 'var(--wui-text-primary, #171717)',
          fontWeight: 600,
        }}
      >
        {String(item)}
      </div>
    ),
  },
} satisfies Meta<typeof Component>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
