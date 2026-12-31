import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const expected = {
  brown_test: 'hsk1134_brown',
  cony: 'hsk1137_cony',
  james: 'hsk1138_james',
  'mha_all-might_u1651e-al': 'sk1651_al',
  'mha_all-might_u1651h-al': 'hsk1651_al',
  'mha_all-might_u1651u-al': 'usk1651_al',
  'mha_all-might_u1652e-al': 'hsk1651_al',
  'mha_deku_u1649e-mi': 'sk1649_mi',
  'mha_deku_u1649h-mi': 'hsk1649_mi',
  'mha_deku_u1649u-mi': 'usk1649_mi',
  'mha_deku_u1650e-mi': 'hsk1649_mi',
  'mha_ochaco_u1658e-ur': 'sk1658_ur',
  'mha_ochaco_u1658h-ur': 'hsk1658_ur',
  'mha_ochaco_u1658u-ur': 'usk1658_ur',
  'mha_ochaco_u1659e-ur': 'hsk1658_ur',
  'mha_todoroki_u1655h-to': 'hsk1655_to',
  'mha_todoroki_u1655u-to': 'usk1655_to',
  'mha_shigaraki_u1657h-sh': 'hsk1657_sh',
  'mha_shigaraki_u1657u-sh': 'usk1657_sh',
}

const sourceBackedButGated = new Set([
  'mha_shigaraki_u1657h-sh',
  'mha_shigaraki_u1657u-sh',
])

for (const [id, sourceCode] of Object.entries(expected)) {
  const cls = JSON.parse(await readFile('data/game/classes/' + id + '.json', 'utf8'))
  assert.equal(cls.skillEnabled, false, id + ': unsupported source skill must remain gated')
  assert.equal(cls.skill?.source?.code, sourceCode, id + ': original source skill metadata must be retained')
  if (sourceBackedButGated.has(id)) {
    assert.deepEqual(
      cls.skill.effects.map(effect => effect.type),
      ['attackDown', 'speedDown', 'damage'],
      id + ': preserve documented source effects as metadata while the skill is disabled',
    )
  } else {
    assert.deepEqual(cls.skill.effects, [], id + ': unsupported skill must not gain fabricated effects')
  }
  assert.deepEqual(cls.normalSupport.effects, [], id + ': no invented second support action')
  assert.deepEqual(cls.abilities, [], id + ': no unverified passive abilities')
}
console.log('✓ Unsupported Rangers retain original source skill metadata without fabricated effects')
console.log('✓ Skills with unsupported engine mechanics remain gated while characters stay playable')
