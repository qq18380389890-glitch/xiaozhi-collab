import { create } from 'zustand'
import type { Area, Workspace, Command, Issue, Kind, Ticket, Result } from './domain/types'
import { areas } from './domain/types'
import { request, ApiError } from './services/api'
import { fileRefs } from './domain/attachments'
import { clearFiles } from './services/files'

export const slugs = ['workbench', 'pipelines', 'tasks', 'bugs', 'versions', 'schedule', 'settings']
export type Panel =
  | '消息'
  | '文档'
  | '收藏'
  | '应用'
  | '帮助'
  | '搜索'
  | '个人资料'
  | '新增'
  | '快捷操作'
  | '关于项目'
  | '项目切换'
export type FormIntent = {
  kind: Kind
  parent?: string
  version?: string
  linkedTo?: string
  edit?: string
  copy?: string
  template?: string
  pickType?: boolean
}
export type Route = { area: Area; id?: string; v?: string; sub?: string; work?: string }
function readRoute(): Route {
  const [name, params] = location.hash.replace(/^#\/?/, '').split('?')
  const sp = new URLSearchParams(params)
  return {
    area: areas[slugs.indexOf(name)] || '工作台',
    id: sp.get('id') || undefined,
    v: sp.get('v') || undefined,
    sub: sp.get('sub') || undefined,
    work: sp.get('work') || undefined,
  }
}
export function toHash(r: Route) {
  const query = new URLSearchParams()
  for (const k of ['id', 'v', 'sub', 'work'] as const) {
    const val = r[k]
    if (val) query.set(k, val)
  }
  return '#/' + slugs[areas.indexOf(r.area)] + (query.size ? '?' + query : '')
}
type Toast = { message: string; status: 'success' | 'error' | 'info'; time: number }
type Store = {
  data?: Workspace
  loading: boolean
  error?: string
  pending: boolean
  toast?: Toast
  conflict: boolean
  route: Route
  opened: string[]
  panel?: Panel
  form?: FormIntent
  collapsed: boolean
  mobileSide: boolean
  compact: boolean
  action?: {
    ticket?: string
    id: string
    mode: 'advance' | 'reject' | 'remind' | 'reopen' | 'pause'
    output?: string
  }
  go: (area: Area, opts?: Omit<Route, 'area'>) => void
  detail: (id?: string, ticket?: string) => void
  show: (p?: Panel) => void
  edit: (form?: FormIntent) => void
  handle: (a?: Store['action']) => void
  send: (cmd: Command, message?: string) => Promise<Result | undefined>
  load: () => Promise<void>
  notify: (msg: string, status?: Toast['status']) => void
}
let toastId = 0
let seq = 0
function note(err: unknown) {
  return err instanceof Error ? err.message : '操作失败，请稍后重试'
}
const start = readRoute()
function remember(ids: string[], id?: string) {
  return !id || ids.includes(id) ? ids : [...ids.slice(-7), id]
}
export const useApp = create<Store>((set, get) => ({
  loading: true,
  pending: false,
  conflict: false,
  route: start,
  opened: start.id ? [start.id] : [],
  collapsed: false,
  mobileSide: false,
  compact: false,
  notify(message, status = 'success') {
    const time = ++toastId
    set({ toast: { message, status, time } })
    window.setTimeout(
      () => {
        if (get().toast?.time === time) set({ toast: undefined })
      },
      status === 'error' ? 5100 : 2600,
    )
  },
  async load() {
    const id = ++seq
    set({ loading: true, error: undefined })
    try {
      const { workspace } = await request()
      if (id === seq) set({ data: workspace, loading: false, conflict: false })
    } catch (e) {
      if (id === seq) set({ loading: false, error: note(e) })
    }
  },
  async send(command, message) {
    if (get().pending || !get().data) {
      get().notify('正在保存，请稍候', 'info')
      return
    }
    set({ pending: true })
    try {
      const previous = get().data!
      const result = await request(previous.rev, command)
      seq++
      set({ data: result.workspace, conflict: false, error: undefined, loading: false })
      if (message) get().notify(message)
      if (command.type === 'reset') {
        get().go('工作台')
        set({ opened: [], form: undefined, action: undefined, compact: false, collapsed: false })
      }
      const nextFiles = fileRefs(result.workspace)
      void clearFiles([...fileRefs(previous)].filter((id) => !nextFiles.has(id))).catch(() =>
        get().notify('已保存，请在浏览器设置中清除残留附件', 'info'),
      )
      return result
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) set({ conflict: true })
      get().notify(note(e), 'error')
    } finally {
      set({ pending: false })
    }
  },
  go(area, opts = {}) {
    const route = { area, ...opts }
    if (toHash(route) !== location.hash) history.pushState(null, '', toHash(route))
    set({ route, panel: undefined, mobileSide: false, opened: remember(get().opened, route.id) })
  },
  detail(id, work) {
    const route = { ...get().route, id, work }
    if (toHash(route) !== location.hash) {
      const method = !id || get().route.id ? 'replaceState' : 'pushState'
      history[method](null, '', toHash(route))
    }
    set({ route, panel: undefined, opened: remember(get().opened, id), mobileSide: false })
  },
  edit: (form) => set({ form, panel: undefined, mobileSide: false }),
  show: (panel) => set({ panel, mobileSide: false }),
  handle: (action) => set({ action }),
}))
export function listenNavigation() {
  const nav = () => {
    const route = readRoute()
    useApp.setState((s) => ({
      route,
      panel: undefined,
      action: undefined,
      form: undefined,
      mobileSide: false,
      opened: remember(s.opened, route.id),
    }))
  }
  window.addEventListener('popstate', nav)
  window.addEventListener('hashchange', nav)
  return () => {
    window.removeEventListener('popstate', nav)
    window.removeEventListener('hashchange', nav)
  }
}
export const app = useApp.getState
export const useData = () => useApp((s) => s.data!)
export function openItem(i: Issue, t?: Ticket) {
  app().detail(i.id, t?.id)
}
