'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { JSDOM } = require('jsdom')

const root = path.join(__dirname, '..')
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
const appCode = fs.readFileSync(path.join(root, 'app.js'), 'utf8')

function tick(ms = 0) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

test('add profiles, select them and download an object key', async (t) => {
  const dom = new JSDOM(html, {
    runScripts: 'outside-only',
    url: 'http://localhost/',
    pretendToBeVisual: true
  })
  t.after(() => dom.window.close())

  const { window } = dom
  const doc = window.document
  const storage = new Map()
  let openedFolder = ''
  let copiedPath = ''
  let downloadOptions = null

  window.HTMLElement.prototype.scrollIntoView = function () {}
  window.confirm = () => true
  window.ztools = {
    dbStorage: {
      getItem: (key) => storage.get(key) || null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: (key) => storage.delete(key)
    },
    getPath: (name) => (name === 'downloads' ? '/Users/demo/Downloads' : ''),
    showOpenDialog: () => ['/Users/demo/Custom Downloads'],
    shellShowItemInFolder: (value) => {
      openedFolder = value
    },
    copyText: (value) => {
      copiedPath = value
      return true
    },
    onPluginEnter: () => undefined,
    onPluginOut: () => undefined
  }
  window.s3Downloader = {
    runtime: () => ({
      available: true,
      version: '0.49.13',
      platform: 'darwin',
      arch: 'arm64',
      node: '24.15.0',
      electron: '41.4.0',
      napi: '10'
    }),
    download: async (options, onProgress) => {
      downloadOptions = options
      onProgress({ phase: 'stat', loaded: 0, total: 10, percent: 0 })
      onProgress({ phase: 'download', loaded: 5, total: 10, percent: 50, bytesPerSecond: 1024 })
      onProgress({ phase: 'done', loaded: 10, total: 10, percent: 100 })
      return {
        ok: true,
        path: '/Users/demo/Downloads/report.zip',
        key: options.key,
        filename: 'report.zip',
        bytes: 10
      }
    },
    cancel: () => true,
    testConnection: async () => ({ ok: true, mode: 'list' })
  }

  await new Promise((resolve) => {
    if (doc.readyState !== 'loading') resolve()
    else doc.addEventListener('DOMContentLoaded', resolve, { once: true })
  })
  window.eval(appCode)
  await tick(10)

  assert.equal(doc.getElementById('runtime-summary').textContent, 'S3 / S3 兼容存储下载器')
  assert.equal(doc.getElementById('setup-warning').classList.contains('hidden'), false)
  assert.equal(doc.getElementById('download-btn').disabled, true)

  doc.getElementById('add-credential-btn').click()
  doc.getElementById('credential-name').value = '本地 MinIO'
  doc.getElementById('credential-endpoint').value = 'http://127.0.0.1:9000'
  doc.getElementById('credential-region').value = 'us-east-1'
  doc.getElementById('credential-access-key').value = 'minioadmin'
  doc.getElementById('credential-secret-key').value = 'minioadmin'
  doc.getElementById('credential-form').dispatchEvent(
    new window.Event('submit', { bubbles: true, cancelable: true })
  )
  await tick(0)

  assert.equal(doc.getElementById('credential-select').options.length, 1)
  assert.equal(doc.getElementById('credential-select').value !== '', true)

  doc.getElementById('add-bucket-btn').click()
  doc.getElementById('bucket-name').value = '导出文件'
  doc.getElementById('bucket-value').value = 'exports-bucket'
  doc.getElementById('bucket-prefix').value = '2026/'
  doc.getElementById('bucket-form').dispatchEvent(
    new window.Event('submit', { bubbles: true, cancelable: true })
  )
  await tick(0)

  assert.equal(doc.getElementById('bucket-select').options.length, 1)
  assert.equal(doc.getElementById('download-btn').disabled, false)

  const keyInput = doc.getElementById('object-key')
  keyInput.value = 'reports/report.zip'
  keyInput.dispatchEvent(new window.Event('input', { bubbles: true }))
  assert.equal(doc.getElementById('key-preview').textContent, '2026/reports/report.zip')

  doc.getElementById('download-btn').click()
  for (let index = 0; index < 20; index += 1) {
    if (!doc.getElementById('result-card').classList.contains('hidden')) break
    await tick(10)
  }

  assert.equal(downloadOptions.key, 'reports/report.zip')
  assert.equal(downloadOptions.bucket.prefix, '2026')
  assert.equal(doc.getElementById('result-path').textContent, '/Users/demo/Downloads/report.zip')
  assert.equal(doc.getElementById('recent-card').classList.contains('hidden'), false)

  const stored = storage.get('s3-downloader.profiles.v1')
  assert.equal(stored.credentials.length, 1)
  assert.equal(stored.buckets.length, 1)
  assert.equal(stored.recent.length, 1)

  doc.getElementById('open-folder-btn').click()
  assert.equal(openedFolder, '/Users/demo/Downloads/report.zip')
  doc.getElementById('copy-path-btn').click()
  assert.equal(copiedPath, '/Users/demo/Downloads/report.zip')

  doc.querySelector('[data-view="manage"]').click()
  assert.equal(doc.getElementById('view-manage').classList.contains('is-active'), true)
  assert.equal(doc.getElementById('credential-count').textContent, '1')
  assert.equal(doc.getElementById('bucket-count').textContent, '1')

  doc.querySelector('[data-manage="buckets"]').click()
  assert.equal(doc.getElementById('manage-buckets').classList.contains('hidden'), false)
  assert.equal(doc.getElementById('manage-credentials').classList.contains('hidden'), true)

  doc.querySelector('#bucket-list [data-action="edit-bucket"]').click()
  assert.equal(doc.getElementById('modal-title').textContent, '编辑桶')
  doc.getElementById('bucket-name').value = '归档桶'
  doc.getElementById('bucket-form').dispatchEvent(
    new window.Event('submit', { bubbles: true, cancelable: true })
  )
  await tick(0)
  assert.equal(doc.querySelector('#bucket-list .profile-title h3').textContent, '归档桶')

  doc.querySelector('#bucket-list [data-action="delete-bucket"]').click()
  await tick(0)
  assert.equal(doc.getElementById('bucket-count').textContent, '0')
  assert.equal(storage.get('s3-downloader.profiles.v1').buckets.length, 0)
  doc.querySelector('[data-view="download"]').click()
  assert.equal(doc.getElementById('download-btn').disabled, true)
})
