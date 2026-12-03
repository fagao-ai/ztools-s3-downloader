import AdmZip from 'adm-zip'
import { createPackage } from '@electron/asar'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'
import { constants as zlibConstants, createBrotliCompress } from 'node:zlib'

const root = process.cwd()
const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const version = packageJson.version
const output = path.join(root, `s3-downloader-${version}.zip`)
const zpxOutput = path.join(root, `s3-downloader-${version}.zpx`)
const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'ztools-s3-package-'))
const asarPath = path.join(staging, '..', `ztools-s3-package-${version}.asar`)
const runtimeFiles = [
  'plugin.json',
  'index.html',
  'styles.css',
  'app.js',
  'preload.js',
  'logo.png',
  'screenshot.png',
  'build-plugin.sh',
  'package.json',
  'package-lock.json',
  '.npmrc',
  'README.md',
  'CHANGELOG.md'
]

try {
  for (const file of runtimeFiles) {
    fs.copyFileSync(path.join(root, file), path.join(staging, file))
  }
  fs.cpSync(path.join(root, 'lib'), path.join(staging, 'lib'), { recursive: true })

  const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm'
  execFileSync(npmCommand, ['ci', '--omit=dev', '--no-audit', '--no-fund'], {
    cwd: staging,
    stdio: 'inherit'
  })

  const zip = new AdmZip()
  for (const file of runtimeFiles) {
    zip.addLocalFile(path.join(staging, file))
  }
  zip.addLocalFolder(path.join(staging, 'lib'), 'lib')
  zip.addLocalFolder(path.join(staging, 'node_modules'), 'node_modules')
  zip.writeZip(output)

  await createPackage(staging, asarPath)
  await pipeline(
    fs.createReadStream(asarPath),
    createBrotliCompress({
      params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 5 }
    }),
    fs.createWriteStream(zpxOutput)
  )

  const zipSize = fs.statSync(output).size
  const zpxSize = fs.statSync(zpxOutput).size
  console.log(`已生成 ${path.basename(output)}（${(zipSize / 1024 / 1024).toFixed(1)} MB）`)
  console.log(`已生成 ${path.basename(zpxOutput)}（${(zpxSize / 1024 / 1024).toFixed(1)} MB）`)
} finally {
  fs.rmSync(asarPath, { force: true })
  fs.rmSync(staging, { recursive: true, force: true })
}
