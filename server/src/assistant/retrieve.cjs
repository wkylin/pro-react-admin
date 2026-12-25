'use strict'

const SECTION_ORDER = [
  'choose-entry',
  'tech-stack',
  'architecture-map',
  'quick-start',
  'start-projects',
  'multi-build',
  'pluggable-config',
  'scaffold-project',
  'deploy',
  'quality-checks',
  'boundaries',
  'further-reading',
]

const BOUNDARY_PATTERN =
  /oidc|sso|插件|plugin|页面模板|page template|mock 销售|mock sales|真实登录|real login|部署边界|尚未实现|not implemented/i

function normalize(question) {
  return String(question ?? '')
    .trim()
    .replace(/[A-Z]/g, (letter) => letter.toLowerCase())
}

function includesTerm(haystack, term) {
  const needle = normalize(term)
  return Boolean(needle) && haystack.includes(needle)
}

function questionTokens(question) {
  const latin = question.match(/[a-z0-9][a-z0-9_.:@/-]{2,}/g) ?? []
  const runs = question.match(/[\u4e00-\u9fff]{2,}/g) ?? []
  const cjk = []
  for (const run of runs) {
    if (run.length <= 4) cjk.push(run)
    else for (let index = 0; index < run.length - 1; index += 1) cjk.push(run.slice(index, index + 2))
  }
  return [...new Set([...latin, ...cjk])]
}

function handbookText(section) {
  return normalize(
    [section.title, section.titleEn, section.summary, ...(section.commands ?? []), ...(section.paths ?? []), ...(section.docs ?? [])]
      .filter(Boolean)
      .join(' ')
  )
}

function scoreSection(section, question, context) {
  let score = 0
  if (includesTerm(question, section.id) || includesTerm(question, section.title) || includesTerm(question, section.titleEn))
    score += 100
  for (const alias of section.aliases ?? []) if (includesTerm(question, alias)) score += 40
  for (const command of section.commands ?? []) if (includesTerm(question, command)) score += 12
  for (const item of section.paths ?? []) if (includesTerm(question, item)) score += 12
  for (const keyword of section.keywords ?? []) if (includesTerm(question, keyword)) score += 8
  const haystack = handbookText(section)
  let overlap = 0
  for (const token of questionTokens(question)) {
    if (!haystack.includes(token)) continue
    overlap += /[a-z0-9]/.test(token) || token.length >= 3 ? 8 : 4
  }
  score += Math.min(overlap, 32)
  if (context.route?.startsWith('/administration')) {
    if (section.id === 'pluggable-config' || section.id === 'start-projects') score += 10
  }
  if (context.authMode === 'mock' && (section.id === 'boundaries' || section.id === 'pluggable-config')) score += 10
  return score
}

function retrieveFoundation(question, knowledge, context = {}) {
  const normalized = normalize(question)
  const ranked = knowledge.sections
    .map((section) => ({ section, score: scoreSection(section, normalized, context) }))
    .sort((left, right) => right.score - left.score || SECTION_ORDER.indexOf(left.section.id) - SECTION_ORDER.indexOf(right.section.id))
  const scored = ranked.filter((entry) => entry.score >= 16)

  const selected = scored.slice(0, 4).map((entry) => entry.section)
  if (BOUNDARY_PATTERN.test(question) && !selected.some((section) => section.id === 'boundaries')) {
    const boundaries = knowledge.sections.find((section) => section.id === 'boundaries')
    if (boundaries) {
      if (selected.length === 4) selected.pop()
      selected.push(boundaries)
    }
  }
  if (!selected.length) {
    const fallback = ranked.filter((entry) => entry.score >= 8).slice(0, 2).map((entry) => entry.section)
    if (fallback.length) return { covered: true, sections: fallback }
    const reading = knowledge.sections.find((section) => section.id === 'further-reading')
    return { covered: false, sections: reading ? [reading] : [] }
  }
  return { covered: true, sections: selected }
}

module.exports = { retrieveFoundation, SECTION_ORDER }
