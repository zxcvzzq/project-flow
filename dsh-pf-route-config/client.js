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
      'panel.title': 'PF Task Panel',
      'panel.toggle': 'Toggle PF Task Panel',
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

      'panel.tablistLabel': 'Panel sections',
      'panel.tabRouting': 'Routing',
      'panel.tabProgress': 'Progress',
      'panel.progressSummary': '{completed}/{planned}',
      'panel.progress.readonlyBadge': 'Read-only · flow progress',
      'panel.progress.stageBadge': 'Current plan · {date} · read-only',
      'panel.progress.stageUnknown': 'Current plan unknown · read-only',
      'panel.progress.runningCount': 'Running {count}',
      'panel.progress.statusCompleted': 'Completed',
      'panel.progress.statusPending': 'Pending',
      'panel.progress.unadoptedCount': 'Latest {shown} of {total}',
      'panel.progress.reviewsCount': 'Latest {shown} of {total}',
      'panel.progress.unknownDate': 'Date unknown',
      'panel.progress.sourceAgentRuns': 'agent_runs',
      'panel.progress.sourceActiveMarker': 'Manual start',
      'panel.progress.sourceSchedClaim': 'Scheduler lease',
      'panel.progress.startedAt': 'Started {at}',
      'panel.progress.refreshBtn': 'Refresh',
      'panel.progress.retryBtn': 'Retry',
      'panel.progress.loading': 'Loading progress...',
      'panel.progress.errorLine': 'Failed to load progress ({code}): {message}',
      'panel.progress.unknown': 'Unknown',
      'panel.progress.completionTitle': 'Stage completion',
      'panel.progress.completionPartial': 'Includes {unknown} unknown item(s)',
      'panel.progress.statusTitle': 'Status distribution',
      'panel.progress.statusInReview': 'In review',
      'panel.progress.statusReady': 'Ready',
      'panel.progress.statusInProgress': 'In progress',
      'panel.progress.statusChangesRequested': 'Changes requested',
      'panel.progress.statusBlocked': 'Blocked',
      'panel.progress.statusUnknown': 'Unknown',
      'panel.progress.passRateTitle': 'Review pass rate',
      'panel.progress.passRateValue': '{percent}% ({numerator}/{denominator})',
      'panel.progress.passRatePartial': '{unknown} review file(s) without frontmatter excluded',
      'panel.progress.planCandidates': 'Plan candidates: {candidates}',
      'panel.progress.currentTitle': 'Current tasks',
      'panel.progress.currentEmpty': 'No active tasks right now.',
      'panel.progress.awaitingAdoption': 'Awaiting lead adoption · {conclusion}',
      'panel.progress.upstreamAwaiting': 'Upstream awaiting lead adoption',
      'panel.progress.nextTitle': 'Next task',
      'panel.progress.nextParallel': 'Parallel · {count}',
      'panel.progress.upcomingTitle': 'Upcoming (waiting on prerequisites)',
      'panel.progress.waitingOn': 'Waiting on: {waiting}',
      'panel.progress.noMoreTasks': 'No remaining tasks',
      'panel.progress.unadoptedTitle': 'Unadopted audit receipts',
      'panel.progress.unadoptedItem': '{taskId} · {conclusion}',
      'panel.progress.reviewsTitle': 'Recent reviews',
      'panel.progress.reviewsEmpty': 'No recent reviews.',
      'panel.progress.diagnosticsTitle': 'Diagnostics',
      'panel.progress.planPath': 'Plan: {path}',
      'panel.progress.asOf': 'Revision: {asOfShort}',
      'panel.progress.fetchedAt': 'Fetched: {fetchedAt}',
      'panel.progress.readonlyNote': 'Read-only projection of flow progress --json; no files are written.',
    };

    const zh = {
      'panel.title': 'PF 任务面板',
      'panel.toggle': '展开或收起 PF 任务面板',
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

      'panel.tablistLabel': '面板分区',
      'panel.tabRouting': '路由配置',
      'panel.tabProgress': '进度',
      'panel.progressSummary': '{completed}/{planned}',
      'panel.progress.readonlyBadge': '只读 · flow progress',
      'panel.progress.stageBadge': '当前阶段 · {date} · 只读',
      'panel.progress.stageUnknown': '当前阶段未知 · 只读',
      'panel.progress.runningCount': '运行中 {count}',
      'panel.progress.statusCompleted': '已完成',
      'panel.progress.statusPending': '待前置',
      'panel.progress.unadoptedCount': '最近 {shown} / 共 {total} 条',
      'panel.progress.reviewsCount': '最近 {shown} / 共 {total} 份',
      'panel.progress.unknownDate': '时间未知',
      'panel.progress.sourceAgentRuns': 'agent_runs',
      'panel.progress.sourceActiveMarker': '手工开工',
      'panel.progress.sourceSchedClaim': '调度租约',
      'panel.progress.startedAt': '开始于 {at}',
      'panel.progress.refreshBtn': '刷新',
      'panel.progress.retryBtn': '重试',
      'panel.progress.loading': '正在读取进度...',
      'panel.progress.errorLine': '进度加载失败（{code}）：{message}',
      'panel.progress.unknown': '未知',
      'panel.progress.completionTitle': '阶段完成度',
      'panel.progress.completionPartial': '含 {unknown} 项未知',
      'panel.progress.statusTitle': '状态分布',
      'panel.progress.statusInReview': '审核中',
      'panel.progress.statusReady': '就绪',
      'panel.progress.statusInProgress': '进行中',
      'panel.progress.statusChangesRequested': '需修改',
      'panel.progress.statusBlocked': '阻塞',
      'panel.progress.statusUnknown': '未知',
      'panel.progress.passRateTitle': '审核通过率',
      'panel.progress.passRateValue': '{percent}% ({numerator}/{denominator})',
      'panel.progress.passRatePartial': '{unknown} 份缺 frontmatter 审核单未计入',
      'panel.progress.planCandidates': '候选计划：{candidates}',
      'panel.progress.currentTitle': '当前任务',
      'panel.progress.currentEmpty': '当前没有进行中的任务。',
      'panel.progress.awaitingAdoption': '待 lead 采纳 · {conclusion}',
      'panel.progress.upstreamAwaiting': '上游待 lead 采纳',
      'panel.progress.nextTitle': '下一项任务',
      'panel.progress.nextParallel': '并行 {count} 项',
      'panel.progress.upcomingTitle': '后续待办（待前置）',
      'panel.progress.waitingOn': '等待：{waiting}',
      'panel.progress.noMoreTasks': '无剩余待办',
      'panel.progress.unadoptedTitle': '未采纳审计回执',
      'panel.progress.unadoptedItem': '{taskId} · {conclusion}',
      'panel.progress.reviewsTitle': '最近审核单',
      'panel.progress.reviewsEmpty': '暂无审核单记录。',
      'panel.progress.diagnosticsTitle': '诊断提示',
      'panel.progress.planPath': '计划：{path}',
      'panel.progress.asOf': '版本：{asOfShort}',
      'panel.progress.fetchedAt': '刷新时间：{fetchedAt}',
      'panel.progress.readonlyNote': '只读展示 flow progress --json 的脱敏投影，不写入任何文件。',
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

    function taskStatusLabelKey(status) {
      if (status === 'completed') return 'panel.progress.statusCompleted';
      if (status === 'changes_requested') return 'panel.progress.statusChangesRequested';
      if (status === 'blocked') return 'panel.progress.statusBlocked';
      if (status === 'in_review') return 'panel.progress.statusInReview';
      if (status === 'in_progress') return 'panel.progress.statusInProgress';
      if (status === 'ready') return 'panel.progress.statusReady';
      if (status === 'pending') return 'panel.progress.statusPending';
      return 'panel.progress.statusUnknown';
    }

    function statusTone(status) {
      if (status === 'completed') return 'success';
      if (status === 'in_progress' || status === 'in_review') return 'info';
      if (status === 'changes_requested') return 'warn';
      if (status === 'blocked') return 'danger';
      return 'neutral';
    }

    function verdictTone(verdict) {
      if (verdict === 'accepted') return 'success';
      if (verdict === 'accepted_with_limitation') return 'info';
      if (verdict === 'changes_requested') return 'warn';
      if (verdict === 'blocked') return 'danger';
      return 'neutral';
    }

    function conclusionTone(conclusion) {
      if (conclusion === 'ACCEPTED') return 'success';
      if (conclusion === 'ACCEPTED_WITH_LIMITATION') return 'info';
      if (conclusion === 'CHANGES_REQUESTED') return 'warn';
      if (conclusion === 'BLOCKED') return 'danger';
      return 'neutral';
    }

    function activeSourceLabelKey(source) {
      if (source === 'agent_runs') return 'panel.progress.sourceAgentRuns';
      if (source === 'active_marker') return 'panel.progress.sourceActiveMarker';
      if (source === 'sched_claim') return 'panel.progress.sourceSchedClaim';
      return null;
    }

    function PfProgressTabView({ t, progressData, progressBusy, progressError, onRefresh }) {
      const progress = progressData;
      const summary = progress?.summary || null;
      const plan = progress?.plan || null;
      const reviews = progress?.reviews || null;
      const completion = summary?.completionRate || null;
      const passRate = reviews?.passRate || null;
      const planKnown = Boolean(
        plan
        && plan.state === 'known'
        && summary
        && summary.plannedCount !== null
        && summary.completedCount !== null
      );
      const completionKnown = Boolean(completion && completion.state !== 'unknown' && completion.percent !== null);
      const passRateKnown = Boolean(passRate && passRate.state !== 'unknown' && passRate.percent !== null);

      const badge = (text, tone) => h('span', { className: `pf-rc-badge pf-rc-tone-${tone || 'neutral'}` }, text);
      const taskRow = (item, extra) => h(
        'li',
        { key: item.id, className: 'pf-rc-prog-item' },
        h(
          'div',
          { className: 'pf-rc-prog-item-head' },
          h('span', { className: 'pf-rc-prog-item-id' }, item.id),
          badge(t(taskStatusLabelKey(item.status)), statusTone(item.status)),
          item.role ? h('span', { className: 'pf-rc-prog-item-meta pf-rc-prog-role' }, item.role) : null,
          item.wave !== null && item.wave !== undefined ? h('span', { className: 'pf-rc-prog-item-meta' }, `W${item.wave}`) : null
        ),
        h('div', { className: 'pf-rc-prog-item-title' }, item.displayTitle || item.title || item.id),
        extra || null
      );

      const toolbar = h(
        'div',
        { className: 'pf-rc-prog-toolbar' },
        h(
          'span',
          { className: 'pf-rc-badge pf-rc-tone-neutral pf-rc-prog-stage' },
          planKnown
            ? t('panel.progress.stageBadge', { date: plan.planDate || t('panel.progress.unknown') })
            : t('panel.progress.stageUnknown')
        ),
        h(
          'button',
          { type: 'button', className: 'pf-rc-btn', disabled: progressBusy, onClick: onRefresh },
          t('panel.progress.refreshBtn')
        )
      );

      const parts = [];
      if (progressError) {
        parts.push(h(
          'div',
          { key: 'progress-error', className: 'pf-rc-alert pf-rc-alert-error', role: 'alert' },
          h('div', null, t('panel.progress.errorLine', {
            code: progressError.code || 'PROGRESS_ERROR',
            message: progressError.message || 'Progress request failed',
          })),
          h(
            'button',
            { type: 'button', className: 'pf-rc-btn', disabled: progressBusy, onClick: onRefresh },
            t('panel.progress.retryBtn')
          )
        ));
      }
      if (!progress && !progressError) {
        parts.push(h('div', { key: 'progress-loading', className: 'pf-rc-prog-empty' }, t('panel.progress.loading')));
      }
      if (progress) {
        const completionPercent = completionKnown ? Math.max(0, Math.min(100, Number(completion.percent))) : 0;
        const completionCard = h(
          'div',
          { className: 'pf-rc-prog-kpi pf-task-card' },
          h('div', { className: 'pf-rc-prog-kpi-title' }, t('panel.progress.completionTitle')),
          planKnown
            ? h(
                React.Fragment,
                null,
                h('div', { className: 'pf-rc-prog-kpi-value' }, `${summary.completedCount}/${summary.plannedCount}`),
                completionKnown ? h('div', { className: 'pf-rc-prog-kpi-sub' }, `${completion.percent}%`) : null,
                h(
                  'div',
                  {
                    className: 'pf-rc-prog-bar',
                    role: 'progressbar',
                    'aria-valuemin': 0,
                    'aria-valuemax': 100,
                    'aria-valuenow': completionPercent,
                  },
                  h('span', { className: 'pf-rc-prog-bar-fill', style: { width: `${completionPercent}%` } })
                ),
                completion && completion.state === 'partial'
                  ? h('div', { className: 'pf-rc-prog-kpi-sub' }, t('panel.progress.completionPartial', { unknown: summary.unknownCount }))
                  : null
              )
            : h(
                React.Fragment,
                null,
                h('div', { className: 'pf-rc-prog-kpi-value' }, t('panel.progress.unknown')),
                plan && plan.reason ? h('div', { className: 'pf-rc-prog-kpi-sub' }, String(plan.reason)) : null,
                plan && Array.isArray(plan.candidates) && plan.candidates.length > 0
                  ? h('div', { className: 'pf-rc-prog-kpi-sub' }, t('panel.progress.planCandidates', { candidates: plan.candidates.join(', ') }))
                  : null
              )
        );
        const passRateCard = h(
          'div',
          { className: 'pf-rc-prog-kpi pf-task-card' },
          h('div', { className: 'pf-rc-prog-kpi-title' }, t('panel.progress.passRateTitle')),
          passRateKnown
            ? h(
                React.Fragment,
                null,
                h('div', { className: 'pf-rc-prog-kpi-value' }, t('panel.progress.passRateValue', {
                  percent: passRate.percent,
                  numerator: passRate.numerator,
                  denominator: passRate.denominator,
                })),
                passRate.state === 'partial'
                  ? h('span', { className: 'pf-rc-badge pf-rc-tone-warn' }, t('panel.progress.passRatePartial', { unknown: passRate.unknownCount }))
                  : null
              )
            : h(
                React.Fragment,
                null,
                h('div', { className: 'pf-rc-prog-kpi-value' }, t('panel.progress.unknown')),
                passRate && passRate.reason ? h('div', { className: 'pf-rc-prog-kpi-sub' }, String(passRate.reason)) : null
              )
        );
        parts.push(h('div', { key: 'progress-kpis', className: 'pf-rc-prog-kpis' }, completionCard, passRateCard));

        const statusRows = [
          ['inProgressCount', 'statusInProgress', 'info'],
          ['inReviewCount', 'statusInReview', 'info'],
          ['readyCount', 'statusReady', 'neutral'],
          ['pendingCount', 'statusPending', 'neutral'],
          ['changesRequestedCount', 'statusChangesRequested', 'warn'],
          ['blockedCount', 'statusBlocked', 'danger'],
          ['unknownCount', 'statusUnknown', 'neutral'],
        ];
        parts.push(h(
          'div',
          { key: 'progress-status', className: 'pf-rc-status-strip' },
          statusRows.map(([field, labelKey, tone]) => {
            const count = summary ? summary[field] || 0 : 0;
            return h(
              'span',
              { key: field, className: `pf-rc-status-pill${count > 0 ? ` pf-rc-tone-${tone}` : ' pf-rc-tone-neutral'}` },
              h('span', { className: 'pf-rc-status-pill-label' }, t(`panel.progress.${labelKey}`)),
              h('span', { className: 'pf-rc-status-pill-count' }, String(count))
            );
          })
        ));

        const currentList = Array.isArray(progress.current) ? progress.current : [];
        parts.push(h(
          'div',
          { key: 'progress-current', className: 'pf-rc-prog-section pf-task-card' },
          h('div', { className: 'pf-rc-prog-section-title' }, t('panel.progress.currentTitle')),
          currentList.length === 0
            ? h('div', { className: 'pf-rc-prog-empty' }, t('panel.progress.currentEmpty'))
            : h(
                'ul',
                { className: 'pf-rc-prog-list' },
                currentList.map((item) => {
                  const extras = [];
                  const sourceLabelKey = activeSourceLabelKey(item.activeRunSource);
                  if (sourceLabelKey) {
                    extras.push(h(
                      'div',
                      { key: 'active-run', className: 'pf-rc-prog-run' },
                      badge(t(sourceLabelKey), 'info'),
                      item.activeRunStartedAt
                        ? h('span', { className: 'pf-rc-prog-item-meta' }, t('panel.progress.startedAt', { at: item.activeRunStartedAt }))
                        : null
                    ));
                  }
                  if (item.awaitingLeadAdoption) {
                    extras.push(h(
                      'div',
                      { key: 'awaiting', className: 'pf-rc-prog-item-warn' },
                      t('panel.progress.awaitingAdoption', { conclusion: item.auditConclusion || '' })
                    ));
                  }
                  return taskRow(item, extras.length > 0 ? h(React.Fragment, null, ...extras) : null);
                })
              )
        ));

        const nextList = Array.isArray(progress.next) ? progress.next : [];
        const upcomingList = Array.isArray(progress.upcoming) ? progress.upcoming : [];
        if (nextList.length > 0) {
          const nextTitle = summary && summary.nextParallel
            ? `${t('panel.progress.nextTitle')} · ${t('panel.progress.nextParallel', { count: nextList.length })}`
            : t('panel.progress.nextTitle');
          parts.push(h(
            'div',
            { key: 'progress-next', className: 'pf-rc-prog-section pf-task-card' },
            h('div', { className: 'pf-rc-prog-section-title' }, nextTitle),
            h(
              'ul',
              { className: 'pf-rc-prog-list' },
              nextList.map((item) => taskRow(
                item,
                item.upstreamAwaitingAdoption
                  ? h('div', { className: 'pf-rc-prog-item-warn' }, t('panel.progress.upstreamAwaiting'))
                  : null
              ))
            )
          ));
        } else if (upcomingList.length > 0) {
          parts.push(h(
            'div',
            { key: 'progress-upcoming', className: 'pf-rc-prog-section pf-task-card' },
            h('div', { className: 'pf-rc-prog-section-title' }, t('panel.progress.upcomingTitle')),
            h(
              'ul',
              { className: 'pf-rc-prog-list' },
              upcomingList.map((item) => taskRow(
                item,
                Array.isArray(item.waitingOn) && item.waitingOn.length > 0
                  ? h('div', { className: 'pf-rc-prog-item-meta' }, t('panel.progress.waitingOn', { waiting: item.waitingOn.join(', ') }))
                  : null
              ))
            )
          ));
        } else {
          parts.push(h(
            'div',
            { key: 'progress-none', className: 'pf-rc-prog-section pf-task-card' },
            h('div', { className: 'pf-rc-prog-section-title' }, t('panel.progress.nextTitle')),
            h('div', { className: 'pf-rc-prog-empty' }, t('panel.progress.noMoreTasks'))
          ));
        }

        const unadopted = reviews && Array.isArray(reviews.unadoptedAuditReceipts) ? reviews.unadoptedAuditReceipts : [];
        if (unadopted.length > 0) {
          const unadoptedTotal = reviews && typeof reviews.unadoptedTotalCount === 'number'
            ? reviews.unadoptedTotalCount
            : unadopted.length;
          const unadoptedCountText = unadoptedTotal > unadopted.length
            ? t('panel.progress.unadoptedCount', { shown: unadopted.length, total: unadoptedTotal })
            : '';
          parts.push(h(
            'div',
            { key: 'progress-unadopted', className: 'pf-rc-prog-section pf-task-card pf-rc-prog-unadopted', role: 'status' },
            h(
              'div',
              { className: 'pf-rc-prog-section-head' },
              h('div', { className: 'pf-rc-prog-section-title' }, t('panel.progress.unadoptedTitle')),
              unadoptedCountText ? h('span', { className: 'pf-rc-prog-count' }, unadoptedCountText) : null
            ),
            h(
              'ul',
              { className: 'pf-rc-prog-list' },
              unadopted.map((item, idx) => h(
                'li',
                { key: `${item.taskId}:${idx}`, className: 'pf-rc-prog-item' },
                h(
                  'div',
                  { className: 'pf-rc-prog-item-head' },
                  h('span', { className: 'pf-rc-prog-item-id' }, item.taskId),
                  badge(item.auditConclusion || t('panel.progress.unknown'), conclusionTone(item.auditConclusion)),
                  item.role ? h('span', { className: 'pf-rc-prog-item-meta pf-rc-prog-role' }, item.role) : null,
                  h('span', { className: 'pf-rc-prog-item-date' }, item.date || t('panel.progress.unknownDate'))
                ),
                h('div', { className: 'pf-rc-prog-item-title' }, item.displayTitle || item.title || item.taskId)
              ))
            )
          ));
        }

        const recent = reviews && Array.isArray(reviews.recent) ? reviews.recent : [];
        const reviewTotal = reviews && typeof reviews.totalReviewFiles === 'number' ? reviews.totalReviewFiles : recent.length;
        const reviewCountText = reviewTotal > recent.length
          ? t('panel.progress.reviewsCount', { shown: recent.length, total: reviewTotal })
          : '';
        parts.push(h(
          'div',
          { key: 'progress-reviews', className: 'pf-rc-prog-section pf-task-card' },
          h(
            'div',
            { className: 'pf-rc-prog-section-head' },
            h('div', { className: 'pf-rc-prog-section-title' }, t('panel.progress.reviewsTitle')),
            reviewCountText ? h('span', { className: 'pf-rc-prog-count' }, reviewCountText) : null
          ),
          recent.length === 0
            ? h('div', { className: 'pf-rc-prog-empty' }, t('panel.progress.reviewsEmpty'))
            : h(
                'ul',
                { className: 'pf-rc-prog-list' },
                recent.map((item, idx) => h(
                  'li',
                  { key: `${item.fileName}:${idx}`, className: 'pf-rc-prog-item' },
                  h(
                    'div',
                    { className: 'pf-rc-prog-item-head' },
                    h('span', { className: 'pf-rc-prog-item-id' }, item.subjectId),
                    badge(item.verdict, verdictTone(item.verdict)),
                    item.role ? h('span', { className: 'pf-rc-prog-item-meta pf-rc-prog-role' }, item.role) : null,
                    h('span', { className: 'pf-rc-prog-item-date' }, item.date || t('panel.progress.unknownDate'))
                  ),
                  h('div', { className: 'pf-rc-prog-item-title' }, item.displayTitle || item.title || item.fileName)
                ))
              ),
          reviews && reviews.sameDateOrderNote
            ? h('div', { className: 'pf-rc-prog-note' }, reviews.sameDateOrderNote)
            : null
        ));

        const diagnostics = Array.isArray(progress.diagnostics) ? progress.diagnostics : [];
        parts.push(h(
          'div',
          { key: 'progress-footer', className: 'pf-rc-prog-footer' },
          h(
            'div',
            { className: 'pf-rc-prog-meta' },
            plan && plan.planPath ? h('span', null, t('panel.progress.planPath', { path: plan.planPath })) : null,
            h('span', null, t('panel.progress.asOf', { asOfShort: progress.asOfShort })),
            h('span', null, t('panel.progress.fetchedAt', { fetchedAt: progress.fetchedAt }))
          ),
          h('div', { className: 'pf-rc-prog-note' }, t('panel.progress.readonlyNote')),
          diagnostics.length > 0
            ? h(
                'div',
                { className: 'pf-rc-prog-diagnostics' },
                h('div', { className: 'pf-rc-prog-section-title' }, t('panel.progress.diagnosticsTitle')),
                h(
                  'ul',
                  { className: 'pf-rc-prog-list' },
                  diagnostics.map((item, idx) => h('li', { key: `diag:${idx}`, className: 'pf-rc-prog-item' }, `${item.code}: ${item.message}`))
                )
              )
            : null
        ));
      }

      return h(
        'div',
        {
          role: 'tabpanel',
          id: 'pf-rc-panel-progress',
          'aria-labelledby': 'pf-rc-tab-progress',
          className: 'pf-rc-tabpanel pf-rc-prog-panel',
          'data-testid': 'pf-rc-progress-panel',
        },
        toolbar,
        h('div', { className: 'pf-rc-prog-body' }, parts)
      );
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

      const [activeTab, setActiveTab] = useState('progress');
      const [progressData, setProgressData] = useState(null);
      const [progressBusy, setProgressBusy] = useState(false);
      const [progressError, setProgressError] = useState(null);
      const progressSeqRef = useRef(0);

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

      const loadProgress = useCallback(async () => {
        progressSeqRef.current += 1;
        const seq = progressSeqRef.current;
        setProgressBusy(true);
        setProgressError(null);
        try {
          const { httpStatus, data } = await callHost('/progress?reviewScope=plan&reviewLimit=5', 'GET');
          if (seq !== progressSeqRef.current) return;
          if (httpStatus >= 200 && httpStatus < 300 && data.ok && data.progress) {
            setProgressData(data.progress);
          } else {
            setProgressError({ code: data.code || `HTTP_${httpStatus}`, message: data.message || 'Failed to load progress' });
          }
        } catch (err) {
          if (seq !== progressSeqRef.current) return;
          setProgressError({ code: 'NETWORK_ERROR', message: String(err instanceof Error ? err.message : err) });
        } finally {
          if (seq === progressSeqRef.current) setProgressBusy(false);
        }
      }, [t]);

      useEffect(() => {
        void loadState();
        void loadProgress();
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
          if (activeTab === 'routing') {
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
      const progressPlanKnown = Boolean(
        progressData
        && progressData.plan
        && progressData.plan.state === 'known'
        && progressData.summary
        && progressData.summary.completedCount !== null
        && progressData.summary.plannedCount !== null
      );
      const progressInProgressCount = progressPlanKnown && typeof progressData.summary.inProgressCount === 'number'
        ? progressData.summary.inProgressCount
        : 0;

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
            progressPlanKnown
              ? h('span', { className: 'pf-rc-summary-pill' }, t('panel.progressSummary', {
                completed: progressData.summary.completedCount,
                planned: progressData.summary.plannedCount,
              }))
              : null,
            progressPlanKnown && progressInProgressCount > 0
              ? h('span', { className: 'pf-rc-badge pf-rc-tone-info' }, t('panel.progress.runningCount', { count: progressInProgressCount }))
              : null,
            h('span', { className: 'pf-rc-summary' }, summaryText),
            state && !state.writable
              ? h('span', { className: 'pf-rc-badge pf-rc-tone-warn' }, t('panel.disabledBadge'))
              : null,
            h('span', { className: 'pf-rc-chevron', 'aria-hidden': 'true' }, expanded ? '▾' : '▴')
          ),
          expanded && h(
            'div',
            { className: 'pf-rc-content' },
            h(
              'div',
              { className: 'pf-rc-tabs', role: 'tablist', 'aria-label': t('panel.tablistLabel') },
              h(
                'button',
                {
                  type: 'button',
                  role: 'tab',
                  id: 'pf-rc-tab-progress',
                  'data-testid': 'pf-rc-tab-progress',
                  'aria-selected': activeTab === 'progress',
                  'aria-controls': 'pf-rc-panel-progress',
                  tabIndex: activeTab === 'progress' ? 0 : -1,
                  className: `pf-rc-tab${activeTab === 'progress' ? ' pf-rc-tab-active' : ''}`,
                  onClick: () => setActiveTab('progress'),
                },
                t('panel.tabProgress')
              ),
              h(
                'button',
                {
                  type: 'button',
                  role: 'tab',
                  id: 'pf-rc-tab-routing',
                  'data-testid': 'pf-rc-tab-routing',
                  'aria-selected': activeTab === 'routing',
                  'aria-controls': 'pf-rc-panel-routing',
                  tabIndex: activeTab === 'routing' ? 0 : -1,
                  className: `pf-rc-tab${activeTab === 'routing' ? ' pf-rc-tab-active' : ''}`,
                  onClick: () => setActiveTab('routing'),
                },
                t('panel.tabRouting')
              )
            ),
            activeTab === 'routing' && h(
              'div',
              {
                className: 'pf-rc-tabpanel',
                role: 'tabpanel',
                id: 'pf-rc-panel-routing',
                'aria-labelledby': 'pf-rc-tab-routing',
              },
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
            ),
            activeTab === 'progress' && h(PfProgressTabView, {
              t,
              progressData,
              progressBusy,
              progressError,
              onRefresh: () => { void loadProgress(); },
            })
          )
        )
      );
    }

    const CSS_TEXT = `.pf-rc-root {
  box-sizing: border-box;
  flex: none;
  overflow: hidden;
  margin: 0 auto var(--pf-sp-1);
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
  border: 1px solid var(--pf-border-subtle);
  border-radius: var(--pf-radius-lg);
  background: var(--pf-bg-panel);
  backdrop-filter: var(--dsw-menu-backdrop-filter, none);
  box-shadow: var(--pf-shadow-panel);
  color: var(--pf-text-primary);

  /* PF Task Panel Design System v2 tokens (single source of visual constants). */
  --pf-bg-panel: var(--dsw-specific-menu, var(--dsw-alias-bg-layer-1, #ffffff));
  --pf-bg-surface: var(--dsw-alias-bg-layer-2, rgba(127, 127, 127, 0.06));
  --pf-bg-subtle: var(--dsw-alias-bg-base, rgba(127, 127, 127, 0.03));
  --pf-bg-hover: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.12));
  --pf-bg-active: var(--dsw-alias-bg-layer-1, rgba(127, 127, 127, 0.14));
  --pf-border-subtle: var(--dsw-alias-border-l1, rgba(127, 127, 127, 0.16));
  --pf-border-default: var(--dsw-alias-border-l1, rgba(127, 127, 127, 0.26));
  --pf-border-strong: var(--dsw-alias-border-l2, rgba(127, 127, 127, 0.38));
  --pf-text-primary: var(--dsw-alias-label-primary, inherit);
  --pf-text-secondary: var(--dsw-alias-label-secondary, rgba(127, 127, 127, 0.85));
  --pf-text-muted: var(--dsw-alias-label-tertiary, rgba(127, 127, 127, 0.68));
  --pf-accent: var(--dsw-alias-link, #2563eb);
  --pf-accent-soft: rgba(37, 99, 235, 0.12);
  --pf-accent-contrast: #ffffff;
  --pf-tone-success-fg: var(--dsw-alias-state-success-primary, #15803d);
  --pf-tone-success-bg: rgba(22, 163, 74, 0.12);
  --pf-tone-success-bd: rgba(22, 163, 74, 0.30);
  --pf-tone-info-fg: var(--dsw-alias-link, #1d4ed8);
  --pf-tone-info-bg: rgba(37, 99, 235, 0.11);
  --pf-tone-info-bd: rgba(37, 99, 235, 0.28);
  --pf-tone-warn-fg: var(--dsw-alias-state-warning-primary, #b45309);
  --pf-tone-warn-bg: rgba(217, 119, 6, 0.12);
  --pf-tone-warn-bd: rgba(217, 119, 6, 0.30);
  --pf-tone-danger-fg: var(--dsw-alias-state-error-primary, #dc2626);
  --pf-tone-danger-bg: rgba(220, 38, 38, 0.11);
  --pf-tone-danger-bd: rgba(220, 38, 38, 0.30);
  --pf-tone-neutral-fg: var(--pf-text-secondary);
  --pf-tone-neutral-bg: var(--pf-bg-surface);
  --pf-tone-neutral-bd: var(--pf-border-default);
  --pf-fs-xs: 11px;
  --pf-lh-xs: 16px;
  --pf-fs-sm: 12px;
  --pf-lh-sm: 18px;
  --pf-fs-md: 13px;
  --pf-lh-md: 20px;
  --pf-fs-kpi: 18px;
  --pf-lh-kpi: 24px;
  --pf-sp-1: 4px;
  --pf-sp-2: 8px;
  --pf-sp-3: 12px;
  --pf-sp-4: 16px;
  --pf-radius-sm: 6px;
  --pf-radius-md: 8px;
  --pf-radius-lg: 12px;
  --pf-radius-pill: 999px;
  --pf-shadow-panel: var(--dsw-elevation-panel, 0 2px 10px rgba(0, 0, 0, 0.08));
  --pf-ctrl-h: 28px;
  --pf-ctrl-h-xs: 22px;
  --pf-transition: 120ms ease;
}
.pf-rc-root *,
.pf-rc-root *::before,
.pf-rc-root *::after {
  box-sizing: border-box;
}
.pf-rc-root :focus-visible {
  outline: 2px solid var(--pf-accent);
  outline-offset: 2px;
}
.pf-rc-root :disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.pf-rc-tone-success {
  --pf-tone-fg: var(--pf-tone-success-fg);
  --pf-tone-bg: var(--pf-tone-success-bg);
  --pf-tone-bd: var(--pf-tone-success-bd);
}
.pf-rc-tone-info {
  --pf-tone-fg: var(--pf-tone-info-fg);
  --pf-tone-bg: var(--pf-tone-info-bg);
  --pf-tone-bd: var(--pf-tone-info-bd);
}
.pf-rc-tone-warn {
  --pf-tone-fg: var(--pf-tone-warn-fg);
  --pf-tone-bg: var(--pf-tone-warn-bg);
  --pf-tone-bd: var(--pf-tone-warn-bd);
}
.pf-rc-badge-warn {
  --pf-tone-fg: var(--pf-tone-warn-fg);
  --pf-tone-bg: var(--pf-tone-warn-bg);
  --pf-tone-bd: var(--pf-tone-warn-bd);
}
.pf-rc-tone-danger {
  --pf-tone-fg: var(--pf-tone-danger-fg);
  --pf-tone-bg: var(--pf-tone-danger-bg);
  --pf-tone-bd: var(--pf-tone-danger-bd);
}
.pf-rc-tone-neutral {
  --pf-tone-fg: var(--pf-tone-neutral-fg);
  --pf-tone-bg: var(--pf-tone-neutral-bg);
  --pf-tone-bd: var(--pf-tone-neutral-bd);
}
.pf-rc-body {
  display: flex;
  flex-direction: column;
  gap: var(--pf-sp-2);
  padding: var(--pf-sp-2) var(--pf-sp-3);
}
.pf-rc-header {
  display: flex;
  align-items: center;
  gap: var(--pf-sp-2);
  width: 100%;
  padding: var(--pf-sp-1) 0;
  border: none;
  border-radius: var(--pf-radius-sm);
  background: transparent;
  color: var(--pf-text-primary);
  text-align: left;
  cursor: pointer;
  transition: background var(--pf-transition);
}
.pf-rc-header:hover {
  background: var(--pf-bg-hover);
}
.pf-rc-lead {
  display: inline-grid;
  place-items: center;
  color: var(--pf-text-muted);
  flex: none;
}
.pf-rc-title {
  flex: none;
  font-size: var(--pf-fs-md);
  line-height: var(--pf-lh-md);
  font-weight: 600;
  color: var(--pf-text-primary);
}
.pf-rc-summary {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--pf-fs-sm);
  line-height: var(--pf-lh-sm);
  color: var(--pf-text-muted);
}
.pf-rc-summary-pill {
  flex: none;
  padding: 0 var(--pf-sp-2);
  border: 1px solid var(--pf-tone-info-bd);
  border-radius: var(--pf-radius-pill);
  background: var(--pf-tone-info-bg);
  color: var(--pf-tone-info-fg);
  font-size: var(--pf-fs-xs);
  line-height: var(--pf-lh-xs);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.pf-rc-chevron {
  flex: none;
  color: var(--pf-text-muted);
  font-size: var(--pf-fs-sm);
}
.pf-rc-content {
  display: flex;
  flex-direction: column;
  gap: var(--pf-sp-2);
  padding-top: var(--pf-sp-2);
  border-top: 1px solid var(--pf-border-subtle);
}
.pf-rc-tabs {
  display: flex;
  align-items: center;
  gap: var(--pf-sp-1);
  padding: var(--pf-sp-1);
  border: 1px solid var(--pf-border-subtle);
  border-radius: var(--pf-radius-md);
  background: var(--pf-bg-subtle);
}
.pf-rc-tab {
  flex: 1 1 0;
  min-width: 0;
  height: var(--pf-ctrl-h);
  padding: 0 var(--pf-sp-3);
  border: 1px solid transparent;
  border-radius: var(--pf-radius-sm);
  background: transparent;
  color: var(--pf-text-secondary);
  font: inherit;
  font-size: var(--pf-fs-sm);
  line-height: var(--pf-lh-sm);
  cursor: pointer;
  transition: background var(--pf-transition), color var(--pf-transition);
}
.pf-rc-tab:hover {
  background: var(--pf-bg-hover);
  color: var(--pf-text-primary);
}
.pf-rc-tab-active {
  background: var(--pf-bg-active);
  border-color: var(--pf-border-default);
  color: var(--pf-text-primary);
  font-weight: 600;
}
.pf-rc-tabpanel {
  display: flex;
  flex-direction: column;
  gap: var(--pf-sp-2);
}
.pf-rc-badge {
  display: inline-flex;
  align-items: center;
  gap: var(--pf-sp-1);
  flex: none;
  padding: 0 var(--pf-sp-2);
  border: 1px solid var(--pf-tone-bd, var(--pf-tone-neutral-bd));
  border-radius: var(--pf-radius-pill);
  background: var(--pf-tone-bg, var(--pf-tone-neutral-bg));
  color: var(--pf-tone-fg, var(--pf-tone-neutral-fg));
  font-size: var(--pf-fs-xs);
  line-height: var(--pf-lh-xs);
  font-weight: 500;
  white-space: nowrap;
}
.pf-rc-badge-ro {
  --pf-tone-fg: var(--pf-tone-neutral-fg);
  --pf-tone-bg: var(--pf-tone-neutral-bg);
  --pf-tone-bd: var(--pf-tone-neutral-bd);
}
.pf-rc-risk {
  font-size: var(--pf-fs-sm);
  line-height: var(--pf-lh-sm);
  padding: var(--pf-sp-2);
  border-radius: var(--pf-radius-md);
  background: var(--pf-bg-surface);
  color: var(--pf-text-secondary);
}
.pf-rc-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: var(--pf-sp-2);
}
.pf-rc-field {
  display: flex;
  flex-direction: column;
  gap: var(--pf-sp-1);
}
.pf-rc-label {
  font-size: var(--pf-fs-sm);
  line-height: var(--pf-lh-sm);
  font-weight: 500;
  color: var(--pf-text-secondary);
}
.pf-rc-select {
  height: var(--pf-ctrl-h);
  padding: 0 var(--pf-sp-2);
  border-radius: var(--pf-radius-md);
  border: 1px solid var(--pf-border-default);
  background: var(--pf-bg-subtle);
  color: var(--pf-text-primary);
  font-size: var(--pf-fs-sm);
  line-height: var(--pf-lh-sm);
}
.pf-rc-meta {
  display: flex;
  align-items: center;
  gap: var(--pf-sp-2);
  flex-wrap: wrap;
}
.pf-rc-meta-text {
  font-size: var(--pf-fs-sm);
  line-height: var(--pf-lh-sm);
  color: var(--pf-text-muted);
}
.pf-rc-list,
.pf-rc-prefer {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--pf-sp-1);
}
.pf-rc-list {
  max-height: 150px;
  overflow-y: auto;
}
.pf-rc-item {
  display: flex;
  align-items: center;
  gap: var(--pf-sp-2);
  padding: var(--pf-sp-1) var(--pf-sp-2);
  border: 1px solid var(--pf-border-subtle);
  border-radius: var(--pf-radius-sm);
  background: var(--pf-bg-surface);
  font-size: var(--pf-fs-sm);
  line-height: var(--pf-lh-sm);
}
.pf-rc-item-idx {
  color: var(--pf-text-muted);
  font-size: var(--pf-fs-xs);
}
.pf-rc-item-name {
  font-weight: 500;
  color: var(--pf-text-primary);
}
.pf-rc-item-meta {
  flex: 1 1 auto;
  color: var(--pf-text-muted);
  font-size: var(--pf-fs-xs);
  line-height: var(--pf-lh-xs);
}
.pf-rc-item-actions,
.pf-rc-actions,
.pf-rc-add-row {
  display: flex;
  align-items: center;
  gap: var(--pf-sp-2);
  flex-wrap: wrap;
}
.pf-rc-add-row {
  margin-top: var(--pf-sp-2);
}
.pf-rc-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: var(--pf-ctrl-h);
  padding: 0 var(--pf-sp-3);
  border-radius: var(--pf-radius-md);
  border: 1px solid var(--pf-border-default);
  background: var(--pf-bg-surface);
  color: var(--pf-text-primary);
  font: inherit;
  font-size: var(--pf-fs-sm);
  line-height: var(--pf-lh-sm);
  cursor: pointer;
  transition: background var(--pf-transition), border-color var(--pf-transition);
}
.pf-rc-btn-xs {
  height: var(--pf-ctrl-h-xs);
  padding: 0 var(--pf-sp-2);
  font-size: var(--pf-fs-xs);
  line-height: var(--pf-lh-xs);
}
.pf-rc-btn-primary {
  background: var(--pf-accent);
  border-color: var(--pf-accent);
  color: var(--pf-accent-contrast);
}
.pf-rc-btn:hover:not(:disabled) {
  background: var(--pf-bg-hover);
}
.pf-rc-btn-primary:hover:not(:disabled) {
  background: var(--pf-accent);
  opacity: 0.92;
}
.pf-rc-confirm-box {
  display: flex;
  flex-direction: column;
  gap: var(--pf-sp-2);
  padding: var(--pf-sp-2);
  border-radius: var(--pf-radius-md);
  border: 1px solid var(--pf-tone-info-bd);
  background: var(--pf-tone-info-bg);
}
.pf-rc-confirm-title {
  font-size: var(--pf-fs-sm);
  line-height: var(--pf-lh-sm);
  font-weight: 600;
  color: var(--pf-text-primary);
}
.pf-rc-diff {
  font-size: var(--pf-fs-sm);
  line-height: var(--pf-lh-sm);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: var(--pf-text-secondary);
  word-break: break-word;
}
.pf-rc-alert {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--pf-sp-2);
  font-size: var(--pf-fs-sm);
  line-height: var(--pf-lh-sm);
  padding: var(--pf-sp-2);
  border: 1px solid var(--pf-border-subtle);
  border-radius: var(--pf-radius-md);
  background: var(--pf-bg-surface);
  color: var(--pf-text-primary);
}
.pf-rc-alert-error {
  border-color: var(--pf-tone-danger-bd);
  background: var(--pf-tone-danger-bg);
  color: var(--pf-tone-danger-fg);
}
.pf-rc-alert-ok {
  border-color: var(--pf-tone-success-bd);
  background: var(--pf-tone-success-bg);
  color: var(--pf-tone-success-fg);
}
.pf-rc-prog-panel {
  display: flex;
  flex-direction: column;
  gap: var(--pf-sp-2);
}
.pf-rc-prog-toolbar {
  display: flex;
  align-items: center;
  gap: var(--pf-sp-2);
  flex-wrap: wrap;
}
.pf-rc-prog-toolbar .pf-rc-btn {
  margin-left: auto;
}
.pf-rc-prog-stage {
  font-variant-numeric: tabular-nums;
}
.pf-rc-prog-body {
  display: flex;
  flex-direction: column;
  gap: var(--pf-sp-2);
  max-height: 360px;
  overflow-y: auto;
  padding-right: var(--pf-sp-1);
}
.pf-task-card {
  border: 1px solid var(--pf-border-subtle);
  border-radius: var(--pf-radius-md);
  background: var(--pf-bg-surface);
}
.pf-rc-prog-kpis {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: stretch;
  gap: var(--pf-sp-2);
}
.pf-rc-prog-kpi {
  display: flex;
  flex-direction: column;
  gap: var(--pf-sp-1);
  min-width: 0;
  padding: var(--pf-sp-2) var(--pf-sp-3);
}
.pf-rc-prog-kpi-title {
  font-size: var(--pf-fs-xs);
  line-height: var(--pf-lh-xs);
  font-weight: 500;
  color: var(--pf-text-muted);
}
.pf-rc-prog-kpi-value {
  font-size: var(--pf-fs-kpi);
  line-height: var(--pf-lh-kpi);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--pf-text-primary);
  overflow-wrap: anywhere;
}
.pf-rc-prog-kpi-sub {
  font-size: var(--pf-fs-xs);
  line-height: var(--pf-lh-xs);
  color: var(--pf-text-muted);
  overflow-wrap: anywhere;
}
.pf-rc-prog-bar {
  height: var(--pf-sp-1);
  border-radius: var(--pf-sp-1);
  background: var(--pf-bg-active);
  overflow: hidden;
}
.pf-rc-prog-bar-fill {
  display: block;
  height: 100%;
  border-radius: var(--pf-sp-1);
  background: var(--pf-accent);
  transition: width var(--pf-transition);
}
.pf-rc-status-strip {
  display: flex;
  flex-wrap: wrap;
  gap: var(--pf-sp-1);
  padding: var(--pf-sp-1) var(--pf-sp-2);
  border: 1px solid var(--pf-border-subtle);
  border-radius: var(--pf-radius-md);
  background: var(--pf-bg-subtle);
}
.pf-rc-status-pill {
  display: inline-flex;
  align-items: center;
  gap: var(--pf-sp-1);
  padding: 0 var(--pf-sp-2);
  border: 1px solid var(--pf-tone-bd, var(--pf-tone-neutral-bd));
  border-radius: var(--pf-radius-pill);
  background: var(--pf-tone-bg, var(--pf-tone-neutral-bg));
  color: var(--pf-tone-fg, var(--pf-tone-neutral-fg));
  font-size: var(--pf-fs-xs);
  line-height: var(--pf-lh-xs);
  font-variant-numeric: tabular-nums;
}
.pf-rc-status-pill-count {
  font-weight: 600;
}
.pf-rc-prog-section {
  display: flex;
  flex-direction: column;
  gap: var(--pf-sp-1);
  padding: var(--pf-sp-2) var(--pf-sp-3);
}
.pf-rc-prog-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--pf-sp-2);
}
.pf-rc-prog-section-title {
  font-size: var(--pf-fs-sm);
  line-height: var(--pf-lh-sm);
  font-weight: 600;
  color: var(--pf-text-secondary);
}
.pf-rc-prog-count {
  flex: none;
  font-size: var(--pf-fs-xs);
  line-height: var(--pf-lh-xs);
  color: var(--pf-text-muted);
  font-variant-numeric: tabular-nums;
}
.pf-rc-prog-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--pf-sp-1);
}
.pf-rc-prog-item {
  display: flex;
  flex-direction: column;
  gap: var(--pf-sp-1);
  padding: var(--pf-sp-2);
  border: 1px solid var(--pf-border-subtle);
  border-radius: var(--pf-radius-sm);
  background: var(--pf-bg-panel);
  font-size: var(--pf-fs-sm);
  line-height: var(--pf-lh-sm);
}
.pf-rc-prog-item-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--pf-sp-1) var(--pf-sp-2);
}
.pf-rc-prog-item-id {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: var(--pf-fs-xs);
  line-height: var(--pf-lh-xs);
  font-weight: 600;
  color: var(--pf-text-primary);
}
.pf-rc-prog-item-meta {
  font-size: var(--pf-fs-xs);
  line-height: var(--pf-lh-xs);
  color: var(--pf-text-muted);
}
.pf-rc-prog-item-date {
  margin-left: auto;
  flex: none;
  font-size: var(--pf-fs-xs);
  line-height: var(--pf-lh-xs);
  color: var(--pf-text-muted);
  font-variant-numeric: tabular-nums;
}
.pf-rc-prog-item-title {
  font-size: var(--pf-fs-sm);
  line-height: var(--pf-lh-sm);
  color: var(--pf-text-primary);
  overflow-wrap: anywhere;
}
.pf-rc-prog-run {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--pf-sp-1) var(--pf-sp-2);
}
.pf-rc-prog-item-warn {
  font-size: var(--pf-fs-xs);
  line-height: var(--pf-lh-xs);
  color: var(--pf-tone-warn-fg);
}
.pf-rc-prog-unadopted {
  border-left: 3px solid var(--pf-tone-warn-bd);
}
.pf-rc-prog-empty {
  font-size: var(--pf-fs-sm);
  line-height: var(--pf-lh-sm);
  color: var(--pf-text-muted);
}
.pf-rc-prog-note {
  font-size: var(--pf-fs-xs);
  line-height: var(--pf-lh-xs);
  color: var(--pf-text-muted);
}
.pf-rc-prog-footer {
  display: flex;
  flex-direction: column;
  gap: var(--pf-sp-1);
  padding-top: var(--pf-sp-2);
  border-top: 1px solid var(--pf-border-subtle);
}
.pf-rc-prog-meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--pf-sp-1) var(--pf-sp-2);
  font-size: var(--pf-fs-xs);
  line-height: var(--pf-lh-xs);
  color: var(--pf-text-muted);
}
.pf-rc-prog-diagnostics {
  display: flex;
  flex-direction: column;
  gap: var(--pf-sp-1);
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
