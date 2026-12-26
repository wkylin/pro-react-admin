import type { Meta, StoryObj } from '@storybook/react'
import PageLoading from './index'

const meta = {
  title: 'Components/Stateless/PageLoading',
  component: PageLoading,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <div style={{ height: 360, background: 'var(--wui-bg-surface)' }}>
        <Story />
      </div>
    ),
  ],
  args: {},
} satisfies Meta<typeof PageLoading>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const FullPage: Story = {
  args: { fullPage: true },
}
