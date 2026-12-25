import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  SECTION_IDS,
  buildAssistantKnowledge,
  checkAssistantKnowledge,
  writeAssistantKnowledge,
} from './generate-assistant-knowledge.mjs'

test('assistant knowledge pack contains the 12 foundation sections', () => {
  const pack = buildAssistantKnowledge()
  assert.deepEqual(
    pack.foundation.sections.map((section) => section.id),
    SECTION_IDS
  )
  for (const section of pack.foundation.sections) {
    assert.equal(typeof section.title, 'string')
    assert.ok(section.summary.length > 20)
    assert.ok(Array.isArray(section.aliases))
  }
  const startProjects = pack.foundation.sections.find((section) => section.id === 'start-projects')
  assert.match(startProjects.summary, /6008/)
  assert.match(startProjects.summary, /只预览前端/)
})

test('assistant knowledge check fails when a section file is missing', () => {
  const directory = mkdtempSync(join(tmpdir(), 'assistant-knowledge-'))
  try {
    writeAssistantKnowledge(directory)
    const issues = checkAssistantKnowledge(directory)
    assert.deepEqual(issues, [])
    rmSync(join(directory, 'foundation.json'))
    assert.ok(checkAssistantKnowledge(directory).some((issue) => issue.includes('foundation.json')))
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('generated commands only include repository scripts or documented filters', () => {
  const pack = buildAssistantKnowledge()
  const scripts = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).scripts
  for (const item of pack.commands.commands) {
    const script = /^pnpm run ([a-zA-Z0-9:_-]+)/.exec(item.command)?.[1]
    if (script) assert.ok(script in scripts, item.command)
  }
})
