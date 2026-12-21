/* global window */
window.__ModuleLoader__.load({
  id: '@local/dsh-pf-route-config',
  factory: (require) => {
    const module = { exports: {} };
    const exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });

    const React = require('react');
    const { useState, useEffect, useRef, useCallback } = React;
    const h = React.createElement;

    const NS = 'pfRouteConfig';
    const SLOT_NAME = 'conversation.input.dock';
    const API_BASE = '/pf-route-config';

    const en = {
      'panel.title': 'PF Model Routing',
      'panel.toggle': 'Toggle PF Model Routing panel',
      'panel.loading': 'Loading routing config...',
      'panel.disabledBadge': 'Write Disabled',
      'panel.readOnlyBadge': 'Read-only executors enforced',
      'panel.riskNotice': 'Only target prefer/adaptive/strategy are updated for future PF dispatches (running tasks unaffected). Preview diff and explicitly confirm before saving.',
      'panel.targetLabel': 'Target Profile / Role',
      'panel.modeLabel': 'Routing Mode',
      'panel.mode.fixed': 'fixed (strict order)',
      'panel.mode.adaptive': 'adaptive',
      'panel.mode.weighted': 'weighted (adaptive)',
      'panel.preferLabel': 'Candidate Order (prefer)',
      'panel.addModelLabel': 'Add Candidate Model',
      'panel.addModelBtn': 'Add',
      'panel.moveUp': 'Move up',
      'panel.moveDown': 'Move down',
      'panel.removeModel': 'Remove',
      'panel.previewBtn': 'Preview Diff',
      'panel.rollbackBtn': 'Rollback Last Write',
      'panel.refreshBtn': 'Refresh',
      'panel.previewTitle': 'Pending Change Preview (No disk write yet)',
      'panel.noOpNotice': 'Selection matches current configuration; no changes to save.',
      'panel.confirmSaveBtn': 'Confirm Save',
      'panel.cancelBtn': 'Cancel',
      'panel.retryCancelBtn': 'Retry Cancel',
      'panel.dismissBtn': 'Dismiss (wait TTL)',
      'panel.rollbackTitle': 'Confirm Rollback to Previous Bytes',
      'panel.confirmRollbackBtn': 'Confirm Rollback',
      'panel.status.cancelled': 'Preview cancelled; zero bytes written.',
      'panel.status.cancelFailed': 'Cancellation could not be confirmed ({reason}); token retained in memory—retry cancel or wait 120s TTL.',
      'panel.status.saved': 'Saved atomically with 0600 backup.',
      'panel.status.rolledBack': 'Rolled back to exact pre-write bytes.',
      'panel.status.writeDisabled': 'Writes disabled: {reason}',
      'panel.hashLine': 'Hash: {before} -> {after}',
      'panel.rolesLine': 'Mapped roles: {roles}',
      'panel.lastWriteLine': 'Last write: {profile} ({target}) · backup {backup}',
      'panel.errorPrefix': 'Error ({code}): {message}',
    };

    const zh = {
      'panel.title': 'PF 模型路由配置',
      'panel.toggle': '展开或收起 PF 模型路由配置面板',
      'panel.loading': '正在读取路由配置...',
      'panel.disabledBadge': '已禁写',
      'panel.readOnlyBadge': '强制只读执行器',
      'panel.riskNotice': '仅修改目标 profile 的 prefer/adaptive/strategy，不影响运行中任务；保存前必须预览差异并明确确认。',
      'panel.targetLabel': '目标 Profile / 角色',
      'panel.modeLabel': '路由模式',
      'panel.mode.fixed': 'fixed（固定顺序）',
      'panel.mode.adaptive': 'adaptive（自适应）',
      'panel.mode.weighted': 'weighted（加权自适应）',
      'panel.preferLabel': '候选顺序 (prefer)',
      'panel.addModelLabel': '添加候选模型',
      'panel.addModelBtn': '添加',
      'panel.moveUp': '上移',
      'panel.moveDown': '下移',
      'panel.removeModel': '移除',
      'panel.previewBtn': '预览变更',
      'panel.rollbackBtn': '撤回上次写入',
      'panel.refreshBtn': '刷新',
      'panel.previewTitle': '待确认变更预览（尚未写入磁盘）',
      'panel.noOpNotice': '当前选择与现有配置一致，无需保存。',
      'panel.confirmSaveBtn': '确认保存',
      'panel.cancelBtn': '取消',
      'panel.retryCancelBtn': '重试取消',
      'panel.dismissBtn': '关闭提示（等待到期）',
      'panel.rollbackTitle': '确认撤回至上次写入前原字节',
      'panel.confirmRollbackBtn': '确认撤回',
      'panel.status.cancelled': '已取消预览，未执行任何写入。',
      'panel.status.cancelFailed': '未能向宿主确认取消（{reason}）；令牌仅保留在内存以便重试取消，或等待 120 秒自动过期。',
      'panel.status.saved': '已原子保存并生成 0600 备份。',
      'panel.status.rolledBack': '已精确撤回至写入前原字节。',
      'panel.status.writeDisabled': '当前已禁写：{reason}',
      'panel.hashLine': '摘要变化：{before} -> {after}',
      'panel.rolesLine': '关联角色：{roles}',
      'panel.lastWriteLine': '最近写入：{profile} ({target}) · 备份 {backup}',
      'panel.errorPrefix': '拒绝 ({code})：{message}',
    };

    async function callHost(path, method = 'GET', body = undefined) {
      const headers = { 'x-pf-route-ui': SLOT_NAME };
      const init = { method, credentials: 'same-origin', headers };
      if (method === 'POST') {
        headers['content-type'] = 'application/json';
        init.body = JSON.stringify(body ?? {});
      }
      const response = await window.fetch(API_BASE + path, init);
      let data;
      try {
        data = await response.json();
      } catch {
        data = { ok: false, code: `HTTP_${response.status}`, message: `Non-JSON response (HTTP ${response.status})` };
      }
      return { httpStatus: response.status, data };
    }

    function PfRouteConfigPanel({ t }) {
      const [expanded, setExpanded] = useState(false);
      const [state, setState] = useState(null);
      const [selectedTarget, setSelectedTarget] = useState('builder');
      const [draftPrefer, setDraftPrefer] = useState([]);
      const [draftMode, setDraftMode] = useState('fixed');
      const [addChoice, setAddChoice] = useState('');
      const [busy, setBusy] = useState(false);
      const [previewInfo, setPreviewInfo] = useState(null);
      const [rollbackInfo, setRollbackInfo] = useState(null);
      const [notice, setNotice] = useState(null);

      // Transient JS-only confirmation tokens: never rendered to DOM, attributes, logs, or storage.
      const previewTokenRef = useRef(null);
      const rollbackTokenRef = useRef(null);

      const syncDraftToProfile = useCallback((nextState, targetName) => {
        if (!nextState || !nextState.profiles) return;
        const profileNames = Object.keys(nextState.profiles);
        if (profileNames.length === 0) return;
        const chosen = Object.hasOwn(nextState.profiles, targetName)
          ? targetName
          : (Object.hasOwn(nextState.profiles, 'builder') ? 'builder' : profileNames[0]);
        setSelectedTarget(chosen);
        const prof = nextState.profiles[chosen];
        setDraftPrefer([...prof.prefer]);
        setDraftMode(prof.mode);
        const candidates = Object.keys(nextState.models || {}).filter((m) => !prof.prefer.includes(m));
        setAddChoice(candidates[0] || '');
      }, []);

      const loadState = useCallback(async ({ preserveNotice = false } = {}) => {
        setBusy(true);
        if (!preserveNotice) setNotice(null);
        try {
          const { httpStatus, data } = await callHost('/state', 'GET');
          if (httpStatus >= 200 && httpStatus < 300 && data.ok && data.state) {
            setState(data.state);
            syncDraftToProfile(data.state, selectedTarget);
          } else {
            setNotice({ kind: 'error', text: t('panel.errorPrefix', { code: data.code || 'LOAD_ERROR', message: data.message || 'Failed to load state' }) });
          }
        } catch (err) {
          setNotice({ kind: 'error', text: String(err instanceof Error ? err.message : err) });
        } finally {
          setBusy(false);
        }
      }, [selectedTarget, syncDraftToProfile, t]);

      useEffect(() => {
        void loadState();
        return () => {
          previewTokenRef.current = null;
          rollbackTokenRef.current = null;
        };
      }, []);

      const handleTargetChange = (nextTarget) => {
        previewTokenRef.current = null;
        rollbackTokenRef.current = null;
        setPreviewInfo(null);
        setRollbackInfo(null);
        setNotice(null);
        syncDraftToProfile(state, nextTarget);
      };

      const moveModel = (index, delta) => {
        const nextIndex = index + delta;
        if (nextIndex < 0 || nextIndex >= draftPrefer.length) return;
        const next = [...draftPrefer];
        const [item] = next.splice(index, 1);
        next.splice(nextIndex, 0, item);
        setDraftPrefer(next);
        setPreviewInfo(null);
        previewTokenRef.current = null;
      };

      const removeModel = (index) => {
        if (draftPrefer.length <= 1) return;
        const next = draftPrefer.filter((_, idx) => idx !== index);
        setDraftPrefer(next);
        setPreviewInfo(null);
        previewTokenRef.current = null;
        const available = Object.keys(state?.models || {}).filter((m) => !next.includes(m));
        if (!available.includes(addChoice)) setAddChoice(available[0] || '');
      };

      const addModel = () => {
        if (!addChoice || draftPrefer.includes(addChoice)) return;
        const next = [...draftPrefer, addChoice];
        setDraftPrefer(next);
        setPreviewInfo(null);
        previewTokenRef.current = null;
        const available = Object.keys(state?.models || {}).filter((m) => !next.includes(m));
        setAddChoice(available[0] || '');
      };

      const handlePreview = async () => {
        setBusy(true);
        setNotice(null);
        setRollbackInfo(null);
        rollbackTokenRef.current = null;
        try {
          const { httpStatus, data } = await callHost('/preview', 'POST', {
            target: selectedTarget,
            prefer: draftPrefer,
            mode: draftMode,
          });
          if (httpStatus < 200 || httpStatus >= 300 || !data.ok) {
            previewTokenRef.current = null;
            setPreviewInfo(null);
            setNotice({ kind: 'error', text: t('panel.errorPrefix', { code: data.code || 'PREVIEW_ERROR', message: data.message || 'Preview failed' }) });
            return;
          }
          previewTokenRef.current = data.token || null;
          setPreviewInfo({
            noOp: Boolean(data.noOp),
            diff: data.diff,
            beforeHashPrefix: data.beforeHashPrefix,
            afterHashPrefix: data.afterHashPrefix,
            expiresInSeconds: data.expiresInSeconds,
          });
        } catch (err) {
          previewTokenRef.current = null;
          setPreviewInfo(null);
          setNotice({ kind: 'error', text: String(err instanceof Error ? err.message : err) });
        } finally {
          setBusy(false);
        }
      };

      const handleCancelPreview = async () => {
        const token = previewTokenRef.current;
        if (!token) {
          setPreviewInfo(null);
          setNotice({ kind: 'info', text: t('panel.status.cancelled') });
          return;
        }
        setBusy(true);
        try {
          const { httpStatus, data } = await callHost('/cancel', 'POST', { token });
          if (httpStatus >= 200 && httpStatus < 300 && data.ok) {
            previewTokenRef.current = null;
            setPreviewInfo(null);
            setNotice({ kind: 'info', text: t('panel.status.cancelled') });
          } else if (httpStatus === 404 || httpStatus === 410 || data.code === 'TOKEN_NOT_FOUND' || data.code === 'TOKEN_EXPIRED') {
            previewTokenRef.current = null;
            setPreviewInfo(null);
            const reason = `${data.code || `HTTP_${httpStatus}`}: ${data.message || 'Token expired or already removed'}`;
            setNotice({ kind: 'error', text: t('panel.status.cancelFailed', { reason }) });
          } else {
            // Keep transient token in JS ref so user can retry cancel without reload; hide confirm button.
            setPreviewInfo((prev) => (prev ? { ...prev, cancelPendingRetry: true } : prev));
            const reason = `${data.code || `HTTP_${httpStatus}`}: ${data.message || 'Host rejected cancel'}`;
            setNotice({ kind: 'error', text: t('panel.status.cancelFailed', { reason }) });
          }
        } catch (err) {
          setPreviewInfo((prev) => (prev ? { ...prev, cancelPendingRetry: true } : prev));
          const reason = String(err instanceof Error ? err.message : err);
          setNotice({ kind: 'error', text: t('panel.status.cancelFailed', { reason }) });
        } finally {
          setBusy(false);
        }
      };

      const handleConfirmSave = async () => {
        const token = previewTokenRef.current;
        previewTokenRef.current = null;
        setBusy(true);
        setNotice(null);
        try {
          const { httpStatus, data } = await callHost('/apply', 'POST', { token: token || '', confirm: true });
          if (httpStatus < 200 || httpStatus >= 300 || !data.ok) {
            setPreviewInfo(null);
            if (data.state) {
              setState(data.state);
              syncDraftToProfile(data.state, selectedTarget);
            }
            setNotice({ kind: 'error', text: t('panel.errorPrefix', { code: data.code || 'APPLY_ERROR', message: data.message || 'Apply failed' }) });
            return;
          }
          setPreviewInfo(null);
          if (data.state) {
            setState(data.state);
            syncDraftToProfile(data.state, selectedTarget);
          }
          setNotice({ kind: 'success', text: t('panel.status.saved') });
        } catch (err) {
          setPreviewInfo(null);
          setNotice({ kind: 'error', text: String(err instanceof Error ? err.message : err) });
        } finally {
          setBusy(false);
        }
      };

      const handleRollbackPreview = async () => {
        setBusy(true);
        setNotice(null);
        setPreviewInfo(null);
        previewTokenRef.current = null;
        try {
          const { httpStatus, data } = await callHost('/rollback-preview', 'POST', {});
          if (httpStatus < 200 || httpStatus >= 300 || !data.ok) {
            rollbackTokenRef.current = null;
            setRollbackInfo(null);
            setNotice({ kind: 'error', text: t('panel.errorPrefix', { code: data.code || 'ROLLBACK_PREVIEW_ERROR', message: data.message || 'Rollback preview failed' }) });
            return;
          }
          rollbackTokenRef.current = data.token || null;
          setRollbackInfo({
            profileId: data.profileId,
            currentHashPrefix: data.currentHashPrefix,
            restoreHashPrefix: data.restoreHashPrefix,
            expiresInSeconds: data.expiresInSeconds,
          });
        } catch (err) {
          rollbackTokenRef.current = null;
          setRollbackInfo(null);
          setNotice({ kind: 'error', text: String(err instanceof Error ? err.message : err) });
        } finally {
          setBusy(false);
        }
      };

      const handleCancelRollback = async () => {
        const token = rollbackTokenRef.current;
        if (!token) {
          setRollbackInfo(null);
          setNotice({ kind: 'info', text: t('panel.status.cancelled') });
          return;
        }
        setBusy(true);
        try {
          const { httpStatus, data } = await callHost('/rollback-cancel', 'POST', { token });
          if (httpStatus >= 200 && httpStatus < 300 && data.ok) {
            rollbackTokenRef.current = null;
            setRollbackInfo(null);
            setNotice({ kind: 'info', text: t('panel.status.cancelled') });
          } else if (httpStatus === 404 || httpStatus === 410 || data.code === 'TOKEN_NOT_FOUND' || data.code === 'TOKEN_EXPIRED') {
            rollbackTokenRef.current = null;
            setRollbackInfo(null);
            const reason = `${data.code || `HTTP_${httpStatus}`}: ${data.message || 'Token expired or already removed'}`;
            setNotice({ kind: 'error', text: t('panel.status.cancelFailed', { reason }) });
          } else {
            setRollbackInfo((prev) => (prev ? { ...prev, cancelPendingRetry: true } : prev));
            const reason = `${data.code || `HTTP_${httpStatus}`}: ${data.message || 'Host rejected cancel'}`;
            setNotice({ kind: 'error', text: t('panel.status.cancelFailed', { reason }) });
          }
        } catch (err) {
          setRollbackInfo((prev) => (prev ? { ...prev, cancelPendingRetry: true } : prev));
          const reason = String(err instanceof Error ? err.message : err);
          setNotice({ kind: 'error', text: t('panel.status.cancelFailed', { reason }) });
        } finally {
          setBusy(false);
        }
      };

      const handleConfirmRollback = async () => {
        const token = rollbackTokenRef.current;
        rollbackTokenRef.current = null;
        setBusy(true);
        setNotice(null);
        try {
          const { httpStatus, data } = await callHost('/rollback', 'POST', { token: token || '', confirm: true });
          if (httpStatus < 200 || httpStatus >= 300 || !data.ok) {
            setRollbackInfo(null);
            setNotice({ kind: 'error', text: t('panel.errorPrefix', { code: data.code || 'ROLLBACK_ERROR', message: data.message || 'Rollback failed' }) });
            return;
          }
          setRollbackInfo(null);
          if (data.state) {
            setState(data.state);
            syncDraftToProfile(data.state, selectedTarget);
          }
          setNotice({ kind: 'success', text: t('panel.status.rolledBack') });
        } catch (err) {
          setRollbackInfo(null);
          setNotice({ kind: 'error', text: String(err instanceof Error ? err.message : err) });
        } finally {
          setBusy(false);
        }
      };

      const handleKeyDown = (event) => {
        if (event.key === 'Escape') {
          if (previewInfo) {
            event.stopPropagation();
            void handleCancelPreview();
          } else if (rollbackInfo) {
            event.stopPropagation();
            void handleCancelRollback();
          } else if (expanded) {
            event.stopPropagation();
            setExpanded(false);
          }
        }
      };

      const profileKeys = Object.keys(state?.profiles || {});
      const currentProfile = state?.profiles?.[selectedTarget];
      const availableToAdd = Object.keys(state?.models || {}).filter((m) => !draftPrefer.includes(m));
      const summaryText = !state
        ? t('panel.loading')
        : !state.writable
          ? t('panel.disabledBadge')
          : `${selectedTarget} · ${currentProfile?.mode || 'fixed'} (${currentProfile?.prefer?.[0] || ''})`;

      return h(
        'section',
        {
          className: 'pf-rc-root',
          'data-testid': 'pf-route-config-panel',
          'aria-label': t('panel.title'),
          onKeyDown: handleKeyDown,
        },
        h(
          'div',
          { className: 'pf-rc-body' },
          h(
            'button',
            {
              type: 'button',
              className: 'pf-rc-header',
              'aria-expanded': expanded,
              'aria-label': t('panel.toggle'),
              onClick: () => setExpanded((v) => !v),
            },
            h(
              'span',
              { className: 'pf-rc-lead', 'aria-hidden': 'true' },
              h(
                'svg',
                { width: 15, height: 15, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8 },
                h('circle', { cx: 6, cy: 6, r: 2.2 }),
                h('circle', { cx: 18, cy: 6, r: 2.2 }),
                h('circle', { cx: 12, cy: 18, r: 2.2 }),
                h('path', { d: 'M8 6.8L16 6.8M7.2 7.9L10.8 15.9M16.8 7.9L13.2 15.9' })
              )
            ),
            h('span', { className: 'pf-rc-title' }, t('panel.title')),
            h('span', { className: 'pf-rc-summary' }, summaryText),
            state && !state.writable
              ? h('span', { className: 'pf-rc-badge pf-rc-badge-warn' }, t('panel.disabledBadge'))
              : null,
            h('span', { className: 'pf-rc-chevron', 'aria-hidden': 'true' }, expanded ? '▾' : '▴')
          ),
          expanded && h(
            'div',
            { className: 'pf-rc-content' },
            h('div', { className: 'pf-rc-risk' }, t('panel.riskNotice')),
            state && !state.writable && h(
              'div',
              { className: 'pf-rc-alert pf-rc-alert-error', role: 'alert' },
              t('panel.status.writeDisabled', { reason: state.statusReason || state.statusCode || 'UNSAFE' })
            ),
            (!state || !state.writable) && h(
              'div',
              { className: 'pf-rc-actions' },
              h(
                'button',
                {
                  type: 'button',
                  className: 'pf-rc-btn',
                  disabled: busy,
                  onClick: () => { void loadState(); },
                },
                t('panel.refreshBtn')
              )
            ),
            state && state.writable && h(
              React.Fragment,
              null,
              h(
                'div',
                { className: 'pf-rc-grid' },
                h(
                  'label',
                  { className: 'pf-rc-field' },
                  h('span', { className: 'pf-rc-label' }, t('panel.targetLabel')),
                  h(
                    'select',
                    {
                      className: 'pf-rc-select',
                      'aria-label': t('panel.targetLabel'),
                      value: selectedTarget,
                      disabled: busy,
                      onChange: (e) => handleTargetChange(e.target.value),
                    },
                    profileKeys.map((pid) => {
                      const p = state.profiles[pid];
                      const roTag = p.readOnlyRequired ? ' [RO]' : '';
                      return h('option', { key: pid, value: pid }, `${pid}${roTag}`);
                    })
                  )
                ),
                h(
                  'label',
                  { className: 'pf-rc-field' },
                  h('span', { className: 'pf-rc-label' }, t('panel.modeLabel')),
                  h(
                    'select',
                    {
                      className: 'pf-rc-select',
                      'aria-label': t('panel.modeLabel'),
                      value: draftMode,
                      disabled: busy,
                      onChange: (e) => {
                        setDraftMode(e.target.value);
                        setPreviewInfo(null);
                        previewTokenRef.current = null;
                      },
                    },
                    h('option', { value: 'fixed' }, t('panel.mode.fixed')),
                    h('option', { value: 'adaptive' }, t('panel.mode.adaptive')),
                    h('option', { value: 'weighted' }, t('panel.mode.weighted'))
                  )
                )
              ),
              currentProfile?.readOnlyRequired && h(
                'div',
                { className: 'pf-rc-meta' },
                h('span', { className: 'pf-rc-badge pf-rc-badge-ro' }, t('panel.readOnlyBadge')),
                currentProfile.mappedRoles?.length > 0
                  ? h('span', { className: 'pf-rc-meta-text' }, t('panel.rolesLine', { roles: currentProfile.mappedRoles.join(', ') }))
                  : null
              ),
              h(
                'div',
                { className: 'pf-rc-prefer' },
                h('div', { className: 'pf-rc-label' }, t('panel.preferLabel')),
                h(
                  'ul',
                  { className: 'pf-rc-list' },
                  draftPrefer.map((modelId, idx) => {
                    const modelMeta = state.models[modelId];
                    const roMark = modelMeta?.readOnly ? 'RO' : 'RW';
                    return h(
                      'li',
                      { key: modelId, className: 'pf-rc-item' },
                      h('span', { className: 'pf-rc-item-idx' }, `${idx + 1}.`),
                      h('span', { className: 'pf-rc-item-name' }, modelId),
                      h('span', { className: 'pf-rc-item-meta' }, `${modelMeta?.executor || '?'} · ${roMark}`),
                      h(
                        'div',
                        { className: 'pf-rc-item-actions' },
                        h('button', {
                          type: 'button',
                          className: 'pf-rc-btn pf-rc-btn-xs',
                          disabled: busy || idx === 0,
                          'aria-label': `${t('panel.moveUp')} ${modelId}`,
                          onClick: () => moveModel(idx, -1),
                        }, '↑'),
                        h('button', {
                          type: 'button',
                          className: 'pf-rc-btn pf-rc-btn-xs',
                          disabled: busy || idx === draftPrefer.length - 1,
                          'aria-label': `${t('panel.moveDown')} ${modelId}`,
                          onClick: () => moveModel(idx, 1),
                        }, '↓'),
                        h('button', {
                          type: 'button',
                          className: 'pf-rc-btn pf-rc-btn-xs',
                          disabled: busy || draftPrefer.length <= 1,
                          'aria-label': `${t('panel.removeModel')} ${modelId}`,
                          onClick: () => removeModel(idx),
                        }, '×')
                      )
                    );
                  })
                ),
                availableToAdd.length > 0 && h(
                  'div',
                  { className: 'pf-rc-add-row' },
                  h(
                    'select',
                    {
                      className: 'pf-rc-select',
                      'aria-label': t('panel.addModelLabel'),
                      value: addChoice,
                      disabled: busy,
                      onChange: (e) => setAddChoice(e.target.value),
                    },
                    availableToAdd.map((mId) => {
                      const m = state.models[mId];
                      const roLabel = m?.readOnly ? 'RO' : 'RW';
                      return h('option', { key: mId, value: mId }, `${mId} (${m?.executor || '?'} · ${roLabel})`);
                    })
                  ),
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'pf-rc-btn',
                      disabled: busy || !addChoice,
                      onClick: addModel,
                    },
                    t('panel.addModelBtn')
                  )
                )
              ),
              h(
                'div',
                { className: 'pf-rc-actions' },
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'pf-rc-btn pf-rc-btn-primary',
                    disabled: busy || !state.writable,
                    onClick: () => { void handlePreview(); },
                  },
                  t('panel.previewBtn')
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'pf-rc-btn',
                    disabled: busy || !state.writable || !state.canRollback,
                    onClick: () => { void handleRollbackPreview(); },
                  },
                  t('panel.rollbackBtn')
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'pf-rc-btn',
                    disabled: busy,
                    onClick: () => { void loadState(); },
                  },
                  t('panel.refreshBtn')
                )
              ),
              state.lastWrite && h(
                'div',
                { className: 'pf-rc-meta-text' },
                t('panel.lastWriteLine', {
                  profile: state.lastWrite.profileId,
                  target: state.lastWrite.targetSha256Prefix,
                  backup: state.lastWrite.backupSha256Prefix,
                })
              )
            ),
            previewInfo && h(
              'div',
              { className: 'pf-rc-confirm-box', role: 'region', 'aria-label': t('panel.previewTitle') },
              h('div', { className: 'pf-rc-confirm-title' }, t('panel.previewTitle')),
              previewInfo.noOp
                ? h('div', { className: 'pf-rc-meta-text' }, t('panel.noOpNotice'))
                : h(
                    'div',
                    { className: 'pf-rc-diff' },
                    h('div', null, `${previewInfo.diff.profileId}: ${previewInfo.diff.beforeMode} -> ${previewInfo.diff.afterMode}`),
                    h('div', null, `prefer: [${previewInfo.diff.beforePrefer.join(', ')}] -> [${previewInfo.diff.afterPrefer.join(', ')}]`),
                    h('div', null, t('panel.hashLine', { before: previewInfo.beforeHashPrefix, after: previewInfo.afterHashPrefix }))
                  ),
              h(
                'div',
                { className: 'pf-rc-actions' },
                !previewInfo.noOp && !previewInfo.cancelPendingRetry && h(
                  'button',
                  {
                    type: 'button',
                    className: 'pf-rc-btn pf-rc-btn-primary',
                    disabled: busy,
                    onClick: () => { void handleConfirmSave(); },
                  },
                  t('panel.confirmSaveBtn')
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'pf-rc-btn',
                    disabled: busy,
                    onClick: () => { void handleCancelPreview(); },
                  },
                  previewInfo.cancelPendingRetry ? t('panel.retryCancelBtn') : t('panel.cancelBtn')
                ),
                previewInfo.cancelPendingRetry && h(
                  'button',
                  {
                    type: 'button',
                    className: 'pf-rc-btn',
                    disabled: busy,
                    onClick: () => {
                      previewTokenRef.current = null;
                      setPreviewInfo(null);
                    },
                  },
                  t('panel.dismissBtn')
                )
              )
            ),
            rollbackInfo && h(
              'div',
              { className: 'pf-rc-confirm-box', role: 'region', 'aria-label': t('panel.rollbackTitle') },
              h('div', { className: 'pf-rc-confirm-title' }, t('panel.rollbackTitle')),
              h('div', { className: 'pf-rc-diff' }, t('panel.hashLine', { before: rollbackInfo.currentHashPrefix, after: rollbackInfo.restoreHashPrefix })),
              h(
                'div',
                { className: 'pf-rc-actions' },
                !rollbackInfo.cancelPendingRetry && h(
                  'button',
                  {
                    type: 'button',
                    className: 'pf-rc-btn pf-rc-btn-primary',
                    disabled: busy,
                    onClick: () => { void handleConfirmRollback(); },
                  },
                  t('panel.confirmRollbackBtn')
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'pf-rc-btn',
                    disabled: busy,
                    onClick: () => { void handleCancelRollback(); },
                  },
                  rollbackInfo.cancelPendingRetry ? t('panel.retryCancelBtn') : t('panel.cancelBtn')
                ),
                rollbackInfo.cancelPendingRetry && h(
                  'button',
                  {
                    type: 'button',
                    className: 'pf-rc-btn',
                    disabled: busy,
                    onClick: () => {
                      rollbackTokenRef.current = null;
                      setRollbackInfo(null);
                    },
                  },
                  t('panel.dismissBtn')
                )
              )
            ),
            notice && h(
              'div',
              {
                className: `pf-rc-alert ${notice.kind === 'error' ? 'pf-rc-alert-error' : notice.kind === 'success' ? 'pf-rc-alert-ok' : ''}`,
                role: notice.kind === 'error' ? 'alert' : 'status',
              },
              notice.text
            )
          )
        )
      );
    }

    const CSS_TEXT = `
.pf-rc-root {
  box-sizing: border-box;
  flex: none;
  overflow: hidden;
  margin: 0 auto 6px;
  width: calc(
    100% -
    var(--dsh-composer-side-clearance, 16px) -
    var(--dsh-composer-side-clearance, 16px) -
    var(--dsh-composer-dock-inset, 8px) * 4
  );
  max-width: calc(
    var(--dsh-composer-card-max-width, 760px) -
    var(--dsh-composer-dock-inset, 8px) * 4
  );
  border: 1px solid var(--dsw-alias-border-l1, rgba(128,128,128,0.22));
  border-radius: var(--dsw-radius-lg, 12px);
  background: var(--dsw-specific-menu, var(--dsw-alias-bg-layer-1, #ffffff));
  backdrop-filter: var(--dsw-menu-backdrop-filter, none);
  box-shadow: var(--dsw-elevation-panel, 0 2px 10px rgba(0,0,0,0.08));
  color: var(--dsw-alias-label-primary, inherit);
}
.pf-rc-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 6px 12px;
}
.pf-rc-header {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 2px 0;
  border: none;
  background: transparent;
  color: var(--dsw-alias-label-primary, inherit);
  text-align: left;
  cursor: pointer;
}
.pf-rc-header:focus-visible,
.pf-rc-btn:focus-visible,
.pf-rc-select:focus-visible {
  outline: 2px solid var(--dsw-alias-link, #2563eb);
  outline-offset: 2px;
}
.pf-rc-lead {
  display: inline-grid;
  place-items: center;
  color: var(--dsw-alias-label-tertiary, inherit);
  flex: none;
}
.pf-rc-title {
  flex: none;
  font-size: 13px;
  line-height: 22px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary, inherit);
}
.pf-rc-summary {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  color: var(--dsw-alias-label-tertiary, inherit);
}
.pf-rc-chevron {
  flex: none;
  color: var(--dsw-alias-label-tertiary, inherit);
}
.pf-rc-content {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 6px;
  border-top: 1px solid var(--dsw-alias-border-l1, rgba(128,128,128,0.18));
}
.pf-rc-risk {
  font-size: 12px;
  line-height: 18px;
  padding: 6px 8px;
  border-radius: var(--dsw-radius-md, 8px);
  background: var(--dsw-alias-bg-layer-2, rgba(128,128,128,0.08));
  color: var(--dsw-alias-label-secondary, inherit);
}
.pf-rc-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 8px;
}
.pf-rc-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.pf-rc-label {
  font-size: 12px;
  font-weight: 500;
  color: var(--dsw-alias-label-secondary, inherit);
}
.pf-rc-select {
  height: 30px;
  padding: 0 8px;
  border-radius: var(--dsw-radius-md, 8px);
  border: 1px solid var(--dsw-alias-border-l1, rgba(128,128,128,0.28));
  background: var(--dsw-alias-bg-base, transparent);
  color: var(--dsw-alias-label-primary, inherit);
  font-size: 12px;
}
.pf-rc-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.pf-rc-meta-text {
  font-size: 12px;
  color: var(--dsw-alias-label-tertiary, inherit);
}
.pf-rc-badge {
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(128,128,128,0.28));
  color: var(--dsw-alias-label-secondary, inherit);
}
.pf-rc-badge-warn {
  color: var(--dsw-alias-state-error-primary, #dc2626);
  border-color: var(--dsw-alias-state-error-primary, #dc2626);
}
.pf-rc-list {
  list-style: none;
  margin: 4px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 150px;
  overflow-y: auto;
}
.pf-rc-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 8px;
  border-radius: var(--dsw-radius-md, 8px);
  background: var(--dsw-alias-bg-layer-2, rgba(128,128,128,0.06));
  font-size: 12px;
}
.pf-rc-item-idx {
  color: var(--dsw-alias-label-tertiary, inherit);
}
.pf-rc-item-name {
  font-weight: 500;
  color: var(--dsw-alias-label-primary, inherit);
}
.pf-rc-item-meta {
  flex: 1 1 auto;
  color: var(--dsw-alias-label-tertiary, inherit);
  font-size: 11px;
}
.pf-rc-item-actions,
.pf-rc-actions,
.pf-rc-add-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.pf-rc-add-row {
  margin-top: 6px;
}
.pf-rc-btn {
  padding: 4px 10px;
  border-radius: var(--dsw-radius-md, 8px);
  border: 1px solid var(--dsw-alias-border-l1, rgba(128,128,128,0.28));
  background: var(--dsw-alias-bg-layer-2, transparent);
  color: var(--dsw-alias-label-primary, inherit);
  font-size: 12px;
  cursor: pointer;
}
.pf-rc-btn-xs {
  padding: 2px 6px;
  font-size: 11px;
}
.pf-rc-btn-primary {
  background: var(--dsw-alias-link, #2563eb);
  border-color: var(--dsw-alias-link, #2563eb);
  color: #ffffff;
}
.pf-rc-btn:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.14));
}
.pf-rc-btn-primary:hover:not(:disabled) {
  opacity: 0.92;
  background: var(--dsw-alias-link, #2563eb);
}
.pf-rc-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.pf-rc-confirm-box {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border-radius: var(--dsw-radius-md, 8px);
  border: 1px solid var(--dsw-alias-link, #2563eb);
  background: var(--dsw-alias-bg-layer-2, rgba(37,99,235,0.06));
}
.pf-rc-confirm-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary, inherit);
}
.pf-rc-diff {
  font-size: 12px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: var(--dsw-alias-label-secondary, inherit);
  word-break: break-word;
}
.pf-rc-alert {
  font-size: 12px;
  line-height: 18px;
  padding: 6px 8px;
  border-radius: var(--dsw-radius-md, 8px);
  background: var(--dsw-alias-bg-layer-2, rgba(128,128,128,0.08));
  color: var(--dsw-alias-label-primary, inherit);
}
.pf-rc-alert-error {
  color: var(--dsw-alias-state-error-primary, #dc2626);
  border: 1px solid var(--dsw-alias-state-error-primary, #dc2626);
}
.pf-rc-alert-ok {
  color: var(--dsw-alias-state-success-primary, #16a34a);
  border: 1px solid var(--dsw-alias-state-success-primary, #16a34a);
}
    `;

    exports.inject = ['slots', 'locale'];

    exports.apply = function apply(ctx) {
      ctx.effect(() => {
        if (typeof document === 'undefined') return () => {};
        const styleEl = document.createElement('style');
        styleEl.setAttribute('data-pf-route-config-style', '1');
        styleEl.textContent = CSS_TEXT;
        document.head.appendChild(styleEl);
        return () => { styleEl.remove(); };
      }, 'pf-route-config: styles');
      ctx.effect(() => ctx.locale.register(NS, { en, zh }), 'pf-route-config: locales');
      ctx.slots.inject(SLOT_NAME, () =>
        ctx.slots.register(
          {
            name: SLOT_NAME,
            id: 'pf-route-config',
            order: 10,
            locale: NS,
          },
          PfRouteConfigPanel
        )
      );
    };

    return module.exports;
  },
});
