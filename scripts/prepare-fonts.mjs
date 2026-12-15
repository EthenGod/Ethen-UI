// Run in the consuming app, never on install. Xiaomi's original stays outside the UI package.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const input = process.argv[2]
if (!input) throw new Error('请从 https://hyperos.mi.com/font/download 获取简体中文原包，传入解压后的 MiSansVF.ttf 路径。')
const mi = readFileSync(input)
if (createHash('sha256').update(mi).digest('hex') !== '0ddef90648998900175cfdca9a6f087a2544c182f130b0ad4f7e94a03a115e79') {
  throw new Error('与已核验的官方 MiSansVF.ttf 不符。请检查原包和版本，勿转换或裁剪字体。')
}
const read = file => readFileSync(new URL('../' + file, import.meta.url))
const license = ['Open-Sans', 'Noto-Sans-CJK', 'Noto-Sans-Mono'].map(name => read('docs/licenses/' + name + '-OFL.txt').toString().trim()).join('\n\n')
const notice = '本软件使用了 MiSans 字体。来源 https://hyperos.mi.com/font/download'
const output = 'ethen-fonts'
mkdirSync(output, { recursive: true })
const files = {
  '.gitignore': '*\n',
  '.npmignore': '*\n',
  'MiSansVF.ttf': mi,
  'fonts.css.d.ts': 'export {};\n',
  'NOTICE.txt': notice + '\n\n' + license + '\n',
  'fonts.css': `/*! ${notice}
${license}
*/
@font-face {
  font-family: "Ethen MiSans";
  src: url("./MiSansVF.ttf") format("truetype");
  font-weight: 150 700;
  font-display: swap;
}
`,
}
for (const [name, data] of Object.entries(files)) {
  const file = join(output, name)
  try {
    writeFileSync(file, data, { flag: 'wx' })
  } catch (error) {
    if (error.code !== 'EEXIST' || !readFileSync(file).equals(Buffer.from(data))) throw error
  }
}
console.log('请在应用入口导入 ./ethen-fonts/fonts.css，在软件关于页注明「' + notice + '」，随应用保留 NOTICE.txt。')
