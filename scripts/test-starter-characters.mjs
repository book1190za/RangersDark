import assert from 'node:assert/strict'
import { readFile, access, rm } from 'node:fs/promises'
import { build } from 'esbuild'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const output = path.resolve('node_modules/.tmp-starter-characters.mjs')
try {
  await build({ entryPoints: ['src/play/starterCharacters.ts'], bundle: true, format: 'esm', platform: 'node', outfile: output, logLevel: 'silent' })
  const { STARTER_CHARACTER_IDS, starterCharactersToGrant } = await import(pathToFileURL(output).href + '?v=' + Date.now())
  assert.deepEqual(STARTER_CHARACTER_IDS, ['brown', 'cony', 'james'])
  assert.deepEqual(starterCharactersToGrant(['james', 'regular_hero_duncan', 'brown', 'cony']), ['brown', 'cony', 'james'], 'starter grant is fixed and independent of catalog order')
  assert.deepEqual(starterCharactersToGrant(['brown', 'cony']), [], 'do not grant an incomplete trio')
  assert.deepEqual(starterCharactersToGrant(['brown', 'cony', 'james'], ['cony']), ['brown', 'james'], 'already-owned starters are not duplicated')
  assert.deepEqual(starterCharactersToGrant(['brown', 'cony', 'james'], ['brown', 'cony', 'james', 'regular_hero_duncan']), [], 'repeat visits preserve existing ownership')

  const expected = [
    { id: 'brown', classFile: 'brown_test.json', asset: 'u1134h-brown', rawType: 'BUFF' },
    { id: 'cony', classFile: 'cony.json', asset: 'u1137h-cony', rawType: 'BUFF' },
    { id: 'james', classFile: 'james.json', asset: 'u1138h-james', rawType: 'CLEAN_UNBEAT' },
  ]
  for (const row of expected) {
    const character = JSON.parse(await readFile('data/game/characters/' + row.id + '.json', 'utf8'))
    const gameplayClass = JSON.parse(await readFile('data/game/classes/' + row.classFile, 'utf8'))
    const ranger = JSON.parse(await readFile('public/rangers/' + row.asset + '/ranger.json', 'utf8'))
    assert.equal(character.id, row.id, row.id + ' character identity')
    assert.equal(gameplayClass.characterId, row.id, row.id + ' class identity')
    assert.equal(gameplayClass.assetVariantId, row.asset, row.id + ' sprite mapping')
    assert.equal(ranger.id, row.asset, row.id + ' Ranger asset identity')
    assert.equal(ranger.approved, true, row.id + ' must be approved for player roster')
    assert.ok(gameplayClass.normalAttack && gameplayClass.skill, row.id + ' must have normal attack and source skill record')
    assert.ok(gameplayClass.skill.source?.code, row.id + ' must retain the exact original source skill code')
    assert.ok(gameplayClass.skill.source?.description?.en, row.id + ' must retain the original English skill description')
    assert.equal(gameplayClass.skill.source?.raw?.skillCode, gameplayClass.skill.source.code, row.id + ' raw source skill code must match')
    assert.equal(gameplayClass.skill.source?.raw?.skillType, row.rawType, row.id + ' raw source skill type must be preserved')
    assert.equal(gameplayClass.skillEnabled, false, row.id + ' unsupported original mechanics must stay disabled, not be replaced with invented effects')
    assert.deepEqual(gameplayClass.skill.effects, [], row.id + ' must not use invented substitute effects')
    assert.deepEqual(gameplayClass.normalSupport.effects, [], row.id + ' must not receive an invented second support skill')
    assert.deepEqual(gameplayClass.abilities, [], row.id + ' must not receive unverified passive abilities')
    for (const file of ['body.sam', 'body.plist', 'body.png', 'thumb.png']) {
      await access('public/rangers/' + row.asset + '/' + file)
    }
  }
  console.log('✓ Brown, Cony and James retain original source skill records; unsupported effects are safely disabled and sprite assets are complete')
  console.log('✓ Starter grant is fixed, waits for all three, and preserves previously owned characters')
} finally {
  await rm(output, { force: true })
}
