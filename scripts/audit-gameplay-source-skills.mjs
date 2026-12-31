// Audits every playable Gameplay class against the complete LINE Rangers source catalog.
// This is deliberately read-only: missing source records are reported, never replaced with invented skills.
import fs from 'node:fs/promises'
import path from 'node:path'

const root = process.cwd()
const catalog = JSON.parse(await fs.readFile(path.join(root, 'public/ranger-catalog/index.json'), 'utf8'))
const classRoot = path.join(root, 'data/game/classes')
const files = (await fs.readdir(classRoot)).filter(file => file.endsWith('.json')).sort()
const byUnitId = new Map((catalog.entries || []).map(entry => [String(entry.id), entry]))
const NON_PLAYER_CLASS_IDS = new Set(['baal', 'bomby', 'della', 'jane', 'nut', 'paul', 'thor'])
const report = []
for (const file of files) {
  const cls = JSON.parse(await fs.readFile(path.join(classRoot, file), 'utf8'))
  const source = byUnitId.get(String(cls.assetVariantId))
  const sourceSkills = (source?.skills || []).filter(skill => skill?.code)
  const currentCode = cls.skill?.source?.code ? String(cls.skill.source.code) : null
  const matched = currentCode ? sourceSkills.find(skill => String(skill.code) === currentCode) : null
  report.push({
    classId: cls.id,
    playerRosterEligible: !NON_PLAYER_CLASS_IDS.has(cls.id) && !NON_PLAYER_CLASS_IDS.has(cls.characterId),
    characterId: cls.characterId,
    assetVariantId: cls.assetVariantId,
    sourceUnitFound: Boolean(source),
    sourceUnitName: source?.name?.en || null,
    sourceSkillCodes: sourceSkills.map(skill => String(skill.code)),
    sourceSkillDetails: sourceSkills.map(skill => ({ code: String(skill.code), name: skill.name, description: skill.description, cooldownSec: skill.cooldownSec, probability: skill.probability, range: skill.range, raw: skill.source ?? null })),
    currentSkillCode: currentCode,
    currentSkillName: cls.skill?.name || null,
    sourceSkillVerified: Boolean(matched),
    skillEnabled: cls.skillEnabled !== false,
    reason: !source ? 'source-unit-not-found' : !sourceSkills.length ? 'source-has-no-skill-record' : !currentCode ? 'gameplay-skill-has-no-source-code' : !matched ? 'source-skill-code-mismatch' : 'verified',
  })
}
const summary = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  source: catalog.source || 'LINE Rangers reference catalog',
  totalClasses: report.length,
  playerRosterClasses: report.filter(row => row.playerRosterEligible).length,
  playerSourceVerified: report.filter(row => row.playerRosterEligible && row.sourceSkillVerified).length,
  playerSourceVerifiedEnabled: report.filter(row => row.playerRosterEligible && row.sourceSkillVerified && row.skillEnabled).length,
  playerSourceVerifiedDisabled: report.filter(row => row.playerRosterEligible && row.sourceSkillVerified && !row.skillEnabled).length,
  excludedNonPlayers: report.filter(row => !row.playerRosterEligible).length,
  unverifiedPlayerClasses: report.filter(row => row.playerRosterEligible && !row.sourceSkillVerified).length,
  policy: 'Audit only. Never invent or auto-substitute a skill. Unverified classes require manual source review before launch.',
  entries: report,
}
const out = path.join(root, 'public/ranger-catalog/gameplay-skill-audit.json')
await fs.writeFile(out, JSON.stringify(summary, null, 2) + '\n', 'utf8')
console.log('Player roster source audit: ' + summary.playerSourceVerified + '/' + summary.playerRosterClasses + ' have a matching original skill code; ' + summary.playerSourceVerifiedEnabled + ' enabled, ' + summary.playerSourceVerifiedDisabled + ' safely disabled pending unsupported effects; ' + summary.excludedNonPlayers + ' monster/mascot classes excluded.')
for (const row of report.filter(row => ['brown_test', 'cony', 'james'].includes(row.classId))) {
  console.log('STARTER SOURCE DETAIL ' + row.classId + ': ' + JSON.stringify(row.sourceSkillDetails))
}
for (const row of report.filter(row => row.playerRosterEligible && row.sourceSkillVerified && !row.skillEnabled)) {
  const details = row.sourceSkillDetails.map(skill => ({
    code: skill.code,
    name: skill.name,
    description: skill.description,
    raw: skill.raw ? {
      skillType: skill.raw.skillType,
      targetType: skill.raw.targetType,
      targetCondition: skill.raw.skillTargetConditionType,
      factorType: skill.raw.factorType,
      factorApplyType: skill.raw.factorApplyType,
      factor: skill.raw.factor,
      subFactorType: skill.raw.subFactorType,
      subFactorApplyType: skill.raw.subFactorApplyType,
      subFactor: skill.raw.subFactor,
      buffFactorType: skill.raw.buffFactorType,
      subSkills: (skill.raw.subSkills || []).map(sub => ({
        skillCode: sub.skillCode, skillType: sub.skillType, targetType: sub.targetType,
        targetCondition: sub.skillTargetConditionType, factorType: sub.factorType,
        factorApplyType: sub.factorApplyType, factor: sub.factor,
        subFactorType: sub.subFactorType, subFactorApplyType: sub.subFactorApplyType,
        subFactor: sub.subFactor, buffFactorType: sub.buffFactorType,
      })),
    } : null,
  }))
  console.log('DISABLED SOURCE SKILL ' + row.classId + ' [' + row.assetVariantId + ']: ' + JSON.stringify(details))
}
for (const row of report.filter(row => row.playerRosterEligible && !row.sourceSkillVerified)) {
  console.log('UNVERIFIED ' + row.classId + ' [' + row.assetVariantId + '] ' + row.reason + ' | source skills: ' + JSON.stringify(row.sourceSkillDetails))
}
console.log('No skills were invented, replaced, or modified by this audit.')
