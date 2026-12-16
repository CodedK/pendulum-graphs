import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
// Some managed Windows profiles allow direct file reads but deny directory
// listings at an ancestor of the project. Resolve package files through Node.
export function windowsPackageFiles() {
  if (process.platform !== 'win32') return []
  return [
    {
      name: 'windows-package-files',
      setup(build) {
        build.onResolve({ filter: /.*/ }, (args) => {
          if (
            !args.importer ||
            !path.isAbsolute(args.importer) ||
            !args.importer.includes('node_modules')
          )
            return
          try {
            const file = createRequire(args.importer).resolve(args.path)
            if (path.isAbsolute(file) && /\.(?:m?js|cjs|json)$/.test(file))
              return { path: file, namespace: 'package-file' }
          } catch {
            /* Vite handles virtual module IDs. */
          }
        })
        build.onLoad({ filter: /.*/, namespace: 'package-file' }, async ({ path: file }) => ({
          contents: await readFile(file, 'utf8'),
          loader: file.endsWith('.json') ? 'json' : 'js',
          resolveDir: path.dirname(file),
        }))
      },
    },
  ]
}
