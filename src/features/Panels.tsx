import { useState } from 'react'
import { app, useApp, useData, type Panel } from '../store'
import { me, kinds, areas } from '../domain/types'
import { localMode } from '../services/api'
import { exampleSpace, spaceLink } from '../services/space'
import { person, textMatch, who } from '../domain/utils'
import {
  Avatar,
  asset,
  Button,
  Check,
  Confirm,
  Empty,
  KindIcon,
  Modal,
  Search,
  Status,
  Tabs,
} from '../components/ui'
import { FileList } from '../components/Files'
import { Activity } from '../components/Activity'
import { areaIcons } from '../components/Shell'
import * as I from '../icons'

export default function Panels({ name }: { name: Panel }) {
  const { compact, pending } = useApp()
  const w = useData(),
    self = person(w, me)!
  const [search, set] = useState(''),
    [filter, view] = useState('全部')
  const [reset, confirm] = useState(false)
  const [messages, choose] = useState('全部动态')
  const close = () => app().show()
  const favorites = name === '收藏'
  const docs = name === '文档'
  const rows = w.items.filter(
    (i) =>
      (!favorites || i.following) &&
      (filter === '全部' || filter === i.kind) &&
      (textMatch(i, search) ||
        i.tickets.some((t) => t.id.toLowerCase().includes(search.trim().toLowerCase())) ||
        who(w, i.owner).includes(search.trim())),
  )
  const attachments = w.items.filter((i) => i.attachments.length > 0)
  const settings = (
    <Check checked={compact} onChange={(value) => useApp.setState({ compact: value })}>
      紧凑表格
    </Check>
  )
  const nav = (
    <div className="app-shortcuts">
      {areas.map((key) => {
        const Icon = areaIcons[key]
        return (
          <button key={key} onClick={() => app().go(key)}>
            <Icon size={21} />
            {key}
          </button>
        )
      })}
      <button onClick={() => app().show('帮助')}>
        <I.Question size={21} />
        帮助
      </button>
    </div>
  )
  const quick = (
    <div className="app-shortcuts">
      {kinds.map((k) => (
        <button key={k} onClick={() => app().edit({ kind: k })}>
          <KindIcon kind={k} />
          新建{k}
        </button>
      ))}
    </div>
  )
  const links = (
    <div className="wrap g12">
      {(['消息', '文档', '收藏', '个人资料', '关于项目', '帮助'] as Panel[]).map((label) => (
        <Button key={label} variant="link" onClick={() => app().show(label)}>
          {label}
        </Button>
      ))}
    </div>
  )
  return (
    <Modal
      title={name === '搜索' ? '全局搜索' : name === '项目切换' ? '基建项目' : docs ? '项目文档' : name}
      width={name === '搜索' ? 700 : 570}
      onClose={close}
    >
      <div className="dialog-body col g16 panel-body">
        {name === '搜索' || favorites ? (
          <>
            <Search autoFocus value={search} set={set} placeholder="搜索编号、名称、工单或负责人" />
            <Tabs kind="small" label="搜索范围" items={['全部', ...kinds]} value={filter} set={view} />
            <div className="panel-results">
              {rows.length ? (
                rows.map((i) => {
                  const t = search.trim()
                    ? i.tickets.find((t) =>
                        [t.name, t.id].some((v) =>
                          v.toLowerCase().includes(search.trim().toLowerCase()),
                        ),
                      )
                    : undefined
                  return (
                    <button
                      className="result-line row"
                      key={i.id}
                      onClick={() => app().detail(i.id, t?.id)}
                    >
                      <KindIcon kind={i.kind} />
                      <small className="muted">{i.id}</small>
                      <span className="ell grow">
                        {i.title}
                        {t && ' / ' + t.name}
                      </span>
                      <small className="muted">{who(w, i.owner)}</small>
                      <Status value={i.status} />
                    </button>
                  )
                })
              ) : (
                <Empty
                  title={favorites ? '没有符合条件的关注事项' : '没有找到相关事项'}
                  note={
                    favorites
                      ? '在详情底部点击「关注」后可在这里查看。'
                      : '试试搜索「工时」或「UI 验收」。'
                  }
                >
                  {search && (
                    <Button small variant="light" onClick={() => set('')}>
                      清空搜索
                    </Button>
                  )}
                </Empty>
              )}
            </div>
          </>
        ) : name === '消息' ? (
          <>
            <Tabs kind="small" items={['全部动态', '提醒', '评论']} value={messages} set={choose} />
            <Activity
              showItem
              logs={w.logs.filter(
                (l) =>
                  messages === '全部动态' || l.action === (messages === '提醒' ? 'remind' : 'comment'),
              )}
            />
          </>
        ) : docs ? (
          <>
            <h4 className="section-label">事项附件</h4>
            {attachments.length ? (
              attachments.map((i) => (
                <section key={i.id} className="col">
                  <button className="link ell" onClick={() => app().detail(i.id)}>
                    {i.id} {i.title}
                  </button>
                  <FileList files={i.attachments} />
                </section>
              ))
            ) : (
              <Empty title="暂无附件" note="新建或编辑事项时上传文件，保存后即可在这里预览。">
                <Button onClick={() => app().edit({ kind: '任务' })}>新建任务</Button>
              </Empty>
            )}
            <small className="muted">文件保存在本机浏览器中，请使用示例文件。</small>
          </>
        ) : name === '个人资料' ? (
          <>
            <div className="row g16 profile-block">
              <Avatar size={56} id={me} />
              <div className="col g4">
                <h2>{self.name}</h2>
                <span className="secondary">
                  {self.dept} · {self.group} · {self.role}
                </span>
              </div>
            </div>
            <div className="wrap">
              <Button onClick={() => app().go('工作台', { sub: '我的排期' })}>我的排期</Button>
              <Button onClick={() => app().go('工作台', { sub: '我关注的' })}>我关注的</Button>
              <Button onClick={() => app().go('设置')}>项目成员</Button>
            </div>
            {settings}
            {links}
          </>
        ) : name === '帮助' || name === '关于项目' ? (
          <>
            <div className="row g12">
              <img src={asset('project.png')} width={32} height={32} alt="" />
              <h2>小智协同</h2>
              <span className="status status-blue">
                {localMode() ? '本机演示' : exampleSpace() ? '案例空间' : '默认空间'}
              </span>
            </div>
            <p>
              「小智生态」中的项目协作工具，把线下协作流程整理成可复用的管线、任务与工单。每位成员在工作台处理自己的待办，项目负责人通过版本和人力排期跟进交付。
            </p>
            <h4 className="section-label">常用操作</h4>
            <div className="col quick-guide">
              <button onClick={() => app().detail('T32931')}>
                <I.CheckCircle />
                查看任务审核与工单流转
                <I.CaretRight />
              </button>
              <button onClick={() => app().go('管线')}>
                <I.FlowArrow />
                选择管线节点并下发任务
                <I.CaretRight />
              </button>
              <button onClick={() => app().go('版本', { v: 'v1' })}>
                <I.ChartPie />
                查看版本统计和变更记录
                <I.CaretRight />
              </button>
              <button onClick={() => app().go('人力')}>
                <I.CalendarDots />
                拖动排期，查看成员时间冲突
                <I.CaretRight />
              </button>
            </div>
            <div className="between wrap text-sm secondary">
              <span>全局搜索 Ctrl / ⌘ + K</span>
              <span>新建事项 Alt + N</span>
              {settings}
            </div>
            <div className="sep" />
            {import.meta.env.MODE === 'showcase' && (
              <div className="wrap g16 text-sm">
                <a className="link" href="./case.html" target="_blank" rel="noreferrer">
                  项目说明与操作示例 ↗
                </a>
                <a
                  className="link"
                  href="https://github.com/qq18380389890-glitch/xiaozhi-collab"
                  target="_blank"
                  rel="noreferrer"
                >
                  GitHub 仓库 ↗
                </a>
                <a className="link" href="./downloads/xiaozhi-source.zip" download>
                  下载项目源码
                </a>
                <a className="link" href="./downloads/xiaozhi-offline.zip" download>
                  下载离线版
                </a>
              </div>
            )}
            <h4 className="section-label">演示数据</h4>
            {location.protocol !== 'file:' && import.meta.env.VITE_LOCAL_DEMO !== '1' && (
              <p className="secondary text-sm">
                当前为{exampleSpace() ? '案例空间' : '默认空间'}，两个空间分别保存修改。{' '}
                <a
                  className="link"
                  href={spaceLink('#/workbench', !exampleSpace())}
                  target="_blank"
                  rel="noreferrer"
                >
                  {exampleSpace() ? '打开默认空间' : '打开新版案例空间'} ↗
                </a>
              </p>
            )}
            <p className="secondary text-sm">
              人物与项目内容均为示例。
              {localMode() ? '改动仅保存在此浏览器。' : '改动按浏览器隔离，距最后一次写入 14 天后过期。'}
              附件内容仅保存在本机。请勿填入业务机密、个人资料或真实项目文件。提醒只会出现在演示消息里。
            </p>
            <div className="wrap">
              <Button
                variant="light"
                disabled={pending}
                icon={I.ArrowCounterClockwise}
                onClick={() => confirm(true)}
              >
                重置演示数据
              </Button>
              {location.protocol !== 'file:' && import.meta.env.VITE_LOCAL_DEMO !== '1' && (
                <Button
                  variant="text"
                  onClick={() => {
                    const url = new URL(location.href)
                    url.hash = ''
                    if (localMode()) url.searchParams.delete('mode')
                    else url.searchParams.set('mode', 'local')
                    location.href = url.href
                  }}
                >
                  {localMode() ? '返回在线演示' : '切换至本机演示'}
                </Button>
              )}
            </div>
          </>
        ) : (
          <>
            {name !== '新增' && nav}
            {quick}
            {links}
          </>
        )}
      </div>
      {reset && (
        <Confirm
          danger
          title="重置演示数据"
          label="确认重置"
          onClose={() => confirm(false)}
          onConfirm={() => app().send({ type: 'reset' }, '已恢复初始演示数据')}
        >
          确认清除当前演示空间的修改和本机附件，恢复示例数据吗？其他访客的演示空间不受影响。
        </Confirm>
      )}
    </Modal>
  )
}
