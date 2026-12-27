import {
  completeTestTask,
  createRequirement,
  createTestTask,
  getRequirement,
  getTestTask,
  listRequirements,
  parseWorkflowEvent,
  setRequirementStatus,
  subscribeWorkflow,
} from './workflow-demo'

test('a requirement and its test task share browser data without sharing page stores', () => {
  localStorage.clear()
  const listener = jest.fn()
  const unsubscribe = subscribeWorkflow(listener)
  const requirement = createRequirement({ title: '  Improve login  ', description: 'Mobile layout', priority: 'high' })
  expect(requirement.title).toBe('Improve login')
  expect(listRequirements().some((row) => row.id === requirement.id)).toBe(true)
  const task = createTestTask({ requirementId: requirement.id, title: 'Verify mobile layout' })
  expect(getRequirement(requirement.id)?.status).toBe('in_test')
  completeTestTask(task.id, 'passed', 'Checked')
  expect(getTestTask(task.id)?.notes).toBe('Checked')
  expect(getRequirement(requirement.id)?.status).toBe('passed')
  expect(listener).toHaveBeenCalledTimes(3)
  unsubscribe()
  createRequirement({ title: 'Another', description: '', priority: 'low' })
  expect(listener).toHaveBeenCalledTimes(3)
  localStorage.clear()
})

test('a new pending test cannot hide a failed result or be bypassed by a manual status update', () => {
  localStorage.clear()
  const requirement = createRequirement({ title: 'Retest', description: '', priority: 'medium' })
  const first = createTestTask({ requirementId: requirement.id, title: 'First test' })
  completeTestTask(first.id, 'failed', 'Needs work')
  const second = createTestTask({ requirementId: requirement.id, title: 'Retest' })
  expect(getRequirement(requirement.id)?.status).toBe('failed')
  expect(() => setRequirementStatus(requirement.id, 'ready')).toThrow('requirement_has_tests')
  expect(() => setRequirementStatus(requirement.id, 'passed')).toThrow('invalid_status')
  completeTestTask(first.id, 'passed', 'Fixed')
  expect(getRequirement(requirement.id)?.status).toBe('in_test')
  completeTestTask(second.id, 'passed', 'Verified')
  expect(getRequirement(requirement.id)?.status).toBe('passed')
  localStorage.clear()
})

test('accepts only versioned workflow events with the expected sender and identifiers', () => {
  const event = {
    version: 1,
    id: 'event-1',
    type: 'test.completed',
    from: 'projectB',
    requirementId: 'req-1',
    testId: 'test-1',
    at: 1,
  }
  expect(parseWorkflowEvent(event)).toEqual(event)
  expect(parseWorkflowEvent({ ...event, from: 'projectA' })).toBeUndefined()
  expect(parseWorkflowEvent({ ...event, version: 2 })).toBeUndefined()
  expect(parseWorkflowEvent({ ...event, testId: '' })).toBeUndefined()
  expect(parseWorkflowEvent({ ...event, sensitiveData: 'unexpected' })).toBeUndefined()
})

test('rejects invalid or unknown records without silently creating tasks', () => {
  expect(() => createRequirement({ title: ' ', description: '', priority: 'low' })).toThrow('invalid_requirement')
  expect(() => createTestTask({ requirementId: 'missing', title: 'Unknown requirement' })).toThrow(
    'requirement_not_found'
  )
  expect(() => completeTestTask('missing', 'passed', '')).toThrow('test_task_not_found')
})
