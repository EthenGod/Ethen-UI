// The drawer and the installed-package typecheck use the same live form source.
export function sampleSource(form, model, library) {
  const entry = library === 'glass' ? '@ethengod/ui/glass' : '@ethengod/ui'
  const css = library === 'glass' ? '@ethengod/ui/glass.css' : '@ethengod/ui/styles.css'
  return form.replace(/'\.\.\/\.\.\/src\/(glass\/)?index\.js'/, "'" + entry + "'")
    .replace("'../../src/vendor/icons/index.js'", "'lucide-react'")
    .replace("import { formats, type CoverFormProps } from './model.js'", "import '" + css + "'\n\n" + model.trim())
    .replace(' className="eu-proof-fields"', '')
    .trim()
}
