import { afterAll, mock } from 'bun:test'
import { fileURLToPath } from 'node:url'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { transformAsync } from '@solidjs/compiler'
import ts from 'typescript'

GlobalRegistrator.register({ url: 'http://localhost:3000', width: 1024, height: 768 })

// A bare bun test resolves server exports. Use the same real browser builds as
// bun test --conditions=browser --conditions=development.
if (import.meta.resolve('solid-js').endsWith('/server.js')) {
  const domEntry = {
    '@solidjs/signals': new URL(
      './dist/dev.js',
      import.meta.resolve('@solidjs/signals/package.json')
    ),
    'solid-js': new URL('solid.dev.js', import.meta.resolve('solid-js')),
    '@solidjs/web': new URL('web.dev.js', import.meta.resolve('@solidjs/web')),
  }
  for (const [name, url] of Object.entries(domEntry)) {
    const implementation = await import(fileURLToPath(url))
    mock.module(name, () => implementation)
  }
}

const component = fileURLToPath(new URL('../src/list.tsx', import.meta.url))
Bun.plugin({
  name: 'pick-place-solid-jsx',
  setup(build) {
    build.onLoad({ filter: /\/src\/list\.tsx$/ }, async (args) => {
      if (args.path !== component) return
      const source = await Bun.file(args.path).text()
      const stripped = ts.transpileModule(source, {
        compilerOptions: {
          jsx: ts.JsxEmit.Preserve,
          target: ts.ScriptTarget.ESNext,
          module: ts.ModuleKind.ESNext,
        },
        fileName: args.path,
      }).outputText
      const result = await transformAsync(stripped, { filename: args.path, generate: 'dom' })
      return { contents: result.code, loader: 'js' }
    })
  },
})

afterAll(() => {
  Bun.plugin.clearAll()
})
