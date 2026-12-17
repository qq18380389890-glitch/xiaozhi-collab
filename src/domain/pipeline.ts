import type { Pipeline, PipelineStep, Ticket } from './types'
import { addDays } from './utils'
export const roleColors = ['#08a52c', '#9368ff', '#447eed', '#ed722c', '#df4d6c', '#009da0']
export const pipelineDays = (p: Pipeline) => p.stages.reduce((n, s) => n + s.days, 0)
export const rolesOf = (p: Pipeline) => [...new Set(p.steps.map((t) => t.role))]
export const firstDay = (p: Pipeline, k: number) => p.stages.slice(0, k).reduce((n, s) => n + s.days, 0)
export function stepRange(p: Pipeline, step: PipelineStep, start: string) {
  const date = addDays(firstDay(p, step.stage) + step.offset, start)
  return { start: date, end: addDays(step.days - 1, date) }
}
export function stageTickets(p: Pipeline, owner: string, start: string): Ticket[] {
  return p.stages.map((stage, index) => {
    const from = addDays(firstDay(p, index), start)
    return {
      id: 'stage' + index,
      name: stage.name,
      owner,
      planned: p.steps.filter((s) => s.stage === index).reduce((sum, t) => sum + t.days * 8, 0),
      actual: 0,
      check: false,
      start: from,
      end: addDays(stage.days - 1, from),
    }
  })
}
type Slot = { step: PipelineStep; index: number; row: number }
// Allocate one lane per concurrent task. Offsets are zero-based and end dates are inclusive.
export function arrangeSteps(p: Pipeline, role: string) {
  const slots: Slot[] = []
  p.stages.forEach((_, stage) => {
    const ends: number[] = []
    p.steps
      .map((step, index) => ({ step, index }))
      .filter((x) => x.step.role === role && x.step.stage === stage)
      .sort((a, b) => a.step.offset - b.step.offset)
      .forEach(({ step, index }) => {
        const free = ends.findIndex((end) => end <= step.offset)
        const row = free === -1 ? ends.length : free
        ends[row] = step.offset + step.days
        slots.push({ step, index, row })
      })
  })
  return { slots, height: Math.max(1, ...slots.map((x) => x.row + 1)) * 31 + 9 }
}
