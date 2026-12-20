import { useEffect, useState, type ReactNode } from 'react'
import { app, useApp, useData, toHash, type Panel } from '../store'
import { me, areas, type Area } from '../domain/types'
import { localMode, memoryOnly } from '../services/api'
import { who } from '../domain/utils'
import { asset, Avatar, Button, Dropdown, IconButton, Modal, cx } from './ui'
import * as I from '../icons'
export const areaIcons: Record<Area, I.Icon> = {
  工作台: I.House,
  管线: I.FlowArrow,
  任务: I.CheckCircle,
  缺陷: I.Bug,
  版本: I.Tag,
  人力: I.CalendarBlank,
  设置: I.Gear,
}
const rail: { name: string; icon: I.Icon; panel?: Panel; sub?: string }[] = [
  { name: '消息', icon: I.ChatCircleText, panel: '消息' },
  { name: '日历', icon: I.CalendarDots, sub: '我的排期' },
  { name: '项目', icon: I.SquaresFour },
  { name: '文档', icon: I.FileText, panel: '文档' },
  { name: '收藏', icon: I.Star, panel: '收藏' },
  { name: '应用', icon: I.Cube, panel: '应用' },
  { name: '待办', icon: I.Alarm, sub: '我的待办' },
]
function Rail() {
  return (
    <aside className="silo" aria-label="小智生态">
      <button className="profile" aria-label="个人资料" onClick={() => app().show('个人资料')}>
        <Avatar id={me} size={36} />
      </button>
      <nav>
        {rail.map(({ name, icon: Icon, panel, sub }) => (
          <button
            key={name}
            className={cx('silo-item', name === '项目' && 'is-active')}
            onClick={() => (panel ? app().show(panel) : app().go('工作台', { sub }))}
          >
            {name === '项目' ? (
              <img alt="" width="18" height="18" src={asset('project-active.png')} />
            ) : (
              <Icon size={22} weight="regular" />
            )}
            <span>{name}</span>
          </button>
        ))}
      </nav>
      <div className="silo-bottom">
        <button data-tip="快捷操作" aria-label="快捷操作" onClick={() => app().show('快捷操作')}>
          <img src={asset('launch.png')} width="31" height="31" alt="" />
        </button>
        <IconButton icon={I.GearSix} size={21} label="项目设置" onClick={() => app().go('设置')} />
      </div>
    </aside>
  )
}
export function toggleSide() {
  if (window.matchMedia('(max-width: 930px)').matches)
    useApp.setState((s) => ({ mobileSide: !s.mobileSide }))
  else useApp.setState((s) => ({ collapsed: !s.collapsed }))
}
export function Split({
  sidebar,
  children,
  narrow = false,
  className,
}: {
  sidebar: ReactNode
  children: ReactNode
  narrow?: boolean
  className?: string
}) {
  const { collapsed, mobileSide } = useApp()
  return (
    <div className={cx('workspace', narrow && 'narrow', collapsed && 'hide-side', className)}>
      {sidebar && <aside className="panel subnav">{sidebar}</aside>}
      {sidebar && mobileSide && (
        <Modal
          title="导航"
          drawer
          width={270}
          onClose={() => useApp.setState({ mobileSide: false })}
          className="nav-dialog"
        >
          <div className="subnav">{sidebar}</div>
        </Modal>
      )}
      {children}
    </div>
  )
}
function NavLink({ name, current }: { name: Area; current: Area }) {
  const Icon = areaIcons[name]
  return (
    <a
      href={toHash({ area: name })}
      aria-current={current === name ? 'page' : undefined}
      onClick={(e) => {
        if (!e.ctrlKey && !e.metaKey) {
          e.preventDefault()
          app().go(name)
        }
      }}
    >
      <Icon size={16} weight={current === name ? 'regular' : 'regular'} />
      <span>{name}</span>
    </a>
  )
}
export function Shell({ children }: { children: ReactNode }) {
  const data = useData()
  const { route, compact, collapsed } = useApp()
  const [full, setFull] = useState(!!document.fullscreenElement)
  useEffect(() => {
    const fs = () => setFull(!!document.fullscreenElement)
    const shortcuts = (e: KeyboardEvent) => {
      if (
        (e.metaKey || e.ctrlKey) &&
        ['k', 'f'].includes(e.key.toLowerCase()) &&
        !app().form &&
        !app().action
      ) {
        e.preventDefault()
        app().show('搜索')
      }
      if (e.altKey && e.key.toLowerCase() === 'n' && !app().form && !app().panel && !app().action) {
        e.preventDefault()
        app().edit({ kind: app().route.area === '缺陷' ? '缺陷' : '任务' })
      }
    }
    document.addEventListener('fullscreenchange', fs)
    document.addEventListener('keydown', shortcuts)
    return () => {
      document.removeEventListener('fullscreenchange', fs)
      document.removeEventListener('keydown', shortcuts)
    }
  }, [])
  const maximize = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      app().notify('此浏览器不支持全屏，可使用窗口最大化', 'info')
    }
  }
  return (
    <div className={cx('shell', compact && 'dense')}>
      <Rail />
      <div className="surface">
        <header className="window-line">
          <IconButton
            className="mobile-nav"
            icon={route.area === '人力' || route.area === '设置' ? I.SquaresFour : I.List}
            label="打开导航"
            onClick={() =>
              route.area === '人力' || route.area === '设置' ? app().show('应用') : toggleSide()
            }
          />
          <button className="mobile-project row" onClick={() => app().show('项目切换')}>
            <img alt="" width={22} height={22} src={asset('project.png')} />
            <b>基建项目</b>
          </button>
          <button
            className="global-search"
            onClick={() => app().show('搜索')}
            aria-label="全局搜索"
            data-tip="搜索任务、缺陷、管线（Ctrl + F / Ctrl + K）"
          >
            <I.MagnifyingGlass size={16} />
            <span>Ctrl+F搜索</span>
          </button>
          <Dropdown
            width={175}
            items={[
              {
                label: '新建任务',
                icon: I.CheckCircle,
                onClick: () => app().edit({ kind: '任务', pickType: true }),
              },
              { label: '新建缺陷', icon: I.Bug, onClick: () => app().edit({ kind: '缺陷' }) },
              {
                label: '新建管线实例',
                icon: I.FlowArrow,
                onClick: () => app().edit({ kind: '管线实例' }),
              },
              { label: '新建反馈', icon: I.ClipboardText, onClick: () => app().edit({ kind: '反馈' }) },
            ]}
          >
            <IconButton className="quick-add" icon={I.Plus} label="快速新建" />
          </Dropdown>
          {localMode() && (
            <small className="local-mode">{memoryOnly() ? '临时演示 · 刷新后重置' : '本机演示'}</small>
          )}
          <div className="window-actions push">
            <IconButton
              className="on-small"
              icon={I.Question}
              label="帮助"
              onClick={() => app().show('帮助')}
            />
            <IconButton
              className="on-small"
              icon={I.Gear}
              label="设置"
              onClick={() => app().go('设置')}
            />
            <button
              className="on-small"
              aria-label={who(data, me)}
              onClick={() => app().show('个人资料')}
            >
              <Avatar id={me} size={28} />
            </button>
            <IconButton
              className="on-wide"
              icon={collapsed ? I.Sidebar : I.Minus}
              label={collapsed ? '展开侧栏' : '收起侧栏'}
              onClick={toggleSide}
            />
            <IconButton
              className="on-wide"
              icon={full ? I.CornersIn : I.Square}
              label={full ? '退出全屏' : '进入全屏'}
              onClick={maximize}
            />
            <IconButton
              className="on-wide close-workspace"
              icon={I.X}
              label="关闭当前视图，返回工作台"
              onClick={() => {
                useApp.setState({ collapsed: false })
                app().go('工作台')
              }}
            />
          </div>
        </header>
        <div className="project-nav">
          <Dropdown
            width={198}
            items={[
              {
                label: '基建项目',
                active: true,
                icon: I.SquaresFour,
                onClick: () => app().go('工作台'),
              },
              'line',
              { label: '项目成员', icon: I.Users, onClick: () => app().go('设置') },
              { label: '关于小智协同', icon: I.Info, onClick: () => app().show('关于项目') },
            ]}
          >
            <button className="project-title">
              <img src={asset('project.png')} alt="" width={24} height={24} />
              <strong>基建项目</strong>
              <I.CaretRight size={9} weight="fill" />
            </button>
          </Dropdown>
          <nav className="main-nav" aria-label="项目导航">
            {areas.slice(0, -1).map((a) => (
              <NavLink key={a} name={a} current={route.area} />
            ))}
          </nav>
          <div className="tools">
            {route.area === '设置' && (route.sub === '字段管理' || route.sub === '版本模版配置') ? (
              <div className="row settings-mode">
                <strong>设置</strong>
                <IconButton
                  icon={I.X}
                  variant="plain"
                  size={18}
                  label="关闭设置，回到工作台"
                  onClick={() => app().go('工作台')}
                />
              </div>
            ) : (
              <>
                <button type="button" onClick={() => app().show('帮助')}>
                  <I.Question size={16} />
                  帮助
                </button>
                <NavLink name="设置" current={route.area} />
              </>
            )}
          </div>
        </div>
        <main className="main-area">{children}</main>
      </div>
    </div>
  )
}
export function SideTitle({
  title,
  action,
  collapse = toggleSide,
}: {
  title: string
  action?: ReactNode
  collapse?: () => void
}) {
  return (
    <div className="side-title">
      <button data-tip="收起视图列表" aria-label={'收起' + title} className="row" onClick={collapse}>
        <I.TextIndent size={18} />
        <strong>{title}</strong>
      </button>
      {action}
    </div>
  )
}
export function RecoverSide() {
  const hide = useApp((s) => s.collapsed)
  return hide ? (
    <IconButton icon={I.Sidebar} label="显示侧栏" onClick={toggleSide} className="recover-side" />
  ) : null
}
export function AppFeedback() {
  const { toast, conflict, pending, loading, load, error, data } = useApp()
  const dismiss = () => {
    if (!loading) useApp.setState({ conflict: false, error: undefined })
  }
  async function reload() {
    await load()
    if (!app().error) useApp.setState({ form: undefined, action: undefined, panel: undefined })
  }
  const Icon =
    toast?.status === 'error' ? I.WarningCircle : toast?.status === 'info' ? I.Info : I.CheckCircle
  return (
    <>
      {toast && (
        <div
          key={toast.time}
          className={cx('toast', toast.status)}
          role={toast.status === 'error' ? 'alert' : 'status'}
        >
          <Icon size={17} weight="fill" />
          {toast.message}
        </div>
      )}
      {pending && (
        <div role="status" className="saving">
          正在保存…
        </div>
      )}
      {data && (conflict || error) && (
        <Modal
          title="同步最新数据"
          width={450}
          onClose={dismiss}
          footer={
            <>
              <Button disabled={loading} onClick={dismiss}>
                返回检查
              </Button>
              <Button busy={loading} variant="primary" onClick={reload}>
                重新加载
              </Button>
            </>
          }
        >
          <div className="dialog-body confirm-body col g12">
            <p role="alert">{error || '演示数据已在其他页面更新，或会话已过期。本次改动还没有保存。'}</p>
            <p className="secondary">重新加载会关闭编辑窗口。若要保留刚才填写的内容，请先返回复制。</p>
          </div>
        </Modal>
      )}
    </>
  )
}
