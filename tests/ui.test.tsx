// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import '@testing-library/jest-dom/vitest'
import { Blob as NativeBlob } from 'node:buffer'
import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from '../src/App'
import { app, useApp } from '../src/store'
import { request } from '../src/services/api'
import { clearFiles, getFile, saveFile, validateFile } from '../src/services/files'
import { FilePreview } from '../src/components/Files'

const initial = useApp.getInitialState()
const user = () => userEvent.setup()
beforeEach(() => {
  window.history.replaceState(null, '', '/?mode=local#/workbench')
  localStorage.clear()
  useApp.setState(initial, true)
  Object.assign(HTMLElement.prototype, { scrollIntoView: vi.fn(), scrollTo: vi.fn(), scrollBy: vi.fn() })
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    value: () => null,
    configurable: true,
  })
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  vi.stubGlobal('Blob', NativeBlob)
  Object.defineProperty(URL, 'createObjectURL', { value: () => 'blob:test', configurable: true })
  Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
async function openForm() {
  const u = user()
  render(<App />)
  await screen.findByRole('heading', { name: '我的待办' })
  await u.keyboard('{Alt>}n{/Alt}')
  await screen.findByRole('dialog', { name: '新建任务' })
  return u
}
describe('关键界面操作', () => {
  it('空表单定位错误，创建、查看并从存储重新加载', async () => {
    const u = await openForm()
    const confirm = screen.getByRole('button', { name: '确定' })
    await u.click(confirm)
    expect(screen.getByText('请填写任务名称')).toBeInTheDocument()
    expect(screen.getByLabelText('任务名称')).toHaveAttribute('aria-invalid', 'true')
    await u.type(screen.getByLabelText('任务名称'), '验证移动布局')
    await u.type(screen.getByLabelText('任务描述'), '核对详情抽屉')
    await u.click(confirm)
    expect(await screen.findByRole('dialog', { name: /任务详情 T/ })).toBeInTheDocument()
    const { workspace } = await request()
    expect(workspace.items[0].title).toBe('验证移动布局')
    expect(location.hash).toContain('id=' + workspace.items[0].id)
  })
  it('变更预览与筛选结果一致，取消不写入，确认后完成批量修改', async () => {
    const u = user()
    render(<App />)
    await u.click(await screen.findByRole('link', { name: '任务' }))
    fireEvent.change(screen.getByLabelText('输入搜索关键词'), { target: { value: 'T3293' } })
    expect(screen.getByText(/共 2 条任务数据/)).toBeInTheDocument()
    await u.click(screen.getByLabelText('选择全部'))
    const open = screen.getByRole('button', { name: '调整优先级' })
    await u.click(open)
    await u.selectOptions(screen.getByLabelText('优先级'), 'P0')
    expect(screen.getByText('影响 2 项')).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: '取消' }))
    expect(app().data?.rev).toBe(0)
    await u.click(open)
    await u.selectOptions(screen.getByLabelText('优先级'), 'P0')
    await u.click(screen.getByRole('button', { name: '确认变更' }))
    await waitFor(() => expect(app().data?.rev).toBe(1))
    expect(
      app()
        .data?.items.slice(0, 2)
        .map((i) => i.priority),
    ).toEqual(['P0', 'P0'])
  })
  it('详情填写的工单输出自动带入审核确认，提交后进入下一步', async () => {
    const u = user()
    render(<App />)
    const table = await screen.findByRole('table', { name: '任务列表' })
    await u.click(within(table).getByRole('button', { name: '任务启动/完成的后端校验' }))
    const detail = await screen.findByRole('dialog', { name: /任务详情 T32931/ })
    await u.type(within(detail).getByLabelText('填写工单输出'), '验收通过')
    await u.click(within(detail).getAllByRole('button', { name: '通过' })[0])
    const approval = await screen.findByRole('dialog', { name: '审核通过' })
    expect(within(approval).getByLabelText('工单输出')).toHaveValue('验收通过')
    expect(within(approval).getByText('发布就绪 · 梁远')).toBeInTheDocument()
    await u.click(within(approval).getByRole('button', { name: '确定' }))
    await waitFor(() => expect(app().data?.items[0].tickets[1].output).toBe('验收通过'))
    expect(location.hash).toContain('work=W31002')
  })
  it('待启动的管线和首阶段显示相同状态，启动后一起更新', async () => {
    const u = user()
    render(<App />)
    await u.click(await screen.findByRole('link', { name: '管线' }))
    await u.click(await screen.findByRole('button', { name: /R10697 版本封版流程验证/ }))
    expect(screen.getByRole('button', { name: /需求确认 2D 待启动/ })).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: '启动' }))
    await u.click(within(await screen.findByRole('dialog')).getByRole('button', { name: '确定' }))
    expect(await screen.findByRole('button', { name: /需求确认 2D 进行中/ })).toBeInTheDocument()
  })
  it('从高优先级链接进入时展开所在目录，筛选结果与标题一致', async () => {
    app().go('任务', { sub: 'critical' })
    render(<App />)
    expect(await screen.findByRole('button', { name: '高优先级' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(screen.getByText('共 2 条任务数据，8 条工单数据')).toBeInTheDocument()
  })
  it('编辑中出现版本冲突，允许返回复制草稿并重新加载', async () => {
    const u = await openForm()
    await u.type(screen.getByLabelText('任务名称'), '暂存')
    await u.type(screen.getByLabelText('任务描述'), '未提交的修改')
    await request(0, { type: 'comment', ids: ['T32931'], text: '模拟另一标签页更新' })
    await u.click(screen.getByRole('button', { name: '确定' }))
    const notice = await screen.findByRole('dialog', { name: '同步最新数据' })
    await u.click(within(notice).getByRole('button', { name: '返回检查' }))
    expect(screen.getByLabelText('任务名称')).toHaveValue('暂存')
    await u.click(screen.getByRole('button', { name: '确定' }))
    await u.click(await screen.findByRole('button', { name: '重新加载' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(app().data?.logs[0].text).toContain('另一标签页')
  })
  it('网络中断时显示本机入口，重试时恢复工作台', async () => {
    window.history.replaceState(null, '', '/#/workbench')
    const data = await import('../src/domain/seed')
    const fetcher = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(Response.json({ workspace: data.seed() }))
    vi.stubGlobal('fetch', fetcher)
    render(<App />)
    expect(await screen.findByRole('alert')).toHaveTextContent('连接中断')
    expect(screen.getByRole('button', { name: '使用本机演示' })).toBeInTheDocument()
    await user().click(screen.getByRole('button', { name: '重新加载' }))
    expect(await screen.findByRole('heading', { name: '我的待办' })).toBeInTheDocument()
  })
})
describe('附件边界与本机存储', () => {
  const txt = () => new File(['用例通过'], '验收.txt', { type: 'text/plain' })
  it('拒绝空文件、未知类型、超限和重复的文件', () => {
    expect(validateFile(new File([], 'empty.txt'), [])).toContain('空文件')
    expect(validateFile(new File(['a'], 'x.html', { type: 'text/html' }), [])).toContain('支持')
    expect(
      validateFile(new File([new Uint8Array(5242881)], 'large.txt', { type: 'text/plain' }), []),
    ).toContain('5 MB')
    const f = txt()
    expect(validateFile(f, [{ id: '1', name: f.name, bytes: f.size, mime: f.type }])).toContain('已添加')
  })
  it('展示进度，预览文本，只清理当前空间引用的附件', async () => {
    const progress = vi.fn()
    const file = await saveFile(txt(), progress)
    const other = await saveFile(txt(), vi.fn())
    expect(progress).toHaveBeenLastCalledWith(100)
    const preview = render(<FilePreview file={file} onClose={vi.fn()} />)
    expect(await screen.findByText('用例通过')).toBeInTheDocument()
    preview.unmount()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:test')
    await clearFiles([file.id])
    expect(await getFile(file.id)).toBeUndefined()
    expect(await getFile(other.id)).toBeDefined()
    await clearFiles([other.id])
  })
  it('其他设备没有本机副本时解释原因，下载按钮禁用', async () => {
    render(
      <FilePreview
        file={{ id: 'missing', name: '测试.txt', bytes: 3, mime: 'text/plain' }}
        onClose={vi.fn()}
      />,
    )
    expect(await screen.findByText(/本机没有该文件/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '下载' })).toBeDisabled()
  })
})

it('人力按周翻页时同步日期筛选，今天回到原范围', async () => {
  const u = user()
  render(<App />)
  await u.click(await screen.findByRole('link', { name: '人力' }))
  const from = screen.getByLabelText('计划排期开始') as HTMLInputElement
  const until = screen.getByLabelText('计划排期结束') as HTMLInputElement
  const original = [from.value, until.value]
  await u.click(screen.getByRole('button', { name: '下一时段' }))
  expect(Date.parse(from.value) - Date.parse(original[0])).toBe(7 * 86400000)
  expect(Date.parse(until.value) - Date.parse(original[1])).toBe(7 * 86400000)
  await u.click(screen.getByRole('button', { name: '今天' }))
  expect([from.value, until.value]).toEqual(original)
  const grid = screen.getByLabelText('排期时间表')
  grid.scrollLeft = 1200
  await u.click(screen.getByRole('button', { name: '今天' }))
  expect(grid.scrollLeft).toBe(0)
})
