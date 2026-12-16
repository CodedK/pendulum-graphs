import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import { preview } from 'vite'
import { chromium } from 'playwright-core'

const server = await preview({ configLoader: 'runner', preview: { host: '127.0.0.1', port: 0 } })
const url = server.resolvedUrls.local[0],
  errors = [],
  shots = 'docs/screenshots'
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
  args:
    process.env.SOFTWARE_WEBGL === '1'
      ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-sandbox']
      : ['--enable-gpu', '--disable-gpu-sandbox'],
})
const page = await browser.newPage({ viewport: { width: 1440, height: 940 }, deviceScaleFactor: 1 })
page.setDefaultTimeout(30000)
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
const btn = (name) => page.getByRole('button', { name, exact: true })
const field = (name) => page.getByRole('spinbutton', { name, exact: true })
const shot = async (name) => {
  await page.evaluate(() => {
    window.scrollTo(0, 0)
    return document.fonts.ready
  })
  await page.screenshot({
    path: shots + '/' + name + '.png',
    fullPage: ['graph-lab', 'analytics', 'compare'].includes(name),
  })
}
const seek = async (time) => {
  await field('Exact simulation time').fill(String(time))
  await field('Exact simulation time').press('Enter')
  await page.waitForFunction(
    (t) =>
      document.querySelector('.inspector-status')?.textContent?.includes(t.toFixed(3)) ||
      (!document.querySelector('.inspector-status') &&
        Number(document.querySelector('[aria-label="Exact simulation time"]')?.value) === t),
    time,
  )
}
const setNumber = async (name, v) => {
  await field(name).fill(String(v))
  await field(name).press('Enter')
}
const travel = async (name) =>
  page.getByRole('navigation').getByRole('button', { name, exact: true }).click()
const ready = () =>
  page.waitForFunction(
    () =>
      Number(document.querySelector('.gl-canvas')?.dataset.frames) > 0 &&
      document.querySelector('.inspector-status')?.textContent.includes(' at '),
  )
const canvasHash = () =>
  page
    .locator('.gl-canvas')
    .first()
    .evaluate((c) => c.toDataURL())
