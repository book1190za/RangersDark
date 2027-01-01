import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { IMPLEMENTED_EFFECT_TYPES } from './gameplay-schema.mjs'

const expected = {
  brown_test: { code: 'hsk1134_brown', effects: ['heal','speedUp','damageReduction'] },
  cony: { code: 'hsk1137_cony', effects: ['skillEvadeUp','evadeUp','speedUp'] },
  james: { code: 'hsk1138_james', effects: ['breakInvincible','stun'] },
}

for (const [id, spec] of Object.entries(expected)) {
  const cls = JSON.parse(await readFile('data/game/classes/' + id + '.json', 'utf8'))
  assert.equal(cls.skillEnabled, true, id + ': starter signature skill must be enabled')
  assert.equal(cls.skill?.source?.code, spec.code, id + ': original source skill code must be retained')
  assert.ok(cls.skill.source?.description?.en, id + ': original source description must be retained')
  assert.deepEqual(cls.skill.effects.map(effect => effect.type), spec.effects, id + ': source mechanics must be mapped to supported Gameplay V1 effects')
  for (const effect of cls.skill.effects) {
    assert.ok(IMPLEMENTED_EFFECT_TYPES.includes(effect.type), id + ': effect is not implemented: ' + effect.type)
  }
  assert.deepEqual(cls.normalSupport.effects, [], id + ': do not invent an extra support action')
  assert.deepEqual(cls.abilities, [], id + ': do not invent unverified passive abilities')
}
console.log('✓ Brown, Cony and James all have enabled, tested signature skills using supported battle effects.')
