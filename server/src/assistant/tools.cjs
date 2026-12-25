'use strict'

const { retrieveFoundation } = require('./retrieve.cjs')

const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'lookup_foundation',
      description: 'Look up a foundation handbook section by question or section id.',
      parameters: {
        type: 'object',
        properties: { query: { type: 'string' }, sectionId: { type: 'string' } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_projects',
      description: 'List registered projects, output directories and remote ports.',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'explain_command',
      description: 'Explain a repository command.',
      parameters: {
        type: 'object',
        properties: { command: { type: 'string' } },
        required: ['command'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'locate_extension_point',
      description: 'Locate where to add a module, route policy, permission or API.',
      parameters: {
        type: 'object',
        properties: { goal: { type: 'string' } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_quality_checks',
      description: 'List quality checks for a change type.',
      parameters: {
        type: 'object',
        properties: { changeType: { type: 'string' } },
      },
    },
  },
]

function runAssistantTool(name, args, knowledge, context) {
  if (name === 'lookup_foundation') {
    if (args?.sectionId) {
      const section = knowledge.sections.find((item) => item.id === args.sectionId)
      return section ?? { error: 'unknown_section' }
    }
    return retrieveFoundation(args?.query ?? '', knowledge, context)
  }
  if (name === 'list_projects') return knowledge.reading.projects
  if (name === 'explain_command') {
    const command = String(args?.command ?? '')
    const known = knowledge.commands.find((item) => item.command === command || command.includes(item.command))
    const section = knowledge.sections.find((item) => item.commands?.includes(command))
    return {
      command,
      known: Boolean(known || section),
      sectionId: section?.id,
      needsApi: /admin-api|enterprise|admin dev/.test(command),
    }
  }
  if (name === 'locate_extension_point') {
    return {
      projectId: context.projectId,
      route: context.route,
      files: [
        'features/<domain>/module.ts',
        'features/<domain>/routes.tsx',
        'apps/<project>/src/modules.ts',
        context.projectId === 'admin' ? 'config/route-policy.enterprise.json' : 'config/route-policy.json',
      ],
      goal: args?.goal ?? '',
    }
  }
  if (name === 'list_quality_checks') {
    const section = knowledge.sections.find((item) => item.id === 'quality-checks')
    return { changeType: args?.changeType ?? '', commands: section?.commands ?? [] }
  }
  return { error: 'unknown_tool' }
}

module.exports = { TOOLS, runAssistantTool }
