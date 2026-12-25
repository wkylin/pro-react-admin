'use strict'

const fs = require('node:fs')
const path = require('node:path')

const knowledgeDir = path.join(__dirname, 'knowledge')

function readJson(name) {
  return JSON.parse(fs.readFileSync(path.join(knowledgeDir, name), 'utf8'))
}

function loadAssistantKnowledge() {
  const foundation = readJson('foundation.json')
  return {
    sections: foundation.sections,
    commands: readJson('commands.json').commands,
    boundaries: readJson('boundaries.json'),
    reading: readJson('reading.json'),
  }
}

module.exports = { loadAssistantKnowledge }