await fs.mkdir(shots, { recursive: true })
try {
  await page.goto(url)
  await ready()
  await page.getByRole('img', { name: 'Maximum separation trace' }).waitFor()
  await shot('studio')
  const setupMs = await page.locator('.gl-canvas').evaluate((e) => Number(e.dataset.computeMs)),
    before = await canvasHash()
  await btn('Play').click()
  await page.waitForTimeout(1400)
  await btn('Pause').click()
  assert.notEqual(before, await canvasHash())
  await btn('Play').click()
  await page.waitForTimeout(300)
  await btn('Pause').click()
  const measurements = {}
  for (const t of [4, 5, 7, 5.00037]) {
    await seek(t)
    measurements[t] = await page.getByTestId('max-distance').innerText()
  }
  assert.match(measurements[4], /cm/)
  assert.match(measurements[5], /cm/)
  assert.match(measurements[7], /m/)
  await btn('Show farthest pair').click()
  await shot('measurement')
  await btn('Restart at zero').click()
  await seek(0)
  await page.getByRole('combobox', { name: 'Trajectory projection' }).selectOption('Tip close-up')
  await shot('microscope')
  await page.getByRole('combobox', { name: 'Trajectory projection' }).selectOption('XY plane')
  await seek(6.6)
  const heap = () => page.evaluate(() => performance.memory?.usedJSHeapSize ?? null)
  const memoryBefore = await heap(),
    counts = await page.locator('.gl-canvas').evaluate((e) => [e.dataset.geometries, e.dataset.textures])
  await btn('Play').click()
  const fps = await page.evaluate(async () => {
    const el = document.querySelector('.gl-canvas'),
      start = performance.now(),
      frames = Number(el.dataset.frames)
    await new Promise((r) => setTimeout(r, 2400))
    return ((Number(el.dataset.frames) - frames) * 1000) / (performance.now() - start)
  })
  await btn('Pause').click()
  await btn('Parameters').click()
  await setNumber('Pendulums', 32)
  await setNumber('Total angular spread', 0.01)
  await btn('Apply parameters').click()
  await ready()
  assert.match(await page.locator('.metadata').innerText(), /32 pendulums/)
  await seek(7)
  await travel('Graph Lab')
  await page.getByRole('combobox', { name: 'Construction' }).selectOption('radius')
  await setNumber('Connection radius', 0.25)
  await page.getByRole('button', { name: 'GraphML', exact: true }).waitFor()
  await page.waitForFunction(() =>
    document.querySelector('.data-grid')?.textContent.includes('Diameter'),
  )
  await shot('graph-lab')
  await page.getByRole('combobox', { name: 'Construction' }).selectOption('mst')
  await page.waitForFunction(() => document.querySelector('.data-grid')?.textContent.includes('Edges31'))
  await btn('Inspect distance matrix').click()
  await page.getByRole('img', { name: 'Distance matrix in metres' }).waitFor()
  await travel('Studio')
  await btn('Choose experiment preset').click()
  await page.getByRole('button', { name: /01.*300 Pendulums/ }).click()
  await ready()
  await travel('Compare')
  await seek(7)
  await page.waitForFunction(
    () =>
      document.querySelectorAll('tbody tr').length === 2 &&
      [...document.querySelectorAll('tbody tr')].every((r) => r.textContent.includes('7.000 s')),
  )
  await shot('compare')
  assert.match(await page.locator('tbody').innerText(), /0.000001/)
  await travel('Studio')
  await btn('Choose experiment preset').click()
  await page.getByRole('button', { name: /01.*300 Pendulums/ }).click()
  await ready()
  await seek(7)
  await page.getByRole('combobox', { name: 'Trajectory projection' }).selectOption('Space-time')
  await shot('space-time')
  await travel('Phase Space')
  await page.getByRole('combobox', { name: 'Phase portrait projection' }).selectOption('Phase volume')
  await shot('phase-space')
  await travel('Experiments')
  await btn('Save current').click()
  await btn('Duplicate 300 Pendulums — The Butterfly Effect').click()
  await btn('Rename 300 Pendulums — The Butterfly Effect (copy)').click()
  await page.getByLabel('Experiment name').fill('Reproduction check')
  await btn('Save name').click()
  await btn('Delete Reproduction check').click()
  await btn('Delete experiment').click()
  assert.equal(await page.locator('.library-row').count(), 1)
  await page
    .locator('input[type=file]')
    .setInputFiles({
      name: 'invalid.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"count":-1}'),
    })
  await page.waitForFunction(() => document.querySelector('.notice')?.textContent.includes('count'))
  assert.equal(await page.locator('.library-row').count(), 1)

  await page.reload()
  await ready()
  await travel('Experiments')
  await btn('Load 300 Pendulums — The Butterfly Effect').click()
  await ready()
  await seek(5)
  await btn('Export').click()
  const snapDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: /Exact-time snapshot JSON/ }).click()
  const file = await snapDownload
  const exported = JSON.parse(await fs.readFile(await file.path(), 'utf8'))
  assert.equal(exported.observation.time, 5)
  assert.equal(exported.stateSI.length, 1200)
  const stillPending = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Viewport still PNG' }).click()
  const still = await fs.readFile(await (await stillPending).path())
  assert.equal(still.toString('ascii', 1, 4), 'PNG')
  assert.ok(still.readUInt32BE(16) >= 1500)
  await page.getByRole('button', { name: 'Record viewport in real time WebM' }).click()
  await btn('Play').click()
  await page.waitForTimeout(1200)
  const filmPending = page.waitForEvent('download')
  await btn('Stop recording').click()
  const film = await fs.readFile(await (await filmPending).path())
  assert.equal(film.readUInt32BE(0), 0x1a45dfa3)
  assert.ok(film.length > 1000)
  await btn('Pause').click()
  await travel('Analytics')
  const plot = page.getByRole('img', { name: 'Maximum separation', exact: true })
  await plot.waitFor()
  const bounds = await plot.boundingBox()
  await plot.click({
    position: { x: Math.floor(bounds.width * 0.55), y: Math.floor(bounds.height * 0.55) },
  })
  await page.waitForFunction(
    () =>
      Number(
        document
          .querySelector('.snapshots')
          ?.previousElementSibling?.querySelector('summary')
          ?.textContent?.match(/at ([0-9.]+)/)?.[1],
      ) > 8,
  )
  await page.getByLabel('Timestamps (s)').fill('4, 5.00037, 7')
  await btn('Measure snapshots').click()
  await page.locator('.snapshots tbody tr').nth(2).waitFor()
  const csvDownload = page.waitForEvent('download')
  await btn('CSV').click()
  assert.match(await fs.readFile(await (await csvDownload).path(), 'utf8'), /5\.00037/)
  await shot('analytics')
  await btn('5.00037 s').click()
  await ready()
  assert.equal(Number(await field('Exact simulation time').inputValue()), 5.00037)
  await travel('Studio')
  await btn('Fullscreen').click()
  await page.waitForFunction(() => !!document.fullscreenElement)
  await btn('Fullscreen').click()
  await btn('Presentation mode').click()
  assert.ok(await page.locator('.app.presentation').count())
  await page.keyboard.press('Escape')
  await btn('9:16').click()
  await page.locator('.viewport.portrait').waitFor()
  await page.keyboard.press('Escape')
  await btn('Director mode').click()
  await setNumber('Caption hold', 0.5)
  await page.getByLabel('Measurement timestamps (s)').fill('.35')
  await btn('Start film').click()
  await page.waitForFunction(() =>
    document.querySelector('.caption')?.textContent.includes('farthest tips'),
  )
  await page.keyboard.press('Escape')
  await seek(6.6)
  const finalCounts = await page
    .locator('.gl-canvas')
    .evaluate((e) => [e.dataset.geometries, e.dataset.textures])
  const memoryAfter = await heap()
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('mobile')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  assert.deepEqual(errors, [])
  const report = {
    date: new Date().toISOString(),
    browser: browser.version(),
    renderer: await page.locator('.gl-canvas').evaluate((el) => {
      const gl = el.getContext('webgl2'),
        ext = gl.getExtension('WEBGL_debug_renderer_info')
      return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
    }),
    platform: os.platform() + ' ' + os.release(),
    cpu: os.cpus()[0].model,
    viewport: '1440 × 940, DPR 1',
    frameRate: fps,
    defaultComputeMs: setupMs,
    initialGpuObjects: counts,
    finalGpuObjects: finalCounts,
    heapBeforeBytes: memoryBefore,
    heapAfterBytes: memoryAfter,
    measurements,
    consoleErrors: errors.length,
  }
  await fs.writeFile(
    process.env.SOFTWARE_WEBGL === '1' ? 'docs/software-benchmark.json' : 'docs/browser-benchmark.json',
    JSON.stringify(report, null, 2) + '\n',
  )
  console.log(
    'PASS — studio, parameters, replay, graph, comparison, projections, library, snapshots, director, fullscreen and responsive layout.',
  )
  console.log(report)
} catch (e) {
  await fs.mkdir('test-results', { recursive: true })
  await page.screenshot({ path: 'test-results/failure.png' })
  console.error('Console errors:', errors)
  throw e
} finally {
  await browser.close()
  await server.close()
}
