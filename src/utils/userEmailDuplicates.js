// Gene - Dec, 5, 2026: helpers to find and summarize duplicate user email addresses

const toTrimmed = (value) => (
  value !== null && value !== undefined ? String(value).trim() : ''
)

/**
 * Resolve a user's display name in the same priority order used by assignedUserOptions.
 * @param {object} user
 * @returns {string}
 */
export function resolveUserDisplayName(user) {
  if (!user || typeof user !== 'object') return 'Unknown User'

  const email = toTrimmed(user.email ?? user.userEmail)
  const fullName = [
    user.fname || user.firstName || user.first_name,
    user.mname || user.middleName || user.middle_name,
    user.lname || user.lastName || user.last_name
  ]
    .map(toTrimmed)
    .filter(Boolean)
    .join(' ')
    .trim()

  return (
    fullName ||
    toTrimmed(user.name) ||
    toTrimmed(user.fullName) ||
    toTrimmed(user.description) ||
    toTrimmed(user.username) ||
    email ||
    (user.id !== undefined && user.id !== null ? `User #${user.id}` : 'Unknown User')
  )
}

/**
 * Group distinct users that share the same email address (case-insensitive).
 * The first user in each group matches the one kept by assignedUserOptions.
 * @param {Array<object>} users
 * @returns {Array<object>}
 */
export function findDuplicateUserEmails(users) {
  const list = Array.isArray(users) ? users : []
  const seenRecords = new Set()
  const groupsByEmail = new Map()

  for (const rawUser of list) {
    if (!rawUser || typeof rawUser !== 'object') continue

    const email = toTrimmed(rawUser.email ?? rawUser.userEmail)
    if (!email) continue

    const emailKey = email.toLowerCase()
    const username = toTrimmed(rawUser.username)
    const name = resolveUserDisplayName(rawUser)
    const idStr = rawUser.id !== undefined && rawUser.id !== null ? toTrimmed(rawUser.id) : ''

    // Skip identical records so a user fetched from two sources never collides with itself.
    const recordKey = idStr
      ? `id:${idStr}`
      : `anon:${username.toLowerCase()}|${name.toLowerCase()}|${emailKey}`
    if (seenRecords.has(recordKey)) continue
    seenRecords.add(recordKey)

    const userSummary = {
      id: rawUser.id ?? null,
      name,
      username,
      email,
      active: rawUser.active ?? true
    }

    if (!groupsByEmail.has(emailKey)) {
      groupsByEmail.set(emailKey, {
        email,
        key: emailKey,
        users: [userSummary]
      })
    } else {
      groupsByEmail.get(emailKey).users.push(userSummary)
    }
  }

  const duplicates = []
  for (const group of groupsByEmail.values()) {
    if (group.users.length <= 1) continue
    duplicates.push({
      email: group.email,
      key: group.key,
      count: group.users.length,
      primaryUser: group.users[0],
      hiddenUsers: group.users.slice(1),
      users: group.users
    })
  }

  return duplicates.sort((a, b) => b.count - a.count || a.email.localeCompare(b.email))
}

/**
 * Compute aggregate counts across duplicate email groups.
 * @param {Array<object>} groups
 * @returns {{ groupCount: number, affectedUserCount: number, hiddenUserCount: number }}
 */
export function summarizeDuplicateUserEmails(groups) {
  const list = Array.isArray(groups) ? groups : []
  let affectedUserCount = 0
  let hiddenUserCount = 0

  for (const group of list) {
    if (!group || typeof group !== 'object') continue
    const count = Number.isFinite(group.count)
      ? group.count
      : (Array.isArray(group.users) ? group.users.length : 0)
    const hidden = Array.isArray(group.hiddenUsers)
      ? group.hiddenUsers.length
      : Math.max(0, count - 1)
    affectedUserCount += count
    hiddenUserCount += hidden
  }

  return {
    groupCount: list.length,
    affectedUserCount,
    hiddenUserCount
  }
}

// Gene - Dec, 5, 2026: look up a duplicate email group by email (case-insensitive)
/**
 * Return the duplicate email group matching an email address, or null if unique.
 * @param {Array<object>} groups
 * @param {string} email
 * @returns {object|null}
 */
export function findDuplicateEmailGroup(groups, email) {
  if (!Array.isArray(groups)) return null
  const wanted = toTrimmed(email).toLowerCase()
  if (!wanted) return null
  return (
    groups.find(
      (group) =>
        group &&
        typeof group === 'object' &&
        (group.key || toTrimmed(group.email).toLowerCase()) === wanted
    ) || null
  )
}
