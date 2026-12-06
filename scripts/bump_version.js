// Gene - Dec, 2, 2026: SemVer release bump helper updating package.json, package-lock.json, and CHANGELOG.md without auto-committing
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
// Gene - Dec, 6, 2026: check gitignore before suggesting CHANGELOG.md in git add output
import { execFileSync } from 'node:child_process'

const SEMVER_RE = /^v?(\d+)\.(\d+)\.(\d+)$/

/**
 * Compute the next SemVer string from a current version and a bump type ('patch' | 'minor' | 'major')
 * or an explicit 'X.Y.Z' / 'vX.Y.Z' target.
 * @param {string} current
 * @param {string} bumpOrExplicit
 * @returns {string}
 */
export function computeNextSemver(current, bumpOrExplicit) {
  const curMatch = SEMVER_RE.exec(String(current ?? '').trim())
  if (!curMatch) {
    throw new Error(`Invalid current version "${current}". Expected MAJOR.MINOR.PATCH.`)
  }
  const major = Number(curMatch[1])
  const minor = Number(curMatch[2])
  const patch = Number(curMatch[3])

  const target = String(bumpOrExplicit ?? '').trim()
  if (!target) {
    throw new Error('Missing version bump target. Use patch, minor, major, or X.Y.Z.')
  }

  const lower = target.toLowerCase()
  if (lower === 'patch') return `${major}.${minor}.${patch + 1}`
  if (lower === 'minor') return `${major}.${minor + 1}.0`
  if (lower === 'major') return `${major + 1}.0.0`

  const explicitMatch = SEMVER_RE.exec(target)
  if (!explicitMatch) {
    throw new Error(`Invalid version target "${bumpOrExplicit}". Use patch, minor, major, or X.Y.Z.`)
  }
  return `${Number(explicitMatch[1])}.${Number(explicitMatch[2])}.${Number(explicitMatch[3])}`
}

/**
 * Insert a new dated release section into CHANGELOG.md content idempotently.
 * @param {string} content
 * @param {string} nextVersion
 * @param {string} [dateStr]
 * @returns {string}
 */
export function updateChangelogContent(content, nextVersion, dateStr = new Date().toISOString().slice(0, 10)) {
  const cleanVer = String(nextVersion ?? '').replace(/^v/i, '').trim()
  if (!cleanVer) return String(content ?? '')
  const existing = String(content ?? '')
  if (existing.includes(`## [${cleanVer}]`)) {
    return existing
  }

  const section = `## [${cleanVer}] - ${dateStr}\n\n### Changed\n- Release v${cleanVer}.\n`
  const firstSectionIdx = existing.search(/^##\s+\[/m)
  if (firstSectionIdx >= 0) {
    const before = existing.slice(0, firstSectionIdx)
    const after = existing.slice(firstSectionIdx)
    return `${before}${section}\n${after}`
  }

  const sep = existing.endsWith('\n') ? '\n' : '\n\n'
  return existing ? `${existing}${sep}${section}` : `# Changelog\n\n${section}`
}

function runCli() {
  const arg = process.argv[2]
  if (!arg) {
    console.error('Usage: node scripts/bump_version.js <patch|minor|major|X.Y.Z>')
    process.exit(1)
  }

  const __dirname = path.dirname(fileURLToPath(import.meta.url))
  const rootDir = path.resolve(__dirname, '..')
  const pkgPath = path.join(rootDir, 'package.json')
  const lockPath = path.join(rootDir, 'package-lock.json')
  const changelogPath = path.join(rootDir, 'CHANGELOG.md')

  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
  const prevVersion = pkg.version || '1.0.0'
  const nextVersion = computeNextSemver(prevVersion, arg)

  pkg.version = nextVersion
  fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8')

  const stagedFiles = ['package.json']
  if (fs.existsSync(lockPath)) {
    const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'))
    lock.version = nextVersion
    if (lock.packages && lock.packages['']) {
      lock.packages[''].version = nextVersion
    }
    fs.writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`, 'utf8')
    stagedFiles.push('package-lock.json')
  }

  if (fs.existsSync(changelogPath)) {
    const rawChangelog = fs.readFileSync(changelogPath, 'utf8')
    const updatedChangelog = updateChangelogContent(rawChangelog, nextVersion)
    fs.writeFileSync(changelogPath, updatedChangelog, 'utf8')
    // stagedFiles.push('CHANGELOG.md')
    // Gene - Dec, 6, 2026: skip CHANGELOG.md from git add hint when ignored by .gitignore
    let isChangelogIgnored = false
    try {
      execFileSync('git', ['check-ignore', '-q', 'CHANGELOG.md'], { cwd: rootDir, stdio: 'ignore' })
      isChangelogIgnored = true
    } catch {
      isChangelogIgnored = false
    }
    if (!isChangelogIgnored) {
      stagedFiles.push('CHANGELOG.md')
    }
  }

  console.log(`✅ Bumped SwitchFiber version: v${prevVersion} -> v${nextVersion}`)
  console.log('\nNext steps (run in your terminal when ready to release):')
  console.log('  gh auth switch --user bluegene37')
  console.log(`  git add ${stagedFiles.join(' ')}`)
  console.log(`  git commit -m "chore(release): bump version to v${nextVersion}"`)
  console.log(`  git tag -a v${nextVersion} -m "Release v${nextVersion}: SwitchFiber Admin Web Platform"`)
  console.log('  git push origin main --follow-tags')
}

const isMain = Boolean(process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
if (isMain) {
  runCli()
}
