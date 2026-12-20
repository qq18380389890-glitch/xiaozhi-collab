import dayjs from 'dayjs'
import type { Log } from '../domain/types'
import { who } from '../domain/utils'
import { app, useData } from '../store'
import { FileTiles } from './Files'
import { ActivityText } from './Conversation'
import { Avatar, Empty } from './ui'
import * as I from '../icons'
export function Activity({ logs, showItem = false }: { logs: Log[]; showItem?: boolean }) {
  const w = useData()
  if (!logs.length) return <Empty title="暂无动态" />
  return (
    <div className="activity-feed">
      {logs.map((log) => {
        const item = w.items.find((i) => i.id === log.target)
        const version = w.versions.find((v) => v.id === log.target)
        const Icon =
          log.action === 'remind'
            ? I.BellRinging
            : log.action === 'comment'
              ? I.ChatCircleText
              : log.action === 'scope'
                ? I.ArrowRight
                : I.ClockCounterClockwise
        return (
          <article className="row g12" key={log.id}>
            <Avatar id={log.actor} size={32} />
            <div className="col grow g4">
              <div className="row">
                <strong>{who(w, log.actor)}</strong>
                <Icon className="muted" size={15} />
                <small className="muted">{dayjs(log.at).format('YYYY/MM/DD HH:mm')}</small>
              </div>
              <ActivityText text={log.text} />
              {log.attachments && <FileTiles files={log.attachments} />}
              {showItem && item && (
                <button className="link ell" onClick={() => app().detail(item.id)}>
                  {item.id} {item.title}
                </button>
              )}
              {showItem && version && (
                <button className="link ell" onClick={() => app().go('版本', { v: version.id })}>
                  {version.name}
                </button>
              )}
            </div>
          </article>
        )
      })}
    </div>
  )
}
