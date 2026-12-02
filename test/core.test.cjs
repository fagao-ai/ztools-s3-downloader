'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const {
  S3Downloader,
  normalizeObjectKey,
  filenameFromKey,
  sanitizeFilename,
  friendlyError
} = require('../lib/opendal-service')

test('normalizeObjectKey combines prefix and relative key', () => {
  assert.equal(normalizeObjectKey('exports', '2026/report.zip'), 'exports/2026/report.zip')
  assert.equal(normalizeObjectKey('/exports/', '/2026/report.zip'), 'exports/2026/report.zip')
  assert.equal(normalizeObjectKey('exports', 'exports/2026/report.zip'), 'exports/2026/report.zip')
  assert.equal(normalizeObjectKey('', 'report.zip'), 'report.zip')
  assert.throws(() => normalizeObjectKey('', ''), /请填写 object key/)
  assert.throws(() => normalizeObjectKey('', 'directory/'), /不能以 \/ 结尾/)
})

test('filenameFromKey sanitizes unsafe file names', () => {
  assert.equal(filenameFromKey('folder/hello world.txt'), 'hello world.txt')
  assert.equal(filenameFromKey('folder/a:b?.txt'), 'a_b_.txt')
  assert.equal(sanitizeFilename('..'), 'download.bin')
  assert.equal(sanitizeFilename('CON'), '_CON')
})

test('friendlyError maps common storage failures', () => {
  assert.match(friendlyError(new Error('NotFound')).message, /对象不存在/)
  assert.match(friendlyError(new Error('PermissionDenied')).message, /没有权限/)
  assert.match(friendlyError(new Error('ECONNREFUSED')).message, /无法连接 Endpoint/)
})

const endpoint = process.env.S3_TEST_ENDPOINT
const accessKeyId = process.env.S3_TEST_ACCESS_KEY
const secretAccessKey = process.env.S3_TEST_SECRET_KEY
const bucketName = process.env.S3_TEST_BUCKET || 'demo'
const objectKey = process.env.S3_TEST_KEY || 'folder/hello world.txt'

test(
  'downloads a real S3 object through OpenDAL',
  { skip: !endpoint || !accessKeyId || !secretAccessKey },
  async (t) => {
    const workingDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ztools-s3-download-'))
    t.after(() => fs.rmSync(workingDir, { recursive: true, force: true }))

    const downloader = new S3Downloader()
    const credential = {
      id: 'test-credential',
      name: 'integration',
      endpoint,
      region: process.env.S3_TEST_REGION || 'us-east-1',
      accessKeyId,
      secretAccessKey,
      sessionToken: '',
      anonymous: false,
      forcePathStyle: true
    }
    const bucket = { id: 'test-bucket', name: 'integration bucket', bucket: bucketName, prefix: '' }

    const checked = await downloader.testConnection(credential, bucket)
    assert.equal(checked.ok, true)

    const phases = []
    const first = await downloader.download(
      { credential, bucket, key: objectKey, downloadDir: workingDir },
      (progress) => phases.push(progress.phase)
    )

    assert.equal(first.ok, true)
    assert.ok(first.bytes > 0)
    assert.ok(fs.existsSync(first.path))
    assert.ok(fs.statSync(first.path).size > 0)
    assert.ok(phases.includes('stat'))
    assert.ok(phases.includes('download'))
    assert.ok(phases.includes('done'))

    const second = await downloader.download({
      credential,
      bucket,
      key: objectKey,
      downloadDir: workingDir
    })
    assert.notEqual(second.path, first.path)
    assert.match(path.basename(second.path), /\(1\)/)

    await assert.rejects(
      downloader.download({
        credential,
        bucket,
        key: 'missing/definitely-not-here.bin',
        downloadDir: workingDir
      }),
      /对象不存在/
    )
  }
)
