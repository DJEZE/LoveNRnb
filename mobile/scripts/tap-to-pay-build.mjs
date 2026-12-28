// Builds the app for your own iPhone with Tap to Pay, without Xcode.
//
// Apple first allows Tap to Pay for DEVELOPMENT signing only. Expo's normal
// preview and production builds use DISTRIBUTION signing, so they fail until
// Apple approves that. This signs with a development certificate instead.
//
//   node scripts/tap-to-pay-build.mjs setup   makes the certificate request
//   node scripts/tap-to-pay-build.mjs check   checks the files from Apple
//   node scripts/tap-to-pay-build.mjs build   checks, then starts one Expo build
//
// The private key stays in ~/LoveNRnB-signing, outside the project. Expo gets
// the key, certificate and profile when a build starts, to sign the app.
import { spawnSync } from 'node:child_process'
import { X509Certificate, createPrivateKey, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const PROJECT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const FOLDER = path.join(os.homedir(), 'LoveNRnB-signing')
const DOWNLOADS = path.join(os.homedir(), 'Downloads')
const KEY = path.join(FOLDER, 'private.key')
const REQUEST = path.join(FOLDER, 'request.certSigningRequest')
const CREDENTIALS = path.join(PROJECT, 'credentials.json')
const EAS_CLI = 'eas-cli@28.5.0'
const TAP_TO_PAY = 'com.apple.developer.proximity-reader.payment.acceptance'

class Stop extends Error {}

const app = JSON.parse(fs.readFileSync(path.join(PROJECT, 'app.json'), 'utf8')).expo
const BUNDLE_ID = app.ios.bundleIdentifier
const MERCHANT_ID = app.plugins.find((p) => p[0] === '@stripe/stripe-react-native')?.[1]?.merchantIdentifier

function openssl(args, env) {
  // The Mac's own copy: a separately installed one can write files Apple's tools refuse.
  const bin = fs.existsSync('/usr/bin/openssl') ? '/usr/bin/openssl' : 'openssl'
  const run = spawnSync(bin, args, { encoding: 'utf8', env: { ...process.env, ...env } })
  if (run.status !== 0) throw new Stop(`openssl ${args[0]} failed:\n${run.stderr || run.error}`)
}

function run(command, args, env) {
  return spawnSync(command, args, { cwd: PROJECT, stdio: 'inherit', env: { ...process.env, ...env } }).status === 0
}

function filesEnding(extension) {
  return [FOLDER, DOWNLOADS].flatMap((dir) => {
    try {
      return fs
        .readdirSync(dir)
        .filter((name) => name.toLowerCase().endsWith(extension))
        .map((name) => path.join(dir, name))
    } catch (error) {
      if (error.code === 'ENOENT') return []
      throw new Stop(`Can't look in ${dir} (${error.code}). Move the files from Apple into ${FOLDER} and run this again.`)
    }
  })
}

function setup() {
  fs.mkdirSync(FOLDER, { recursive: true, mode: 0o700 })
  if (!fs.existsSync(KEY)) {
    openssl(['genrsa', '-out', KEY, '2048'])
    fs.chmodSync(KEY, 0o600)
  }
  if (!fs.existsSync(REQUEST)) {
    openssl(['req', '-new', '-sha256', '-key', KEY, '-out', REQUEST, '-subj', '/CN=LoveNRnB Development/C=US'])
  }
  console.log(`\nDone. Upload this file to Apple:\n\n  ${REQUEST}\n\nKeep private.key to yourself.\n`)
  if (process.platform === 'darwin') spawnSync('open', [FOLDER])
}

function findCertificate() {
  if (!fs.existsSync(KEY)) throw new Stop('Run the setup step first: node scripts/tap-to-pay-build.mjs setup')
  const key = createPrivateKey(fs.readFileSync(KEY))
  const found = filesEnding('.cer')
  const matching = found
    .flatMap((file) => {
      try {
        return [new X509Certificate(fs.readFileSync(file))]
      } catch {
        return []
      }
    })
    .filter((cert) => cert.checkPrivateKey(key))
    .sort((a, b) => new Date(b.validTo) - new Date(a.validTo))
  if (!matching.length) {
    throw new Stop(
      found.length
        ? 'None of the .cer files in Downloads were made from your request file. Create the certificate again using request.certSigningRequest.'
        : 'No certificate found. Download the .cer file from Apple into Downloads.'
    )
  }
  const cert = matching[0]
  if (new Date(cert.validTo) < new Date()) throw new Stop('Your certificate has expired. Create a new one at Apple.')
  const name = /^CN=(.*)$/m.exec(cert.subject)?.[1] ?? ''
  if (!/^(Apple Development|iPhone Developer|iOS Development)/.test(name)) {
    throw new Stop(`This certificate is "${name}". It has to be the "Apple Development" kind.`)
  }
  return { cert, name }
}

function profileProblems(profile, cert) {
  const allowed = profile.Entitlements ?? {}
  const problems = []
  if (allowed['application-identifier']?.replace(/^.+?\./, '') !== BUNDLE_ID) problems.push(`it isn't for ${BUNDLE_ID}`)
  if (!allowed['get-task-allow']) problems.push('it is not an "iOS App Development" profile')
  if (!profile.ProvisionedDevices?.length) problems.push('no iPhone is selected in it')
  if (new Date(profile.ExpirationDate) < new Date()) problems.push('it has expired')
  if (!(profile.DeveloperCertificates ?? []).some((c) => Buffer.from(c, 'base64').equals(cert.raw))) {
    problems.push('your new certificate is not selected in it')
  }
  if (!allowed[TAP_TO_PAY]) problems.push('it does not include Tap to Pay on iPhone')
  if (!allowed['aps-environment']) problems.push('it does not include Push Notifications')
  if (!(allowed['com.apple.developer.in-app-payments'] ?? []).includes(MERCHANT_ID)) {
    problems.push(`it does not include Apple Pay for ${MERCHANT_ID}`)
  }
  return problems
}

function findProfile(cert) {
  const plist = createRequire(path.join(PROJECT, 'package.json'))('@expo/plist').default
  const found = filesEnding('.mobileprovision').map((file) => {
    const xml = /<\?xml[\s\S]*?<\/plist>/.exec(fs.readFileSync(file, 'utf8'))?.[0]
    if (!xml) return { file, problems: ['the file is damaged'] }
    const profile = plist.parse(xml)
    return { file, profile, problems: profileProblems(profile, cert) }
  })
  const good = found
    .filter((f) => !f.problems.length)
    .sort((a, b) => new Date(b.profile.CreationDate) - new Date(a.profile.CreationDate))[0]
  if (good) return good
  if (!found.length) throw new Stop('No profile found. Download the .mobileprovision file from Apple into Downloads.')
  throw new Stop(
    'No profile will work yet:\n' +
      found.map((f) => `\n  ${path.basename(f.file)}\n${f.problems.map((p) => `    - ${p}`).join('\n')}`).join('\n')
  )
}

function check() {
  if (!fs.existsSync(path.join(PROJECT, 'node_modules', '@expo', 'plist'))) {
    console.log('Installing the project (first time only)...')
    if (!run('npm', ['ci'])) throw new Stop('Installing the project failed. See the message above.')
  }
  const { cert, name } = findCertificate()
  const { file, profile } = findProfile(cert)
  console.log(`\nCertificate: ${name}`)
  console.log(`Profile:     ${profile.Name} (${profile.ProvisionedDevices.length} device(s), Tap to Pay included)\n`)
  return { cert, file }
}

function build() {
  const { cert, file } = check()
  const eas = (...args) => run('npx', ['--yes', EAS_CLI, ...args], { EAS_NO_VCS: '1', EAS_PROJECT_ROOT: PROJECT })
  if (!eas('whoami') && !eas('login')) throw new Stop('Could not sign in to Expo.')
  if (fs.existsSync(CREDENTIALS)) throw new Stop(`${CREDENTIALS} already exists. Delete it and run this again.`)

  const temp = fs.mkdtempSync(path.join(FOLDER, 'build-'))
  // Ctrl+C stops Expo's command; this keeps us alive to clean up after it.
  process.on('SIGINT', () => {})
  try {
    const pem = path.join(temp, 'cert.pem')
    const p12 = path.join(temp, 'cert.p12')
    const profilePath = path.join(temp, 'profile.mobileprovision')
    const password = randomBytes(18).toString('hex')
    fs.writeFileSync(pem, cert.toString())
    fs.copyFileSync(file, profilePath)
    openssl(
      ['pkcs12', '-export', '-inkey', KEY, '-in', pem, '-out', p12, '-passout', 'env:P12_PASSWORD',
        '-keypbe', 'PBE-SHA1-3DES', '-certpbe', 'PBE-SHA1-3DES', '-macalg', 'sha1'],
      { P12_PASSWORD: password }
    )
    const credentials = { ios: { provisioningProfilePath: profilePath, distributionCertificate: { path: p12, password } } }
    fs.writeFileSync(CREDENTIALS, JSON.stringify(credentials), { mode: 0o600 })
    if (!eas('build', '--platform', 'ios', '--profile', 'tap-to-pay-dev', '--non-interactive')) {
      throw new Stop('The Expo build did not finish. See the message above.')
    }
  } finally {
    fs.rmSync(CREDENTIALS, { force: true })
    fs.rmSync(temp, { recursive: true, force: true })
  }
}

const steps = { setup, check, build }
try {
  const step = steps[process.argv[2]]
  if (!step) throw new Stop('Use one of: setup, check, build')
  step()
} catch (error) {
  if (!(error instanceof Stop)) throw error
  console.error(`\n${error.message}\n`)
  process.exitCode = 1
}
