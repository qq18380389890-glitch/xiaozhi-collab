import { Component, type ReactNode, useEffect } from 'react'
import { app, listenNavigation, useApp } from './store'
import { AppFeedback, Shell } from './components/Shell'
import { asset, Button, Loader } from './components/ui'
import Workbench from './features/Workbench'
import { Schedule } from './features/Schedule'
import './styles/base.css'
import './styles/shell.css'
import './styles/grid.css'
import './styles/schedule.css'
import './styles/tracker.css'
import './styles/forms.css'
import './styles/detail.css'
import './styles/pipelines.css'
import './styles/versions.css'
import './styles/settings.css'
import './styles/panels.css'
import Panels from './features/Panels'
import Settings from './features/Settings'
import Versions from './features/Versions'
import Pipelines, { PipelineForm } from './features/Pipelines'
import Detail from './features/Detail'
import { ActionDialog } from './features/ActionDialog'
import IssueForm from './features/IssueForm'
import { Tracker } from './features/Tracker'
function Boot({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div className="boot">
      <div className="panel">
        <img src={asset('project.png')} alt="" />
        <h1>小智协同</h1>
        <p role="alert">{message}</p>
        <div className="wrap">
          <Button variant="primary" onClick={retry}>
            重新加载
          </Button>
          <Button
            onClick={() => {
              const url = new URL(location.href)
              url.searchParams.set('mode', 'local')
              location.href = url.href
            }}
          >
            使用本机演示
          </Button>
        </div>
      </div>
    </div>
  )
}
class Boundary extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError() {
    return { broken: true }
  }
  render() {
    return this.state.broken ? (
      <Boot
        message="这个视图未能正常加载，已保存的数据不受影响。"
        retry={() => {
          location.hash = '#/workbench'
          location.reload()
        }}
      />
    ) : (
      this.props.children
    )
  }
}
export function App() {
  const { route, data, error, form, action, panel } = useApp()
  useEffect(() => {
    const stop = listenNavigation()
    void app().load()
    return stop
  }, [])
  useEffect(() => {
    document.title = route.area + ' · 小智协同'
  }, [route.area])
  if (!data)
    return error ? (
      <Boot message={error} retry={app().load} />
    ) : (
      <div className="boot">
        <Loader label="正在载入工作台…" />
      </div>
    )
  const target = action && data.items.find((x) => x.id === action.id)
  return (
    <Boundary>
      <Shell>
        {route.area === '设置' ? (
          <Settings />
        ) : route.area === '版本' ? (
          <Versions />
        ) : route.area === '管线' ? (
          <Pipelines key={route.sub} />
        ) : route.area === '任务' || route.area === '缺陷' ? (
          <Tracker kind={route.area} />
        ) : route.area === '人力' ? (
          <div className="workspace">
            <Schedule />
          </div>
        ) : (
          <Workbench key={route.sub} />
        )}
      </Shell>
      {route.id && <Detail id={route.id} />}
      {form?.kind === '管线实例' ? (
        <PipelineForm intent={form} />
      ) : (
        form && <IssueForm intent={form} />
      )}{' '}
      {action && target && <ActionDialog issue={target} mode={action.mode} />}
      {panel && <Panels key={panel} name={panel} />}
      <AppFeedback />
    </Boundary>
  )
}
