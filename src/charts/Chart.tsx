import { useEffect, useRef } from 'react'
import { clock } from '../simulation/clock'
export interface ChartInstance {
  setOption: (option: object, replace?: boolean) => void
  resize: () => void
  dispose: () => void
  getZr: () => { on: (event: string, f: (e: { offsetX: number; offsetY: number }) => void) => void }
  convertFromPixel: (coord: object, point: number[]) => number[]
  containPixel: (coord: object, point: number[]) => boolean
  getDataURL: (o: object) => string
}
declare global {
  interface Window {
    echarts: { init: (el: HTMLElement, theme?: string, opts?: object) => ChartInstance }
  }
}
export interface Line {
  name: string
  data: (number | null)[][]
  color: string
}
export function Chart({
  lines,
  cursor,
  label,
  unit = '',
  log = false,
  compact = false,
  xLabel = 'Simulation time (s)',
  bars = false,
  seek = true,
  heat,
  area = false,
  percentileBand = false,
  xOffset = 1,
  yOffset = 1,
}: {
  lines: Line[]
  cursor?: number
  label: string
  unit?: string
  log?: boolean
  compact?: boolean
  xLabel?: string
  bars?: boolean
  seek?: boolean
  heat?: number[][]
  percentileBand?: boolean
  area?: boolean
  xOffset?: number
  yOffset?: number
}) {
  const el = useRef<HTMLDivElement>(null),
    instance = useRef<ChartInstance | null>(null),
    canSeek = useRef(seek)
  canSeek.current = seek
  useEffect(() => {
    const node = el.current
    if (!node) return
    const chart = window.echarts.init(node, undefined, { renderer: 'canvas' })
    instance.current = chart
    chart.getZr().on('click', (e) => {
      const p = [e.offsetX, e.offsetY]
      if (canSeek.current && chart.containPixel({ gridIndex: 0 }, p)) {
        const [v] = chart.convertFromPixel({ gridIndex: 0 }, p)
        if (Number.isFinite(v)) clock.seek(v)
      }
    })
    const observer = new ResizeObserver(() => chart.resize())
    observer.observe(node)
    return () => {
      observer.disconnect()
      chart.dispose()
      instance.current = null
    }
  }, [])
  useEffect(() => {
    const chart = instance.current
    if (!chart) return
    const ink = '#8a95a8',
      grid = '#242b39',
      columns = heat ? heat.reduce((m, p) => Math.max(m, p[0] + 1), 0) : 0,
      rows = heat ? heat.reduce((m, p) => Math.max(m, p[1] + 1), 0) : 0
    const axis = {
      axisLabel: { color: ink, fontSize: 10, hideOverlap: true },
      axisTick: { show: false },
      axisLine: { lineStyle: { color: grid } },
      splitLine: { show: true, lineStyle: { color: grid, type: 'dashed', opacity: 0.67 } },
      nameTextStyle: { color: ink, fontSize: 10 },
    }
    const option = {
      animation: false,
      backgroundColor: 'transparent',
      color: lines.map((v) => v.color),
      textStyle: { fontFamily: 'Arial, sans-serif' },
      grid: {
        top: compact ? 7 : 22,
        left: compact ? 0 : 52,
        right: compact ? 0 : 20,
        bottom: compact ? 1 : 44,
      },
      tooltip: {
        trigger: heat ? 'item' : 'axis',
        confine: true,
        backgroundColor: '#171e2b',
        borderColor: '#343d4c',
        textStyle: { color: '#e4e6ee', fontSize: 12 },
        valueFormatter: (v: number) => Number(v).toPrecision(5),
      },
      legend: { show: !compact && lines.length > 1, top: 0, textStyle: { color: ink, fontSize: 10 } },
      xAxis: {
        ...axis,
        show: !compact,
        type: heat ? 'category' : 'value',
        ...(heat ? { data: Array.from({ length: columns }, (_, i) => i + xOffset) } : {}),
        name: xLabel,
        nameLocation: 'middle',
        nameGap: 25,
        boundaryGap: false,
      },
      yAxis: {
        ...axis,
        show: !compact,
        type: heat ? 'category' : log ? 'log' : 'value',
        ...(heat ? { data: Array.from({ length: rows }, (_, i) => i + yOffset) } : {}),
        name: unit,
        scale: false,
      },
      dataZoom:
        compact || heat
          ? []
          : [{ type: 'inside', filterMode: 'none', zoomOnMouseWheel: true, moveOnMouseMove: true }],
      ...(heat
        ? {
            visualMap: {
              show: false,
              min: 0,
              max: heat.reduce((m, p) => Math.max(m, p[2]), 0) || 1,
              inRange: { color: ['#101423', '#594085', '#d37491', '#ffc485'] },
            },
          }
        : {}),
      series: heat
        ? [{ type: 'heatmap', data: heat, progressive: 2000 }]
        : lines.map((l, i) => ({
            id: 's' + i,
            name: l.name,
            type: bars ? 'bar' : 'line',
            data: l.data.map(([x, y]) => [x, log && y !== null && y <= 0 ? null : y]),
            showSymbol: l.data.length === 1,
            symbolSize: 4,
            connectNulls: false,
            sampling: 'lttb',
            lineStyle: { width: compact ? 1.8 : 1.9, color: l.color },
            itemStyle: { color: l.color },
            areaStyle: area ? { opacity: 0.12, color: l.color } : undefined,
            emphasis: { disabled: compact },
          })),
    }
    const series: object[] = [...option.series]
    if (percentileBand && !log && lines.length >= 3) {
      const lower = lines[1].data,
        upper = lines[2].data
      const common = {
        type: 'line',
        stack: 'percentile envelope',
        symbol: 'none',
        silent: true,
        lineStyle: { opacity: 0 },
        tooltip: { show: false },
        z: 1,
      }
      series.push(
        { ...common, data: lower },
        {
          ...common,
          data: upper.map(([t, v], i) => [
            t,
            v === null || lower[i][1] === null ? null : v - lower[i][1]!,
          ]),
          areaStyle: { color: '#b08edb', opacity: 0.18 },
        },
      )
    }
    chart.setOption({ ...option, series }, true)
  }, [lines, unit, log, compact, xLabel, bars, heat, area, xOffset, yOffset, percentileBand])
  useEffect(() => {
    if (cursor === undefined || !lines.length || !instance.current || heat) return
    instance.current.setOption({
      series: [
        {
          id: 's0',
          markLine: {
            silent: true,
            symbol: 'none',
            animation: false,
            lineStyle: { color: '#d6dde9', opacity: 0.5, width: 1, type: 'dashed' },
            label: { show: false },
            data: [{ xAxis: cursor }],
          },
        },
      ],
    })
  }, [cursor, lines, heat])
  return (
    <div
      ref={el}
      className={'chart ' + (compact ? 'mini' : '')}
      role="img"
      aria-label={label}
      data-chart={label}
    />
  )
}
export function chartDownload(node: HTMLElement) {
  const api = window.echarts as
    | (typeof window.echarts & {
        getInstanceByDom?: (el: HTMLElement) => ChartInstance | undefined
      })
    | undefined
  const chart = api?.getInstanceByDom?.(node)
  if (!chart) return
  const a = document.createElement('a')
  a.download = 'chaos-lab-chart.png'
  a.href = chart.getDataURL({ pixelRatio: 2, backgroundColor: '#0f141f' })
  a.click()
}
