import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import dayjs from 'dayjs'
import { commentTextLimit, me, type Issue, type Log } from '../domain/types'
import { who } from '../domain/utils'
import { app, useApp, useData } from '../store'
import { accept, commentLimit } from '../domain/attachments'
import {
  Avatar,
  Button,
  cx,
  Confirm,
  Dropdown,
  Empty,
  IconButton,
  limitedTextArea,
  Person,
  Select,
  Tabs,
} from './ui'
import { FileTiles, useDraftFiles } from './Files'
import * as I from '../icons'
const channels = ['全部动态', '评论留言', '操作日志'] as const
type Channel = (typeof channels)[number]
type Target = { op: 'reply' | 'edit'; log: Log }
function summary(log: Log) {
  return [
    log.text,
    ...(log.attachments || []).map((f) => (f.mime.startsWith('image/') ? '[图片]' : '[' + f.name + ']')),
  ]
    .filter(Boolean)
    .join(' ')
}
export function ActivityText({ text }: { text: string }) {
  const { members } = useData()
  return (
    <p className="break">
      {text.split(/(@[^\s@]+)/).map((part, j) =>
        part.startsWith('@') && members.some((m) => m.name === part.slice(1)) ? (
          <span key={j} className="blue">
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </p>
  )
}
function Composer({
  issue,
  work,
  target,
  cancel,
  posted,
}: {
  issue: Issue
  work?: string
  target?: Target
  cancel: () => void
  posted: () => void
}) {
  const w = useData(),
    pending = useApp((s) => s.pending)
  const initial = target?.op === 'edit' ? target.log : undefined
  const [active, activate] = useState(!!target),
    [text, set] = useState(initial?.text || '')
  const [mention, lookup] = useState<{ start: number; end: number; query: string }>(),
    [cursor, point] = useState(0)
  const files = useDraftFiles(initial?.attachments || [], commentLimit)
  const listId = useId()
  const input = useRef<HTMLTextAreaElement>(null),
    picker = useRef<HTMLInputElement>(null),
    list = useRef<HTMLDivElement>(null)
  const members = w.members.filter(
    (m) =>
      !m.removed &&
      (!mention ||
        [m.name, m.dept, m.group, m.id === me ? '自己 当前账号' : '']
          .join(' ')
          .toLowerCase()
          .includes(mention.query.toLowerCase())),
  )
  useEffect(() => {
    if (target) input.current?.focus()
  }, [target])
  useLayoutEffect(() => {
    const field = input.current,
      panel = list.current,
      box = panel?.parentElement
    const scroller = field?.parentElement
    if (!mention || !panel || !box || !field || !scroller) return
    const align = () => {
      const top = field.getBoundingClientRect().top
      panel.style.bottom = Math.max(0, box.getBoundingClientRect().bottom - top + 3) + 'px'
      panel.style.maxHeight = 'min(240px, 40vh, ' + Math.max(52, top - 12) + 'px)'
    }
    const watcher = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(align)
    watcher?.observe(box)
    watcher?.observe(field)
    scroller.addEventListener('scroll', align)
    window.addEventListener('resize', align)
    align()
    return () => {
      watcher?.disconnect()
      scroller.removeEventListener('scroll', align)
      window.removeEventListener('resize', align)
    }
  }, [mention])
  useEffect(() => {
    if (mention) list.current?.children[cursor]?.scrollIntoView?.({ block: 'nearest' })
  }, [mention, cursor])
  const disabled = pending || !!files.progress
  function update(value: string, pos: number) {
    activate(true)
    set(value)
    const result = value.slice(0, pos).match(/@([^\s@]{0,24})$/)
    lookup(result ? { start: pos - result[0].length, end: pos, query: result[1] } : undefined)
    point(0)
  }
  const caret = useRef<number | null>(null)
  useLayoutEffect(() => {
    const pos = caret.current
    if (pos === null) return
    caret.current = null
    input.current?.focus()
    input.current?.setSelectionRange(pos, pos)
  })
  function insert(str: string, start: number, end: number) {
    const value = text.slice(0, start) + str + text.slice(end)
    if (value.length > commentTextLimit) {
      app().notify('评论最多 ' + commentTextLimit + ' 字', 'info')
      return
    }
    const pos = start + str.length
    caret.current = pos
    update(value, pos)
  }
  function choose(index: number) {
    if (mention && members[index]) insert('@' + members[index].name + ' ', mention.start, mention.end)
  }
  function upload(image = false) {
    activate(true)
    if (!picker.current) return
    picker.current.accept = image ? 'image/png,image/jpeg,image/webp' : accept
    picker.current.click()
  }
  function add(list: FileList | null) {
    if (!list?.length || disabled) return
    activate(true)
    void files.add(Array.from(list))
  }
  async function send() {
    if (disabled || (!text.trim() && !files.files.length)) return
    const payload = { text: text.trim(), attachments: files.files }
    const result = await app().send(
      initial
        ? { type: 'reviseComment', id: initial.id, ...payload }
        : {
            type: 'comment',
            ids: [issue.id],
            work: target?.log.work ?? work,
            replyTo: target?.log.id,
            ...payload,
          },
      initial ? '评论已更新' : '评论已发布',
    )
    if (result) {
      files.commit()
      posted()
    }
  }
  function keyboard(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.nativeEvent.isComposing) return
    if (mention) {
      if (e.key === 'Escape') {
        e.preventDefault()
        lookup(undefined)
        return
      }
      if (members.length && ['ArrowUp', 'ArrowDown', 'Enter'].includes(e.key)) {
        e.preventDefault()
        if (e.key === 'Enter') choose(cursor)
        else point((cursor + (e.key === 'ArrowDown' ? 1 : -1) + members.length) % members.length)
        return
      }
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault()
      void send()
    }
  }
  const menu = (
    <Dropdown
      align={active ? 'start' : 'end'}
      side="top"
      width={112}
      items={[
        { label: '上传图片', icon: I.Image, onClick: () => upload(true) },
        { label: '上传附件', icon: I.Paperclip, onClick: () => upload() },
      ]}
    >
      <IconButton
        icon={I.PlusCircle}
        size={20}
        small
        disabled={disabled || files.files.length >= commentLimit}
        label="添加评论附件"
      />
    </Dropdown>
  )
  return (
    <div className="discussion row g12">
      <Avatar id={me} />
      <input
        ref={picker}
        className="sr"
        tabIndex={-1}
        aria-label="选择评论文件"
        type="file"
        multiple
        accept={accept}
        onChange={(e) => {
          add(e.currentTarget.files)
          e.currentTarget.value = ''
        }}
      />
      <div
        className={cx('compose grow', active && 'active')}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          add(e.dataTransfer.files)
        }}
      >
        {target && (
          <div className="reply-strip row">
            <span className="grow ell">
              {who(w, target.log.actor)}：{summary(target.log)}
            </span>
            <IconButton
              small
              label={initial ? '退出编辑评论' : '取消回复'}
              icon={I.XCircle}
              disabled={disabled}
              onClick={cancel}
            />
          </div>
        )}
        <div className="compose-main">
          <FileTiles editing files={files.files} remove={disabled ? undefined : files.remove} />
          {files.progress && (
            <div className="row">
              <small className="grow ell">{files.progress.name}</small>
              <progress max="100" value={files.progress.n} />
            </div>
          )}
          {files.error && (
            <small role="alert" className="red break">
              {files.error}
            </small>
          )}
          <textarea
            data-escape={mention ? 'local' : undefined}
            aria-label="输入评论"
            aria-autocomplete="list"
            aria-controls={mention ? listId : undefined}
            aria-activedescendant={mention && members[cursor] ? listId + '-' + cursor : undefined}
            ref={input}
            rows={active ? Math.min(3, text.split('\n').length + Math.floor(text.length / 43)) : 1}
            value={text}
            {...limitedTextArea(commentTextLimit, update, add)}
            placeholder={target?.op === 'reply' ? '回复 ' + who(w, target.log.actor) : '请输入评论'}
            onKeyDown={keyboard}
            onFocus={() => activate(true)}
            onBlur={() => lookup(undefined)}
          />
          {active && (
            <small className="compose-count muted">
              {text.length}/{commentTextLimit}
            </small>
          )}
        </div>
        {active ? (
          <div className="compose-actions row g4">
            <IconButton
              label="提及成员"
              icon={I.At}
              size={20}
              small
              onClick={() =>
                insert(
                  '@',
                  input.current?.selectionStart ?? text.length,
                  input.current?.selectionEnd ?? text.length,
                )
              }
            />
            {menu}
            <Button className="push" small onClick={cancel} disabled={disabled}>
              取消
            </Button>
            <Button
              variant="primary"
              small
              title="Ctrl / Cmd + Enter"
              disabled={disabled || (!text.trim() && !files.files.length)}
              onClick={send}
            >
              {initial ? '编辑完成' : '发送'}
            </Button>
          </div>
        ) : (
          menu
        )}
        {mention && (
          <div
            className="mention-list flyout"
            id={listId}
            ref={list}
            role="listbox"
            aria-label="提及项目成员"
            onMouseDown={(e) => e.preventDefault()}
          >
            {members.map((m, k) => (
              <button
                key={m.id}
                id={listId + '-' + k}
                type="button"
                className="row"
                tabIndex={-1}
                role="option"
                aria-selected={cursor === k}
                onPointerMove={(e) => {
                  if (e.pointerType !== 'touch') point(k)
                }}
                onClick={() => choose(k)}
              >
                <Avatar id={m.id} />
                {m.id === me ? '自己（当前账号）' : m.name}
              </button>
            ))}
            {!members.length && <div className="center muted">未找到匹配的成员</div>}
          </div>
        )}
      </div>
    </div>
  )
}
function Timeline({
  issue,
  logs,
  act,
  channel,
}: {
  issue: Issue
  logs: Log[]
  act: (target: Target) => void
  channel: Channel
}) {
  const w = useData()
  const [source, filter] = useState(''),
    [author, by] = useState(''),
    [kind, limitTo] = useState(''),
    [count, more] = useState(10)
  const [deleting, confirm] = useState<Log>()
  const comments = channel === '评论留言'
  const entries = logs.filter((l) => channel === '全部动态' || (l.action === 'comment') === comments)
  const filtered = entries.filter(
    (l) =>
      (!source || (source === '工单') === !!l.work) &&
      (!author || l.actor === author) &&
      (!kind ||
        (kind === '提及我的'
          ? l.text.includes('@' + who(w, me))
          : kind === '含附件'
            ? !!l.attachments?.length
            : !!l.replyTo)),
  )
  const role = comments ? '评论人' : '操作人'
  return (
    <>
      {channel !== '全部动态' && (
        <div className="wrap g16 activity-select">
          <Select
            label="来源"
            emptyLabel="来源"
            minWidth={144}
            value={source}
            onChange={filter}
            options={[{ label: '全部来源', value: '' }, issue.kind, '工单']}
          />
          <Select
            label={role}
            emptyLabel={role}
            minWidth={168}
            value={author}
            onChange={by}
            options={[
              { label: '全部' + role, value: '' },
              ...Array.from(new Set(entries.map((l) => l.actor))).map((id) => ({
                label: who(w, id),
                value: id,
                icon: <Avatar id={id} size={22} />,
              })),
            ]}
          />
          {comments && (
            <Select
              label="评论筛选"
              emptyLabel="评论筛选"
              minWidth={150}
              value={kind}
              onChange={limitTo}
              options={[{ label: '全部评论', value: '' }, '提及我的', '含附件', '回复']}
            />
          )}
        </div>
      )}
      {filtered.length > count && (
        <button className="link text-sm" onClick={() => more(count + 20)}>
          查看更多({filtered.length - count})
        </button>
      )}
      {!filtered.length && <Empty title="暂无动态" />}
      {filtered.slice(0, count).map((l) => {
        const ticket = issue.tickets.find((t) => t.id === l.work)
        const reply = logs.find((r) => r.id === l.replyTo)
        const mine = l.action === 'comment' && l.actor === me
        return (
          <article className="timeline-item row" key={l.id}>
            {l.action === 'comment' ? (
              <Avatar id={l.actor} />
            ) : (
              <span className="event-symbol center">
                <I.ClipboardText weight="fill" size={16} />
              </span>
            )}
            <div className="grow col g4">
              <div className="row text-sm">
                <span>{who(w, l.actor)}</span>
                <span className="muted">|</span>
                <time
                  dateTime={l.at}
                  data-tip={dayjs(l.at).format('YYYY/MM/DD HH:mm:ss')}
                  className="muted"
                >
                  {dayjs(l.at).format(dayjs(l.at).isSame(dayjs(), 'day') ? 'HH:mm' : 'MM/DD HH:mm')}
                </time>
                {l.editedAt && (
                  <small className="muted">已编辑 {dayjs(l.editedAt).format('MM/DD HH:mm')}</small>
                )}
              </div>
              <ActivityText text={l.text} />
              <FileTiles files={l.attachments || []} />
              {l.replyTo && (
                <div className="timeline-quote">
                  {reply ? who(w, reply.actor) + '：' + summary(reply) : '原动态已删除或过期'}
                </div>
              )}
              {ticket && (
                <button className="muted ell" onClick={() => app().detail(issue.id, ticket.id)}>
                  【{ticket.name}】{issue.title}
                </button>
              )}
            </div>
            <div className="timeline-options row">
              <IconButton
                small
                icon={I.ChatCircleText}
                label="回复"
                onClick={() => act({ op: 'reply', log: l })}
              />
              {mine && (
                <>
                  <span className="vline" />
                  <IconButton
                    small
                    icon={I.PencilSimpleLine}
                    label="编辑评论"
                    onClick={() => act({ op: 'edit', log: l })}
                  />
                  <span className="vline" />
                  <IconButton small icon={I.Trash} label="删除评论" onClick={() => confirm(l)} />
                </>
              )}
            </div>
          </article>
        )
      })}
      {deleting && (
        <Confirm
          danger
          title="删除评论"
          label="删除"
          onClose={() => confirm(undefined)}
          onConfirm={async () => {
            if (await app().send({ type: 'removeComment', id: deleting.id }, '评论已删除'))
              confirm(undefined)
          }}
        >
          确定删除这条评论及其附件吗？删除后无法恢复。
          <div className="timeline-quote">{summary(deleting)}</div>
        </Confirm>
      )}
    </>
  )
}
export function Conversation({
  issue,
  work,
  visible,
  reveal,
}: {
  issue: Issue
  work?: string
  visible: boolean
  reveal: () => void
}) {
  const w = useData()
  const [channel, select] = useState<Channel>('全部动态'),
    [target, act] = useState<Target>(),
    [serial, restart] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const logs = w.logs.filter((l) => l.target === issue.id)
  const followers = Array.from(
    new Set([
      ...(issue.following ? [me] : []),
      ...[
        issue.owner,
        ...(issue.pipeline?.ownerIds || []),
        issue.pm,
        issue.qa,
        ...issue.tickets.map((t) => t.owner),
        ...(issue.followers || []),
        ...(issue.defectPlan || []).map((n) => n.owner),
      ].filter((x) => x && x !== me),
    ]),
  )
  const clear = () => {
    act(undefined)
    restart((n) => n + 1)
  }
  const follow = () =>
    app().send(
      { type: 'patch', ids: [issue.id], patch: { following: !issue.following } },
      issue.following ? '已取消关注' : '已加入我关注的',
    )
  function posted() {
    clear()
    select('评论留言')
    reveal()
    requestAnimationFrame(() => {
      if (list.current) list.current.scrollTop = 0
    })
  }
  return (
    <aside className="conversation">
      {visible && (
        <>
          <Tabs label="动态分类" items={channels} value={channel} set={select} kind="segment" />
          <div ref={list} className="timeline-feed">
            <Timeline key={channel + serial} channel={channel} issue={issue} logs={logs} act={act} />
          </div>
        </>
      )}
      <footer className="discussion-footer">
        <Composer
          key={serial + ':' + (target?.op || '') + (target?.log.id || '')}
          issue={issue}
          work={work}
          target={target}
          cancel={clear}
          posted={posted}
        />
        <div className="watch-line row">
          <span>关注者</span>
          {followers.slice(0, 3).map((id) => (
            <Person key={id} id={id} />
          ))}
          {followers.length > 3 && (
            <span
              className="watch-more"
              data-tip={followers
                .slice(3)
                .map((id) => who(w, id))
                .join('、')}
            >
              +{followers.length - 3}
            </span>
          )}
          <Button variant="text" small className="push" onClick={follow}>
            <I.Bell weight={issue.following ? 'fill' : 'regular'} size={15} />
            {issue.following ? '已关注' : '关注'}
          </Button>
        </div>
      </footer>
    </aside>
  )
}
