/* eslint-disable */
/**
 * Project Flow 页面（client 半体）。
 *
 * 设置 → 「插件配置」里的 Project Flow 页：显示版本、doctor、gate 适用性、
 * HEAD/工作区、未验证项，并可按需生成交接 Markdown。
 * 只调 host 的 /api/project-flow/*；不直接跑 CLI、不写文件。
 */
window.__ModuleLoader__.load({
  id: 'dsh-project-flow',
  factory: (require) => {
    const React = require('react')
    const { jsx, jsxs } = require('react/jsx-runtime')
    const exports = {}

    const COLORS = {
      card: 'var(--dsw-alias-settings-card-fill, var(--dsw-alias-bg-layer-1, #1c1c1e))',
      stroke: 'var(--dsw-alias-settings-card-stroke, var(--dsw-alias-border-l1, #3a3a3c))',
      text: 'var(--dsw-alias-label-primary, #f5f5f7)',
      dim: 'var(--dsw-alias-label-secondary, #a1a1a6)',
      faint: 'var(--dsw-alias-label-tertiary, #6e6e73)',
      bg: 'var(--dsw-alias-bg-layer-2, #2c2c2e)',
      ok: 'var(--dsw-alias-state-success-primary, #30d158)',
      warn: 'var(--dsw-alias-state-warning-primary, #ff9f0a)',
      bad: 'var(--dsw-alias-state-danger-primary, #ff453a)',
    }

    const panel = {
      background: COLORS.card,
      border: `0.5px solid ${COLORS.stroke}`,
      borderRadius: 14,
      padding: '16px 18px',
      color: COLORS.text,
      display: 'flex',
      flexDirection: 'column',
      gap: 12,
    }
    const button = {
      appearance: 'none',
      cursor: 'pointer',
      border: `0.5px solid ${COLORS.stroke}`,
      background: COLORS.bg,
      color: COLORS.text,
      borderRadius: 8,
      padding: '6px 12px',
      font: 'inherit',
      fontSize: 12,
    }
    const chip = {
      display: 'flex',
      flexDirection: 'column',
      gap: 2,
      background: COLORS.bg,
      border: `0.5px solid ${COLORS.stroke}`,
      borderRadius: 10,
      padding: '8px 10px',
      minWidth: 110,
    }
    const chipLabel = { color: COLORS.faint, fontSize: 11 }
    const chipValue = { color: COLORS.text, fontSize: 13, fontWeight: 600 }

    function shortHead(head) {
      return typeof head === 'string' && head.length > 8 ? head.slice(0, 8) : (head ?? '—')
    }

    function tone(ok) {
      return ok === true ? COLORS.ok : ok === false ? COLORS.bad : COLORS.warn
    }

    function Chip(props) {
      return jsxs('div', { style: chip }, [
        jsx('div', { style: chipLabel }, props.label),
        jsx('div', { style: { ...chipValue, color: props.color ?? COLORS.text } }, props.value),
      ])
    }

    function CheckRow(props) {
      const item = props.item
      const color = item.status === 'ok' ? COLORS.ok : item.status === 'warn' ? COLORS.warn : COLORS.bad
      return jsxs('div', {
        style: {
          display: 'flex',
          gap: 8,
          alignItems: 'baseline',
          padding: '5px 0',
          borderTop: `0.5px solid ${COLORS.stroke}`,
        },
      }, [
        jsx('span', { style: { color: COLORS.faint, fontSize: 11, width: 26 } }, item.id),
        jsx('span', { style: { color, fontSize: 11, width: 42 } }, item.status),
        jsx('span', { style: { color: COLORS.dim, fontSize: 12, flex: 1 } }, item.message),
      ])
    }

    function ProjectFlowPage() {
      const [data, setData] = React.useState(null)
      const [error, setError] = React.useState('')
      const [loading, setLoading] = React.useState(false)
      const [handoff, setHandoff] = React.useState('')
      const [handoffBusy, setHandoffBusy] = React.useState(false)

      const load = React.useCallback(async () => {
        setLoading(true)
        setError('')
        try {
          const response = await fetch('/api/project-flow/status', { cache: 'no-store' })
          const body = await response.json()
          if (!response.ok) throw new Error(body.error || `HTTP ${response.status}`)
          setData(body)
        } catch (err) {
          setError(err instanceof Error ? err.message : String(err))
        } finally {
          setLoading(false)
        }
      }, [])

      React.useEffect(() => {
        load()
      }, [load])

      const loadHandoff = async () => {
        setHandoffBusy(true)
        try {
          const response = await fetch('/api/project-flow/handoff', { cache: 'no-store' })
          const text = await response.text()
          if (!response.ok) throw new Error(text || `HTTP ${response.status}`)
          setHandoff(text)
        } catch (err) {
          setError(err instanceof Error ? err.message : String(err))
        } finally {
          setHandoffBusy(false)
        }
      }

      const doctor = data?.doctor
      const handoffData = data?.handoff
      const gate = handoffData?.gate
      const checks = Array.isArray(doctor?.checks) ? doctor.checks : []
      const gateOk = gate?.applicability === 'current' && gate?.ok === true
      const gateText = gate === undefined
        ? '无报告'
        : `${gate.ok ? 'passed' : 'failed'} · ${gate.applicability}`

      return jsxs('div', { style: { display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 920 } }, [
        jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: 10 } }, [
          jsx('div', { style: { fontSize: 16, fontWeight: 600 } }, 'Project Flow'),
          jsx('div', { style: { fontSize: 12, color: COLORS.faint } }, data?.version?.version ? `v${data.version.version}` : ''),
          jsxs('div', { style: { marginLeft: 'auto', display: 'flex', gap: 8 } }, [
            jsx('button', { style: button, onClick: load, disabled: loading }, loading ? '刷新中…' : '刷新'),
            jsx('button', { style: button, onClick: loadHandoff, disabled: handoffBusy }, handoffBusy ? '生成中…' : '生成交接'),
          ]),
        ]),
        jsx('div', { style: { fontSize: 11, color: COLORS.faint, wordBreak: 'break-all' } }, data?.projectPath ?? ''),
        error ? jsx('div', { style: { color: COLORS.bad, fontSize: 12 } }, error) : null,
        data === null
          ? jsx('div', { style: { color: COLORS.dim, fontSize: 12 } }, loading ? '读取中…' : '无数据')
          : jsxs('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap' } }, [
              jsx(Chip, { label: '启动包', value: handoffData?.config?.kitVersion ?? '—' }),
              jsx(Chip, { label: '分支', value: handoffData?.branch ?? '—' }),
              jsx(Chip, { label: 'HEAD', value: shortHead(handoffData?.head) }),
              jsx(Chip, { label: '工作区', value: `${handoffData?.dirtyCount ?? 0} 项`, color: (handoffData?.dirtyCount ?? 0) > 0 ? COLORS.warn : COLORS.ok }),
              jsx(Chip, { label: 'Doctor', value: doctor?.summary ? `${doctor.summary.ok} ok / ${doctor.summary.fail} fail` : '—', color: tone(doctor?.ok) }),
              jsx(Chip, { label: 'Gate', value: gateText, color: tone(gateOk) }),
            ]),
        jsxs('div', { style: panel }, [
          jsx('div', { style: { fontSize: 13, fontWeight: 600 } }, '自检'),
          checks.length === 0
            ? jsx('div', { style: { color: COLORS.dim, fontSize: 12 } }, '无检查结果')
            : jsxs('div', { style: { display: 'flex', flexDirection: 'column' } }, checks.map((item) => jsx(CheckRow, { item }, item.id))),
        ]),
        jsxs('div', { style: panel }, [
          jsx('div', { style: { fontSize: 13, fontWeight: 600 } }, '最近闸门'),
          jsxs('div', { style: { color: COLORS.dim, fontSize: 12, display: 'flex', flexDirection: 'column', gap: 3 } }, [
            jsx('div', {}, `状态：${gate?.ok === true ? 'passed' : gate?.ok === false ? 'failed' : '无报告'}`),
            jsx('div', {}, `适用性：${gate?.applicability ?? 'unknown'}（报告 HEAD ${shortHead(gate?.reportHead)}，当前 ${shortHead(handoffData?.head)}）`),
            jsx('div', {}, `步骤数：${gate?.stepCount ?? 0}`),
          ]),
        ]),
        handoff
          ? jsxs('div', { style: panel }, [
              jsx('div', { style: { fontSize: 13, fontWeight: 600 } }, '交接 Markdown'),
              jsx('pre', {
                style: {
                  margin: 0,
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                  fontSize: 12,
                  lineHeight: 1.55,
                  color: COLORS.dim,
                  maxHeight: 420,
                  overflow: 'auto',
                },
              }, handoff),
            ])
          : null,
        data?.errors?.length
          ? jsx('div', { style: { color: COLORS.warn, fontSize: 11 } }, data.errors.map((item) => `${item.part}: ${item.message}`).join('；'))
          : null,
      ])
    }

    function ProjectFlowDock() {
      const [open, setOpen] = React.useState(false)
      return jsxs('div', { style: { display: 'flex', flexDirection: 'column', gap: 8, width: '100%' } }, [
        jsxs('div', {
          style: {
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '6px 8px',
            border: `0.5px solid ${COLORS.stroke}`,
            borderRadius: 10,
            background: COLORS.card,
          },
        }, [
          jsx('button', { style: button, onClick: () => setOpen((value) => !value) }, open ? '收起 Project Flow' : 'Project Flow'),
          jsx('span', { style: { color: COLORS.faint, fontSize: 11 } }, '自检 / 门禁 / 交接'),
        ]),
        open
          ? jsx('div', { style: { ...panel, maxHeight: 560, overflow: 'auto' } }, jsx(ProjectFlowPage))
          : null,
      ])
    }

    exports.inject = ['slots']
    function markSlot(slot) {
      try {
        fetch(`/api/project-flow/client-ready?slot=${encodeURIComponent(slot)}`, { cache: 'no-store' }).catch(() => {})
      } catch {
        /* 诊断用 */
      }
    }

    exports.apply = (ctx) => {
      // 客户端装载回执：host 日志出现 client-ready 即说明本文件已执行。
      markSlot('apply')

      // 当前 DSH Next 真实存在的槽位。settings.kit.item 在 0.2.1 线不存在，移除。
      ctx.slots.inject('plugins.bundle.config', () => {
        markSlot('plugins.bundle.config')
        return ctx.slots.register(
          { name: 'plugins.bundle.config', key: 'dsh-project-flow' },
          ProjectFlowPage,
        )
      })
      ctx.slots.inject('plugins.row.config', () => {
        markSlot('plugins.row.config')
        return ctx.slots.register(
          { name: 'plugins.row.config', key: 'dsh-project-flow#project-flow' },
          ProjectFlowPage,
        )
      })
      ctx.slots.inject('settings.plugin.item', () => {
        markSlot('settings.plugin.item')
        return ctx.slots.register(
          { name: 'settings.plugin.item', key: 'project-flow', order: 105 },
          ProjectFlowPage,
        )
      })
      ctx.slots.inject('conversation.composer.dock', () => {
        markSlot('conversation.composer.dock')
        return ctx.slots.register(
          { name: 'conversation.composer.dock', id: 'project-flow', order: 5 },
          ProjectFlowDock,
        )
      })
      ctx.slots.inject('conversation.composer.bar', () => {
        markSlot('conversation.composer.bar')
        return ctx.slots.register(
          { name: 'conversation.composer.bar', id: 'project-flow', order: 5 },
          ProjectFlowDock,
        )
      })
    }

    return exports
  },
})
