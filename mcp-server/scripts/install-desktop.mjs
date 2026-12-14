// `npm run install-desktop`: builds the server and adds it to Claude Desktop's config, so nobody has
// to edit JSON or type paths. Backs up an existing config first and keeps all other servers.
// Add --dry-run to only print what would change.
import { execSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir, platform } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const dry = process.argv.includes('--dry-run')
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const entry = join(root, 'dist', 'stdio.js')

function configDir() {
  if (platform() === 'win32') {
    // The Microsoft Store build keeps its files under Packages\Claude_*, not %APPDATA%.
    const pk = join(process.env.LOCALAPPDATA ?? '', 'Packages')
    const store = existsSync(pk) ? readdirSync(pk).find((d) => d.startsWith('Claude_')) : undefined
    // Newer Store builds move their data to %LOCALAPPDATA%\Claude-Data\claude_<id>; when that folder
    // exists, the app reads its config from there and ignores the copy inside the package.
    const moved = store && join(process.env.LOCALAPPDATA ?? '', 'Claude-Data', store.toLowerCase())
    if (moved && existsSync(moved)) return moved
    const msix = store && join(pk, store, 'LocalCache', 'Roaming', 'Claude')
    if (msix && existsSync(msix)) return msix
    return join(process.env.APPDATA ?? join(homedir(), 'AppData', 'Roaming'), 'Claude')
  }
  if (platform() === 'darwin') return join(homedir(), 'Library', 'Application Support', 'Claude')
  return join(homedir(), '.config', 'Claude')
}

if (!dry) execSync('npm run build', { cwd: root, stdio: 'inherit' })
else if (!existsSync(entry)) console.log('(dry run) dist/stdio.js does not exist yet; a real run builds it first')

const dir = configDir()
const file = join(dir, 'claude_desktop_config.json')
let config = {}
if (existsSync(file)) {
  try {
    config = JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    console.error(`Stopped: ${file} is not valid JSON, so nothing was changed. Fix or remove it and run again.`)
    process.exit(1)
  }
  const backup = `${file}.backup-${new Date().toISOString().replace(/[:.]/g, '-')}`
  if (!dry) copyFileSync(file, backup)
  console.log(dry ? `(пробный запуск) Резервная копия будет сохранена здесь: ${backup}` : `Резервная копия текущих настроек: ${backup}`)
} else {
  console.log('Настроек Claude Desktop ещё нет: будет создан новый файл (копировать нечего).')
}
config.mcpServers = { ...(config.mcpServers ?? {}), 'clever-ai-sales': { command: process.execPath, args: [entry], env: { CLEVER_LANG: process.env.CLEVER_LANG ?? 'en' } } }
console.log(`Файл настроек: ${file}`)
if (dry) {
  console.log(JSON.stringify(config.mcpServers['clever-ai-sales'], null, 2))
  process.exit(0)
}
mkdirSync(dir, { recursive: true })
writeFileSync(file, JSON.stringify(config, null, 2) + '\n')
console.log('Готово. Полностью закройте Claude Desktop (значок в трее → Quit) и откройте снова.')
